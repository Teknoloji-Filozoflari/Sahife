// windows-paths.test.mjs bunu taklit Windows içinde çalıştırır.
const assert = require("node:assert/strict");
const fs = require("fs");
const { once } = require("events");
const { execFile } = require("child_process");
const { promisify } = require("util");
const { Worker } = require("worker_threads");
const path = require("path");
const nodePath = require("node:path");
const { pathToFileURL } = require("url");
const base = process.env.SAHIFE_FAKE_ROOT;

(async () => {
  assert.equal(path, nodePath);
  assert.equal(path.sep, "/");
  assert.equal(path.join(`${base}/C/Kitaplar`, "Alt"), "/C/Kitaplar/Alt");
  assert.equal(path.relative("/C/Kitaplar", `${base}/C/Kitaplar/Alt`), "Alt");
  assert.equal(path.dirname("/C"), "/");
  process.chdir(`${base}/C/Kitaplar`);
  assert.equal(path.resolve("Alt"), "/C/Kitaplar/Alt");
  assert.equal((await import("node:path")).join("/C", "x"), "/C/x");

  const listed = await fs.promises.readdir("/", { withFileTypes: true });
  assert.deepEqual(listed.map((entry) => [entry.name, entry.isDirectory()]), [["C", true], ["D", true]]);
  assert.deepEqual(fs.readdirSync("/"), ["C", "D"]);
  assert.deepEqual(await fs.promises.readdir("/C"), ["Kitaplar"]);
  assert.deepEqual(await promisify(fs.readdir)("/D"), []);
  assert.notEqual((await fs.promises.stat("/")).dev, (await fs.promises.stat("/C")).dev);
  await fs.promises.access("/", fs.constants.R_OK);
  const inside = await fs.promises.readdir("/C/Kitaplar", { withFileTypes: true });
  assert.ok(inside.every((entry) => entry.parentPath === "/C/Kitaplar"));

  assert.equal(await fs.promises.readFile("/C/Kitaplar/a.txt", "utf8"), "merhaba");
  assert.equal(await promisify(fs.readFile)("/C/Kitaplar/a.txt", "utf8"), "merhaba");
  assert.equal(await fs.promises.realpath("/C/Kitaplar/../Kitaplar/a.txt"), "/C/Kitaplar/a.txt");
  assert.equal(fs.realpathSync("/C/Kitaplar"), "/C/Kitaplar");
  assert.equal(fs.realpathSync(`${base}/C/Kitaplar`), fs.realpathSync.native(`${base}/C/Kitaplar`));
  const temp = await fs.promises.mkdtemp(path.join(`${base}/C`, "gecici-"));
  assert.match(temp, /^\/C\/gecici-/);
  assert.equal(await fs.promises.mkdir("/C/yeni/alt", { recursive: true }), "/C/yeni");
  await fs.promises.rename("/C/Kitaplar/a.txt", "/C/yeni/b.txt");
  let text = "";
  for await (const part of fs.createReadStream("/C/yeni/b.txt", "utf8")) text += part;
  assert.equal(text, "merhaba");
  const out = fs.createWriteStream("/C/yeni/c.txt");
  out.end("x");
  await once(out, "close");
  assert.ok(fs.existsSync(`${base}/C/yeni/c.txt`));
  assert.equal(fs.statSync("/C/yeni/c.txt").size, 1);
  assert.equal(await new Promise((resolve) => fs.stat("/C/yok", (error) => resolve(error.code))), "ENOENT");
  const handle = await fs.promises.open("/C/yeni", "r");
  await handle.sync();
  await handle.close();

  const { stdout } = await promisify(execFile)(process.execPath, ["-p", "process.cwd() + process.argv[1]", "/C/yeni/b.txt"], { cwd: "/C/yeni" });
  assert.equal(stdout.trim(), `${fs.realpathSync(base)}/C/yeni${base}/C/yeni/b.txt`);

  fs.writeFileSync(
    "/C/yeni/worker.cjs",
    `require("worker_threads").parentPort.postMessage([require("path").resolve("."), require("fs").readdirSync("/C/yeni").length])`,
  );
  const [message] = await once(new Worker("/C/yeni/worker.cjs"), "message");
  assert.deepEqual(message, ["/C/Kitaplar", 4]);
  fs.writeFileSync("/C/yeni/modul.mjs", `import { basename } from "path"; export const ad = basename("/C/x/y.txt");`);
  assert.equal((await import(pathToFileURL("/C/yeni/modul.mjs").href)).ad, "y.txt");
  const { DatabaseSync } = require("node:sqlite");
  new DatabaseSync("/C/yeni/d.db").close();
  assert.ok(fs.existsSync(`${base}/C/yeni/d.db`));
  console.log("tamam");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
