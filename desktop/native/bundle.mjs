// Kilitteki paketleri indirir, özetlerini doğrular ve uygulamanın yanına konacak
// "native" klasörünü kurar: node, PostgreSQL, pgvector, poppler, ffmpeg, djvulibre.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, cp, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { zstdDecompressSync } from "node:zlib";
import { KEPUBIFY_WINDOWS, NODE, PGVECTOR } from "./sources.mjs";

const here = fileURLToPath(new URL("./", import.meta.url));
const cache = process.env.SAHIFE_DOWNLOAD_CACHE || join(here, "..", ".cache");

export async function download({ url, sha256 }) {
  const file = join(cache, `${sha256.slice(0, 16)}-${basename(url)}`);
  const digest = (data) => createHash("sha256").update(data).digest("hex");
  if (existsSync(file)) {
    const data = await readFile(file);
    if (digest(data) === sha256) return { file, data };
  }
  await mkdir(cache, { recursive: true });
  let problem;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(300_000) });
      if (!response.ok) throw new Error(`${response.status}`);
      const data = Buffer.from(await response.arrayBuffer());
      if (digest(data) !== sha256) throw new Error("SHA-256 özeti tutmadı");
      await writeFile(`${file}.part`, data);
      await rename(`${file}.part`, file);
      return { file, data };
    } catch (error) {
      problem = error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }
  throw new Error(`İndirilemedi: ${url} (${problem?.message})`, { cause: problem });
}

// Windows'un kendi tar'ı zip de açar; PATH'teki Git tar'ı "C:"yi uzak makine sanır.
const TAR = process.platform === "win32" ? join(process.env.SystemRoot, "System32", "tar.exe") : "tar";

function untar(args, input, folder) {
  execFileSync(TAR, ["-x", ...args], { cwd: folder, input, stdio: [input ? "pipe" : "ignore", "inherit", "inherit"], maxBuffer: 1 << 30 });
}

// A .conda file is an uncompressed zip that holds two .tar.zst archives.
function condaParts(data) {
  const parts = [];
  let end = data.length - 22;
  while (data.readUInt32LE(end) !== 0x06054b50) end--;
  let at = data.readUInt32LE(end + 16);
  for (let left = data.readUInt16LE(end + 10); left > 0; left--) {
    const nameLength = data.readUInt16LE(at + 28);
    const name = data.toString("utf8", at + 46, at + 46 + nameLength);
    const size = data.readUInt32LE(at + 20);
    const header = data.readUInt32LE(at + 42);
    const method = data.readUInt16LE(at + 10);
    const start = header + 30 + data.readUInt16LE(header + 26) + data.readUInt16LE(header + 28);
    if (name.endsWith(".tar.zst")) {
      if (method !== 0) throw new Error(`${name}: beklenmeyen sıkıştırma`);
      parts.push(zstdDecompressSync(data.subarray(start, start + size), { maxOutputLength: 1 << 30 }));
    }
    at += 46 + nameLength + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
  return parts;
}

async function extractConda(entry, folder) {
  const { data } = await download(entry);
  await mkdir(folder, { recursive: true });
  for (const part of condaParts(data)) untar(["-f", "-"], part, folder);
}

// Packages carry their build folder inside binaries. Point it at the system instead: PostgreSQL then
// reads time zones from /usr/share/zoneinfo. The length stays the same ("/usr//////share"), because
// compilers fold the lengths of these strings, and PostgreSQL finds its own folders by comparing them.
function patchPrefix(data, placeholder) {
  const needle = Buffer.from(placeholder);
  const value = Buffer.from("/usr".padEnd(needle.length, "/"));
  let found = 0;
  for (let at = data.indexOf(needle); at >= 0; at = data.indexOf(needle, at + 1)) {
    value.copy(data, at);
    found++;
  }
  return found;
}

// bin/, lib/ ve share/ düzeni korunur; Windows'ta paketlerin "Library" ön eki düşer.
function targetOf(path) {
  if (path.startsWith("Library/")) return path.slice("Library/".length);
  return path.includes("/") ? path : `bin/${path}`;
}

async function mapLimit(items, limit, task) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (queue.length > 0) await task(queue.shift());
    }),
  );
}

const GCC_RUNTIME = /^(_openmp_mutex|lib(gcc|stdcxx|gomp|gfortran\d*|winpthread)(-ng)?)$/;
const LICENSE_FILE = /licen[cs]e|copying|notice|copyright/i;

async function copyLicenses(from, to) {
  if (!existsSync(from)) return;
  await mkdir(dirname(to), { recursive: true });
  await cp(from, to, { recursive: true });
}

async function buildPgvector(work, locked, out, licenses) {
  const source = join(work, "pgvector");
  await mkdir(source);
  const { file } = await download(PGVECTOR);
  untar(["-z", "-f", file, "--strip-components=1"], undefined, source);
  const pgroot = join(work, "pgroot");
  await mkdir(pgroot);
  // The headers and postgres.lib are spread over these packages.
  for (const name of ["postgresql", "libpq", "libintl", "libintl-devel"]) {
    const entry = locked.find((item) => item.name === name) ?? DEVELOPMENT[name];
    const folder = join(work, `dev-${name}`);
    await extractConda(entry, folder);
    for (const part of ["include", "lib", "bin"])
      if (existsSync(join(folder, "Library", part))) await cp(join(folder, "Library", part), join(pgroot, part), { recursive: true });
  }
  const result = spawnSync("nmake", ["/NOLOGO", "/F", "Makefile.win"], {
    cwd: source,
    stdio: "inherit",
    env: { ...process.env, PGROOT: pgroot },
  });
  if (result.status !== 0) throw new Error("pgvector derlenemedi (nmake). Visual Studio komut ortamı gerekir.");
  await cp(join(source, "vector.dll"), join(out, "lib", "vector.dll"));
  await cp(join(source, "vector.control"), join(out, "share", "extension", "vector.control"));
  for (const name of await readdir(join(source, "sql")))
    if (/^vector--.*\.sql$/.test(name)) await cp(join(source, "sql", name), join(out, "share", "extension", name));
  await copyLicenses(join(source, "LICENSE"), join(licenses, "pgvector", "LICENSE"));
}

const DEVELOPMENT = {
  "libintl-devel": {
    url: "https://conda.anaconda.org/conda-forge/win-64/libintl-devel-0.22.5-h5728263_4.conda",
    sha256: "b8d12a5661331ff91da2faff3d62bec2703317b5c4630685a67d657d1570931b",
  },
};

// conda-forge'un Windows derlemesinde uuid-ossp yok. Sahife yalnız uzantının kurulu olmasını
// ister; adlar PostgreSQL'in kendi üreticisine bağlanır.
async function writeUuidExtension(out) {
  const folder = join(out, "share", "extension");
  await writeFile(
    join(folder, "uuid-ossp.control"),
    "comment = 'generate universally unique identifiers (UUIDs)'\ndefault_version = '1.1'\nrelocatable = true\ntrusted = true\n",
  );
  await writeFile(
    join(folder, "uuid-ossp--1.1.sql"),
    "CREATE FUNCTION uuid_generate_v4() RETURNS uuid LANGUAGE sql VOLATILE PARALLEL SAFE AS 'SELECT pg_catalog.gen_random_uuid()';\n",
  );
}

// PostgreSQL and the PDF tools read folder names through Windows's old code page, which has no "ş"
// or "ı" on most computers: a library under such a name would not open. This setting in the program
// itself (Windows 10 1903 and later) makes those names UTF-8.
const UTF8_MANIFEST = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<assembly manifestVersion="1.0" xmlns="urn:schemas-microsoft-com:asm.v1">
  <application xmlns="urn:schemas-microsoft-com:asm.v3">
    <windowsSettings>
      <activeCodePage xmlns="http://schemas.microsoft.com/SMI/2019/WindowsSettings">UTF-8</activeCodePage>
    </windowsSettings>
  </application>
</assembly>
`;

async function useUtf8Names(folder, work) {
  const manifest = join(work, "utf8.manifest");
  await writeFile(manifest, UTF8_MANIFEST);
  for (const name of await readdir(folder)) {
    if (!name.endsWith(".exe")) continue;
    const resource = `${join(folder, name)};#1`;
    const change = (kind) => spawnSync("mt.exe", ["-nologo", "-manifest", manifest, `-${kind}:${resource}`], { encoding: "utf8" });
    // The first adds to the program's own settings, the second is for a program that has none.
    const added = change("updateresource");
    if (added.status === 0) continue;
    const written = change("outputresource");
    if (written.status !== 0) throw new Error(`${name}: mt.exe (Visual Studio komut ortamı) çalışmadı: ${added.stdout}${written.stdout}${written.error ?? ""}`);
  }
}

/** @returns {Promise<object[]>} paketin içine giren yerel parçaların listesi (bildirimler için) */
export async function bundleNative(platform, out, licenses) {
  const locked = JSON.parse(await readFile(join(here, `${platform}.lock.json`), "utf8"));
  const work = await mkdtemp(join(tmpdir(), "sahife-native-"));
  const windows = platform === "win-64";
  try {
    await rm(out, { recursive: true, force: true });
    await mkdir(join(out, "bin"), { recursive: true });
    await mapLimit(locked, 6, async (entry) => {
      const folder = join(work, `pkg-${entry.name}`);
      await extractConda(entry, folder);
      const info = JSON.parse(await readFile(join(folder, "info", "paths.json"), "utf8"));
      const placeholders = new Map(info.paths.filter((item) => item.prefix_placeholder).map((item) => [item._path, item.prefix_placeholder]));
      for (const path of entry.files) {
        const target = join(out, targetOf(path));
        await mkdir(dirname(target), { recursive: true });
        await cp(join(folder, path), target, { dereference: true });
        const placeholder = placeholders.get(path) ?? [...placeholders].find(([name]) => name.startsWith(`${path}.`))?.[1];
        if (placeholder && !windows) {
          const data = await readFile(target);
          if (patchPrefix(data, placeholder) > 0) await writeFile(target, data);
        }
        if (!windows && path.startsWith("bin/")) await chmod(target, 0o755);
      }
      await copyLicenses(join(folder, "info", "licenses"), join(licenses, entry.name));
      await rm(folder, { recursive: true, force: true });
    });
    const parts = locked.map(({ name, version, license, url }) => ({ name, version, license, url }));
    if (windows) {
      await useUtf8Names(join(out, "bin"), work);
      await buildPgvector(work, locked, out, licenses);
      await writeUuidExtension(out);
      parts.push({ name: "pgvector", version: PGVECTOR.version, license: "PostgreSQL", url: PGVECTOR.url });
    }

    const node = join(work, "node");
    await mkdir(node);
    const archive = await download(NODE[platform]);
    untar(["-f", archive.file, "--strip-components=1"], undefined, node);
    await cp(windows ? join(node, "node.exe") : join(node, "bin", "node"), join(out, "bin", windows ? "node.exe" : "node"));
    await copyLicenses(join(node, "LICENSE"), join(licenses, "node", "LICENSE"));
    parts.push({ name: "node", version: NODE.version, license: "MIT", url: NODE[platform].url });

    for (const entry of locked)
      if (!existsSync(join(licenses, entry.name)) || !(await hasLicense(join(licenses, entry.name))))
        // conda-forge leaves the texts out of the GCC runtime packages.
        if (GCC_RUNTIME.test(entry.name)) await copyLicenses(join(here, "gcc-lisansi"), join(licenses, entry.name));
        else console.warn(`Uyarı: ${entry.name} paketinde lisans dosyası yok.`);
    return parts;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function hasLicense(folder) {
  for (const name of await readdir(folder, { recursive: true }))
    if (LICENSE_FILE.test(name) || (await stat(join(folder, name))).isFile()) return true;
  return false;
}

export async function addWindowsKepubify(folder) {
  const { data } = await download(KEPUBIFY_WINDOWS);
  await writeFile(join(folder, "kepubify-windows-64bit.exe"), data);
}
