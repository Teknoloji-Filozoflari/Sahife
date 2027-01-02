// Paketlenmiş uygulamayı (release/*-unpacked ya da verilen yol) geçici bir klasörle açar ve bir
// kullanıcı gibi dener: pencere, kitap ekleme, her biçimden sayfa ve kapak, düzgün kapanma,
// yeniden açınca verinin yerinde olması.
//   node desktop/tests/smoke.mjs [uygulama]        (Linux'ta ekran ister: xvfb-run -a)
import assert from "node:assert/strict";
import { createWriteStream, existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { finished } from "node:stream/promises";
import { _electron as electron } from "playwright-core";

const desktop = fileURLToPath(new URL("../", import.meta.url));
const windows = process.platform === "win32";
const executable = process.argv[2] ?? join(desktop, "release", windows ? "win-unpacked/Sahife.exe" : "linux-unpacked/sahife");
assert.ok(existsSync(executable), `Önce paketi yap: ${executable}`);
const require = createRequire(join(desktop, ".stage/resources/server/package.json"));

// Turkish letters and a space, as in a real person's folder names.
const work = await mkdtemp(join(tmpdir(), "sahife-deneme-"));
const profile = join(work, "Ayşe Gül", "Sahife");
const books = join(work, "Kitaplığım ıİşğ");
const shots = process.env.SAHIFE_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
await mkdir(profile, { recursive: true });

async function makePdf(pages) {
  const { PDFDocument, rgb } = require("pdf-lib");
  const pdf = await PDFDocument.create();
  for (let page = 1; page <= pages; page++) {
    const sheet = pdf.addPage([300, 400]);
    sheet.drawRectangle({ x: 0, y: 0, width: 300, height: 400, color: rgb(0.9, 0.5 / page, 0.2) });
    sheet.drawText(`Page ${page}`, { x: 40, y: 200, size: 30 });
  }
  return pdf.save();
}

async function makeBooks() {
  const fixtures = join(desktop, "../server");
  const add = async (folder, name) => {
    await mkdir(join(books, folder), { recursive: true });
    return join(books, folder, name);
  };
  for (const format of ["epub", "mobi", "azw3"])
    await cp(join(fixtures, `src/modules/story-guides/test-fixtures/a-study-in-scarlet.${format}`), await add(`Kızıl Dosya ${format}`, `Kızıl Dosya.${format}`));
  await cp(join(fixtures, "test/fixtures/audio/chapters-nero.m4b"), await add("Sesli Kitap", "Şiirler.m4b"));
  await cp(join(fixtures, "test/fixtures/audio/id3v2.3-untitled-chapters.mp3"), await add("Sesli MP3", "Öyküler.mp3"));

  await writeFile(await add("PDF Kitap", "Güneş Öğretisi.pdf"), await makePdf(3));

  const sharp = require("sharp");
  const { ZipArchive } = require("archiver");
  const comic = new ZipArchive();
  const out = createWriteStream(await add("Çizgi Roman", "Çizgi Roman.cbz"));
  comic.pipe(out);
  for (let page = 1; page <= 2; page++) {
    const image = await sharp({ create: { width: 300, height: 450, channels: 3, background: page === 1 ? "#d33" : "#33d" } }).png().toBuffer();
    comic.append(image, { name: `${page}.png` });
  }
  await comic.finalize();
  await finished(out);
  // The Windows package has no DjVu program.
  if (!windows) await cp(join(desktop, "tests/fixtures/ornek.djvu"), await add("DjVu Kitap", "Eski Kitap.djvu"));
  // The scanner waits for files of the last minute, in case they are still being copied.
  const old = new Date(Date.now() - 3600_000);
  for (const entry of await readdir(books, { recursive: true })) await utimes(join(books, entry), old, old);
}

// The server writes C:\a as /C/a; typing a Windows path in the app is converted the same way.
const serverPath = (path) => (windows ? `/${path[0].toUpperCase()}${path.slice(2).replaceAll("\\", "/")}` : path);

async function open() {
  const started = Date.now();
  const app = await electron.launch({
    executablePath: executable,
    args: [`--user-data-dir=${profile}`, "--lang=tr", ...(process.getuid?.() === 0 ? ["--no-sandbox"] : [])],
    env: { ...process.env, LANGUAGE: "tr", LANG: "tr_TR.UTF-8" },
    timeout: 60_000,
  });
  running = app;
  const page = await app.firstWindow();
  await page.waitForURL(/^http:\/\/127\.0\.0\.1:/, { timeout: 240_000 });
  const { origin } = new URL(page.url());
  console.log(`Açıldı: ${Math.round((Date.now() - started) / 1000)} sn`);
  const session = await page.evaluate(async () => {
    const response = await fetch("/api/v1/auth/single-user/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    return response.json();
  });
  const call = async (method, path, body, read = "json") => {
    const response = await fetch(`${origin}/api/v1/${path}`, {
      method,
      headers: { Authorization: `Bearer ${session.accessToken}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body && JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
    return read === "json" ? response.json() : Buffer.from(await response.arrayBuffer());
  };
  return { app, page, call, origin };
}

async function close({ app, origin }) {
  const started = Date.now();
  const gone = new Promise((resolve) => app.process().once("exit", resolve));
  await app.evaluate(({ app: electronApp }) => electronApp.quit()).catch(() => {});
  const code = await gone;
  console.log(`Kapandı: ${Math.round((Date.now() - started) / 1000)} sn`);
  assert.equal(code, 0);
  assert.ok(!existsSync(join(profile, "data/database/postmaster.pid")), "Veritabanı açık kalmış");
  await assert.rejects(fetch(origin), "Sunucu açık kalmış");
}

async function until(what, check, seconds = 90) {
  const deadline = Date.now() + seconds * 1000;
  let last;
  while (Date.now() < deadline) {
    last = await check();
    if (last) return last;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Zamanında olmadı: ${what}`);
}

async function printLogs() {
  for (const name of ["app.log", "server.log", "database.log"]) {
    const text = await readFile(join(profile, "data/logs", name), "utf8").catch(() => "");
    console.error(`---- ${name}\n${text.split("\n").slice(-60).join("\n")}`);
  }
}

// Whatever it waits for, the test ends and says how far it came.
let running;
setTimeout(() => {
  console.error("Deneme 8 dakikada bitmedi.");
  void printLogs().finally(() => {
    running?.process().kill("SIGKILL");
    process.exit(1);
  });
}, 8 * 60_000).unref();

const allBooks = async (call) => (await call("POST", "books/query", { pagination: { page: 0, size: 50 } })).items;
try {
  await makeBooks();
  const expected = (await readdir(books)).length;
  let sahife = await open();
  {
    const { page, call } = sahife;
    await page.waitForLoadState("networkidle");
    if (shots) await page.screenshot({ path: join(shots, "ilk-acilis.png") });

    const places = await call("GET", "path/places");
    assert.ok(places.mounts.length > 0, "Klasör seçicide başlangıç yeri yok");
    console.log("Klasör seçici:", places.mounts.join(", "));
    const listing = await call("GET", `path/listing?path=${encodeURIComponent(serverPath(work))}`);
    assert.equal(listing.state, "ok");
    assert.ok(listing.entries.some((entry) => entry.name === "Kitaplığım ıİşğ"));
    if (windows) console.log("Sürücüler:", JSON.stringify((await call("GET", "path/listing?path=/")).entries.map((entry) => [entry.name, entry.mount])));

    const library = await call("POST", "libraries", { name: "Deneme", icon: "BookOpen", folders: [serverPath(books)], watch: true });
    const found = await until("bütün kitapların bulunması", async () => {
      const items = await allBooks(call);
      return items.length === expected && items;
    });
    console.log("Kitaplar bulundu.");
    const formats = {};
    for (const item of found) {
      const book = await call("GET", `books/${item.id}`);
      for (const file of book.files) formats[file.format] = { book, file };
    }
    console.log("Biçimler:", Object.keys(formats).sort().join(", "));
    for (const format of ["epub", "pdf", "cbz", "mobi", "azw3", "m4b", "mp3"]) assert.ok(formats[format], `${format} bulunamadı`);

    for (const format of ["epub", "pdf", "cbz"]) {
      const cover = await until(`${format} kapağı`, () => call("GET", `books/${formats[format].book.id}/cover`, null, "bytes").catch(() => null), 60);
      assert.ok(cover.length > 200, `${format} kapağı boş`);
    }
    console.log("Kapaklar geldi.");
    const pdf = await call("GET", `books/files/${formats.pdf.file.id}/serve`, null, "bytes");
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    const pages = { cbz: 2, ...(windows ? {} : { djvu: 2 }) };
    for (const [format, count] of Object.entries(pages)) {
      const base = `${format}/files/${formats[format].file.id}/pages`;
      const list = await call("GET", base);
      assert.equal(list.length ?? list.pageCount ?? list.pages?.length, count, `${format}: ${JSON.stringify(list)}`);
      assert.ok((await call("GET", `${base}/1`, null, "bytes")).length > 200, `${format} sayfası boş`);
    }
    const epub = await call("GET", `epub/${formats.epub.book.id}/info`);
    assert.ok(JSON.stringify(epub).length > 200);
    for (const format of ["m4b", "mp3"]) {
      const { book } = formats[format];
      const manifest = await call("GET", `audiobooks/${book.id}/manifest`);
      assert.ok(manifest.totalDurationMs > 0, `${format} süresi yok`);
      assert.ok((await call("GET", `audiobooks/${book.id}/assets/${manifest.assets[0].assetId}/content`, null, "bytes")).length > 1000);
    }

    console.log("Sayfalar ve ses geldi.");

    // What a person sees: the library with its covers, then a page of the EPUB.
    assert.equal(await page.evaluate(() => document.documentElement.lang), "tr");
    const view = async (path, name) => {
      await page.goto(`${sahife.origin}${path}`);
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForTimeout(1500);
      if (shots) await page.screenshot({ path: join(shots, `${name}.png`) });
    };
    await view(`/library/${library.id}`, "kitaplik");
    assert.ok(await page.evaluate(() => [...document.images].some((image) => image.naturalWidth > 0)), "Kapaklar görünmüyor");
    await view(`/book/${formats.pdf.book.id}`, "kitap");
    for (const format of ["epub", "pdf"]) await view(`/read/${formats[format].book.id}/${formats[format].file.id}?format=${format}`, `oku-${format}`);
    sahife.formats = formats;
    sahife.library = library;

    console.log("Ekranlar açıldı.");

    // The watcher sees a book added while the app is open.
    await mkdir(join(books, "Sonradan"));
    await writeFile(join(books, "Sonradan/Sonradan Gelen.pdf"), await makePdf(5));
    await until("sonradan eklenen kitap", async () => (await allBooks(call)).length === expected + 1, 60);
  }
  await close(sahife);

  const kept = sahife.library.id;
  sahife = await open();
  const libraries = await sahife.call("GET", "libraries");
  assert.ok(libraries.some((library) => library.id === kept), "Kitaplık yeniden açılınca yok");
  assert.ok((await allBooks(sahife.call)).length === expected + 1, "Kitaplar yeniden açılınca yok");
  await close(sahife);
  console.log("Tamam.");
} catch (error) {
  console.error(error);
  await printLogs();
  process.exitCode = 1;
} finally {
  await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 1000 }).catch(() => {});
}
process.exit();
