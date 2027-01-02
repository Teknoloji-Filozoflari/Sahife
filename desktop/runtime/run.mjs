// Sahife'nin sunucusunu ve veritabanını bu bilgisayarda çalıştırır. Masaüstü penceresi
// (main.mjs) bunu paketteki Node ile başlatır; pencere olmadan da denenebilir:
//   SAHIFE_DATA_DIR=/bir/klasör native/bin/node runtime/run.mjs
//
// Ana süreçle IPC: biz {type:"progress"|"ready"|"failed"} yollarız; "stop" gelince ya da
// ana süreç ölünce önce sunucuyu, sonra veritabanını kapatırız.
import { fork } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createWriteStream, existsSync } from "node:fs";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createDatabase } from "./database.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const native = join(root, "native");
const server = join(root, "server");
const data = process.env.SAHIFE_DATA_DIR;
const version = process.env.SAHIFE_VERSION;
const PREFERRED_PORT = 18385;
const READY_MS = 180_000;
const STOP_MS = 20_000;
const MAX_LOG_BYTES = 10 * 1024 * 1024;
const windows = process.platform === "win32";

if (!data) throw new Error("SAHIFE_DATA_DIR verilmedi");

const tell = (message) => {
  if (process.connected) process.send(message, () => {});
  else console.log(JSON.stringify(message));
};

// Settings of other programs on this computer must not reach the server or the database.
const FOREIGN = /^(PG|POSTGRES|DATABASE_|ELECTRON_|NODE_|LD_|SINGLE_USER|TRUST_PROXY|PUBLIC_DEMO|DISABLE_LOCAL_AUTH|MAGIC_LINK_|SWAGGER_|LIBRARY_|BOOK_DOCK_|SAHIFE_)|^(HOST|PORT|APP_URL|CLIENT_URL)$/i;
const TRUSTED = new Set(["NODE_EXTRA_CA_CERTS", "NODE_USE_ENV_PROXY"]);
const cleanEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => TRUSTED.has(name) || !FOREIGN.test(name)));

// Asks the system for the wanted port, or for any free one when it is taken.
function freePort(preferred = 0) {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", (error) => (preferred ? resolve(freePort()) : reject(error)));
    probe.listen(preferred, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// Made once per installation. They stay beside the database, which cannot be read without them.
async function readSecrets() {
  const file = join(data, "secrets.json");
  const made = existsSync(file) ? JSON.parse(await readFile(file, "utf8")) : {};
  const names = ["databasePassword", "jwt", "setup", "email", "migration", "bookRequest", "ai", "notification"];
  const missing = names.filter((name) => !made[name]);
  if (missing.length === 0) return made;
  if (missing.includes("databasePassword") && existsSync(join(data, "database")))
    throw new Error(`Veritabanının parolası kayıp: ${file}`);
  for (const name of missing) made[name] = randomBytes(32).toString("hex");
  await writeFile(`${file}.new`, `${JSON.stringify(made, null, 2)}\n`, { mode: 0o600 });
  await rename(`${file}.new`, file);
  return made;
}

function serverEnv(secrets, databaseUrl, origin, port) {
  const program = (name) => join(native, "bin", windows ? `${name}.exe` : name);
  const pathName = Object.keys(cleanEnv).find((name) => name.toUpperCase() === "PATH") ?? "PATH";
  return {
    ...cleanEnv,
    [pathName]: [join(native, "bin"), cleanEnv[pathName]].filter(Boolean).join(delimiter),
    ...(!windows && existsSync("/etc/fonts/fonts.conf") ? { FONTCONFIG_FILE: "/etc/fonts/fonts.conf" } : {}),
    NODE_ENV: "production",
    HOST: "127.0.0.1",
    PORT: String(port),
    APP_URL: origin,
    CLIENT_URL: origin,
    SINGLE_USER: "true",
    DATABASE_URL: databaseUrl,
    JWT_SECRET: secrets.jwt,
    SETUP_BOOTSTRAP_TOKEN: secrets.setup,
    EMAIL_ENCRYPTION_KEY: secrets.email,
    MIGRATION_ENCRYPTION_KEY: secrets.migration,
    BOOK_REQUEST_ENCRYPTION_KEY: secrets.bookRequest,
    AI_ENCRYPTION_KEY: secrets.ai,
    NOTIFICATION_ENCRYPTION_KEY: secrets.notification,
    APP_DATA_PATH: join(data, "files"),
    // The folder picker offers it first.
    PICKER_HOME_PATH: homedir(),
    FFMPEG_PATH: program("ffmpeg"),
    FFPROBE_PATH: program("ffprobe"),
    KOREADER_PLUGIN_PATH: join(server, "koreader-plugin", "bookorbit.koplugin"),
    GITHUB_RELEASES_REPO: "Teknoloji-Filozoflari/sahife",
    ...(version ? { APP_VERSION: `v${version}` } : {}),
    LOG_LEVEL: process.env.SAHIFE_LOG_LEVEL || "info",
  };
}

const logs = join(data, "logs");
let database;
let databaseOpen = false;
let child;
let childLog;
let stopping;

function startServer(script, env, args = []) {
  const started = fork(join(server, "dist", ...script), {
    cwd: server,
    env,
    execArgv: args,
    stdio: ["ignore", "pipe", "pipe", "ipc"],
    windowsHide: true,
  });
  started.stdout.pipe(childLog, { end: false });
  started.stderr.pipe(childLog, { end: false });
  return started;
}

const exited = (one) => new Promise((resolve) => (one.exitCode !== null || one.signalCode !== null ? resolve() : one.once("exit", resolve)));

async function migrate(env) {
  child = startServer(["scripts", "migrate.js"], env);
  const running = child;
  await exited(running);
  child = undefined;
  if (running.exitCode !== 0) throw new Error(`Veritabanı bu sürüme hazırlanamadı (kod ${running.exitCode}). Ayrıntı: ${join(logs, "server.log")}`);
}

async function waitReady(origin, running) {
  const deadline = Date.now() + READY_MS;
  while (Date.now() < deadline) {
    if (running.exitCode !== null || running.signalCode !== null)
      throw new Error(`Sunucu açılmadan kapandı (kod ${running.exitCode}). Ayrıntı: ${join(logs, "server.log")}`);
    try {
      const response = await fetch(`${origin}/api/v1/health`, { signal: AbortSignal.timeout(5000) });
      await response.body?.cancel();
      if (response.ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("Sunucu zamanında açılmadı.");
}

async function stop(code = 0) {
  stopping ??= (async () => {
    const running = child;
    if (running && running.exitCode === null && running.signalCode === null) {
      if (running.connected) running.send("stop", () => {});
      const timer = setTimeout(() => running.kill("SIGKILL"), STOP_MS);
      await exited(running);
      clearTimeout(timer);
    }
    if (databaseOpen) await database.stop();
  })();
  await stopping.catch((error) => console.error(error));
  process.exit(code);
}

process.on("message", (message) => message === "stop" && void stop());
process.on("disconnect", () => void stop());
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => void stop());

try {
  await mkdir(join(data, "files", "covers"), { recursive: true, mode: 0o700 });
  await mkdir(join(data, "files", "book-bucket"), { recursive: true });
  await mkdir(logs, { recursive: true });
  const logFile = join(logs, "server.log");
  if ((await stat(logFile).catch(() => null))?.size > MAX_LOG_BYTES) await rename(logFile, `${logFile}.old`);
  childLog = createWriteStream(logFile, { flags: "a" });

  const secrets = await readSecrets();
  const loadPg = () => createRequire(join(server, "package.json"))("pg");
  database = createDatabase({ native, data, password: secrets.databasePassword, logs, loadPg, cleanEnv });
  tell({ type: "progress", step: existsSync(join(data, "database")) ? "database" : "first-run" });
  databaseOpen = true;
  const databaseUrl = await database.start(await freePort());

  const port = await freePort(PREFERRED_PORT);
  const origin = `http://127.0.0.1:${port}`;
  const env = serverEnv(secrets, databaseUrl, origin, port);
  tell({ type: "progress", step: "migrate" });
  if (!stopping) await migrate(env);
  tell({ type: "progress", step: "server" });
  if (!stopping) {
    child = startServer(["main.js"], env, ["--import", new URL("./server-preload.mjs", import.meta.url).href]);
    const running = child;
    await waitReady(origin, running);
    running.once("exit", (code) => {
      if (stopping) return;
      tell({ type: "failed", message: `Sunucu beklenmedik biçimde kapandı (kod ${code}). Ayrıntı: ${logFile}` });
      void stop(1);
    });
    tell({ type: "ready", origin });
  }
} catch (error) {
  if (!stopping) {
    console.error(error);
    tell({ type: "failed", message: String(error?.message ?? error) });
    await stop(1);
  }
}
