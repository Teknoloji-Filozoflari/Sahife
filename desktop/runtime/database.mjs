// Uygulamayla gelen PostgreSQL: ilk açılışta kurar, açar, düzgünce kapatır.
// Yalnız 127.0.0.1'i, her açılışta boş bulunan bir kapıdan dinler ve parola ister.
import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { appendFile, mkdir, readFile, rename, rm, stat, truncate, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const USER = "sahife";
const MAJOR = "18";
const START_SECONDS = 180;
const MAX_LOG_BYTES = 5 * 1024 * 1024;

export function createDatabase({ native, data, password, logs, loadPg, cleanEnv }) {
  const folder = join(data, "database");
  const log = join(logs, "database.log");
  const program = (name) => join(native, "bin", process.platform === "win32" ? `${name}.exe` : name);
  // Messages in one language, whatever the computer's: only the log shows them.
  const env = { ...cleanEnv, LC_MESSAGES: "C", PGPASSWORD: undefined };
  const options = { env, windowsHide: true, maxBuffer: 8 * 1024 * 1024 };
  const pgCtl = (args) =>
    // The database outlives pg_ctl and would keep any pipe of ours open, so it gets none.
    new Promise((resolve, reject) => {
      const child = spawn(program("pg_ctl"), ["-D", folder, ...args], { env, windowsHide: true, stdio: "ignore" });
      child.once("error", reject);
      child.once("exit", (code) => resolve(code));
    });

  async function create() {
    const fresh = `${folder}.new`;
    const passwordFile = join(data, ".database-password");
    await rm(fresh, { recursive: true, force: true });
    try {
      await writeFile(passwordFile, password, { mode: 0o600 });
      await run(
        program("initdb"),
        [
          "-D",
          fresh,
          `--username=${USER}`,
          `--pwfile=${passwordFile}`,
          "--auth=scram-sha-256",
          "--encoding=UTF8",
          "--locale=C",
          "--locale-provider=icu",
          "--icu-locale=und",
          "--no-instructions",
        ],
        options,
      );
      await appendFile(join(fresh, "postgresql.conf"), "\n# Sahife her açılışta yazar.\ninclude = 'sahife.conf'\n");
      // Only a finished database gets the real name, so a start cut short begins again.
      await rename(fresh, folder);
    } finally {
      await rm(passwordFile, { force: true });
    }
  }

  const connect = async (port, database) => {
    const { Client } = loadPg();
    const client = new Client({ host: "127.0.0.1", port, user: USER, password, database, connectionTimeoutMillis: 15_000 });
    await client.connect();
    return client;
  };

  async function prepare(port) {
    const admin = await connect(port, "postgres");
    try {
      const found = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [USER]);
      if (found.rowCount === 0) await admin.query(`CREATE DATABASE ${USER}`);
    } finally {
      await admin.end();
    }
    const client = await connect(port, USER);
    try {
      // An update can bring newer sorting rules; indexes built with the old ones would miss rows.
      const { rows } = await client.query(
        "SELECT datcollversion IS DISTINCT FROM pg_database_collation_actual_version(oid) AS stale FROM pg_database WHERE datname = current_database()",
      );
      if (rows[0].stale) {
        await client.query(`REINDEX DATABASE ${USER}`);
        await client.query(`ALTER DATABASE ${USER} REFRESH COLLATION VERSION`);
      }
    } finally {
      await client.end();
    }
  }

  return {
    log,
    async start(port) {
      await mkdir(logs, { recursive: true });
      if ((await stat(log).catch(() => null))?.size > MAX_LOG_BYTES) await truncate(log);
      if (!existsSync(join(folder, "PG_VERSION"))) await create();
      const version = (await readFile(join(folder, "PG_VERSION"), "utf8")).trim();
      if (version !== MAJOR) throw new Error(`Veritabanı PostgreSQL ${version} ile kurulmuş, bu uygulama ${MAJOR} ile geliyor.`);
      // A database left open by an app that was killed: close it, then start our own.
      if ((await pgCtl(["status"])) === 0) await this.stop();
      await writeFile(
        join(folder, "sahife.conf"),
        [
          "listen_addresses = '127.0.0.1'",
          `port = ${port}`,
          "unix_socket_directories = ''",
          "max_connections = 50",
          "shared_buffers = 128MB",
          "timezone = 'UTC'",
          "log_timezone = 'UTC'",
          "logging_collector = off",
          "log_min_messages = warning",
          "",
        ].join("\n"),
      );
      const code = await pgCtl(["start", "-w", "-t", String(START_SECONDS), "-s", "-l", log]);
      if (code !== 0) throw new Error(`Veritabanı açılamadı (kod ${code}). Ayrıntı: ${log}`);
      await prepare(port);
      return `postgres://${USER}:${encodeURIComponent(password)}@127.0.0.1:${port}/${USER}`;
    },
    async stop() {
      const code = await pgCtl(["stop", "-w", "-t", "60", "-s", "-m", "fast"]);
      if (code !== 0 && (await pgCtl(["status"])) === 0) await pgCtl(["stop", "-w", "-t", "30", "-s", "-m", "immediate"]);
    },
  };
}
