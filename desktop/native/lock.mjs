// Paketin içine girecek yerel programların (PostgreSQL, pgvector, poppler, ffmpeg, djvulibre)
// kilit dosyasını yazar. Yalnız sürüm yükseltirken elle çalıştırılır:
//
//   micromamba create -p ENV --platform linux-64 -c conda-forge --strict-channel-priority \
//     postgresql=18 pgvector poppler djvulibre 'ffmpeg=*=lgpl*'
//   node desktop/native/lock.mjs linux-64 ENV
//
//   micromamba create -p ENV --platform win-64 -c conda-forge --strict-channel-priority \
//     postgresql=18 poppler 'ffmpeg=*=lgpl*'
//   node desktop/native/lock.mjs win-64 ENV
//
// Kilit, her paketin adresini, SHA-256 özetini ve pakete girecek dosyalarını tutar.
// PostgreSQL'in ana sürümü (18) değişirse eski veritabanları açılmaz; önce geçiş yolu gerekir.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const [platform, environment] = process.argv.slice(2);
if (!["linux-64", "win-64"].includes(platform) || !environment) {
  console.error("Kullanım: node desktop/native/lock.mjs linux-64|win-64 ORTAM_KLASÖRÜ");
  process.exit(1);
}
const windows = platform === "win-64";
const env = realpathSync(environment);
const prefix = windows ? join(env, "Library") : env;

const programs = ["postgres", "initdb", "pg_ctl", "pdfinfo", "pdftoppm", "pdftotext", "ffmpeg", "ffprobe"];
const modules = ["plpgsql", "dict_snowball", "pg_trgm", "unaccent"];
if (!windows) {
  programs.push("ddjvu", "djvused");
  modules.push("uuid-ossp", "vector");
}
const extensions = modules.filter((name) => name !== "dict_snowball");

// The DLL names a Windows program or library asks for.
function importsOf(file) {
  const data = readFileSync(file);
  const pe = data.readUInt32LE(0x3c);
  const sections = data.readUInt16LE(pe + 6);
  const optional = pe + 24;
  const table = optional + data.readUInt16LE(pe + 20);
  const offset = (rva) => {
    for (let i = 0; i < sections; i++) {
      const at = table + i * 40;
      const start = data.readUInt32LE(at + 12);
      const size = Math.max(data.readUInt32LE(at + 8), data.readUInt32LE(at + 16));
      if (rva >= start && rva < start + size) return rva - start + data.readUInt32LE(at + 20);
    }
    throw new Error(`${file}: adres çözülemedi`);
  };
  const text = (rva) => {
    const at = offset(rva);
    return data.toString("latin1", at, data.indexOf(0, at));
  };
  // PE32+ data directories: 1 = imports, 13 = delay-load imports.
  const directory = (index) => data.readUInt32LE(optional + 112 + index * 8);
  const names = [];
  if (directory(1))
    for (let at = offset(directory(1)); data.readUInt32LE(at + 12); at += 20) names.push(text(data.readUInt32LE(at + 12)));
  if (directory(13))
    for (let at = offset(directory(13)); data.readUInt32LE(at + 4); at += 32) names.push(text(data.readUInt32LE(at + 4)));
  return names;
}

const files = new Set();
if (windows) {
  const byName = new Map();
  for (const folder of [env, join(env, "Library", "bin")])
    for (const name of readdirSync(folder)) if (/\.dll$/i.test(name) && !/^(api-ms-|ext-ms-|ucrtbase)/i.test(name)) byName.set(name.toLowerCase(), join(folder, name));
  const visit = (file) => {
    if (files.has(file)) return;
    files.add(file);
    for (const name of importsOf(file)) {
      const found = byName.get(name.toLowerCase());
      if (found) visit(found);
      else if (!/^(api-ms-|ext-ms-|ucrtbase)/i.test(name)) system.add(name.toLowerCase());
    }
  };
  const system = new Set();
  for (const name of programs) visit(join(prefix, "bin", `${name}.exe`));
  for (const name of modules) visit(join(prefix, "lib", `${name}.dll`));
  console.log(`Windows'un kendisinden beklenenler: ${[...system].sort().join(", ")}`);
} else {
  const roots = [...programs.map((name) => join(prefix, "bin", name)), ...modules.map((name) => join(prefix, "lib", `${name}.so`))];
  for (const file of roots) files.add(file);
  const output = execFileSync("ldd", roots, { encoding: "utf8" });
  if (output.includes("not found")) throw new Error(output);
  for (const [, path] of output.matchAll(/=> (\S+) \(/g)) {
    const real = join(env, relative(env, path));
    if (path.startsWith(env + sep)) files.add(real);
  }
}

const share = join(prefix, "share");
for (const name of readdirSync(share))
  if (/\.(sql|sample|bki)$/.test(name) || name === "errcodes.txt" || name === "sql_features.txt") files.add(join(share, name));
for (const name of readdirSync(join(share, "extension")))
  if (extensions.some((extension) => name === `${extension}.control` || name.startsWith(`${extension}--`))) files.add(join(share, "extension", name));
for (const folder of ["tsearch_data", "timezonesets", ...(windows ? ["timezone"] : [])])
  for (const entry of readdirSync(join(share, folder), { recursive: true, withFileTypes: true }))
    if (!entry.isDirectory()) files.add(join(entry.parentPath, entry.name));

const owners = new Map();
const packages = [];
for (const name of readdirSync(join(env, "conda-meta"))) {
  if (!name.endsWith(".json")) continue;
  const meta = JSON.parse(readFileSync(join(env, "conda-meta", name), "utf8"));
  const entry = { name: meta.name, version: meta.version, license: meta.license, url: meta.url, sha256: meta.sha256, files: [] };
  packages.push(entry);
  for (const path of meta.files) owners.set(windows ? path.toLowerCase() : path, entry);
}
for (const file of [...files].sort()) {
  const path = relative(env, file).split(sep).join("/");
  const owner = owners.get(windows ? path.toLowerCase() : path);
  if (!owner) throw new Error(`Sahibi bulunamadı: ${path}`);
  if (!existsSync(file)) throw new Error(`Yok: ${path}`);
  owner.files.push(path);
}
const used = packages.filter((entry) => entry.files.length > 0).sort((a, b) => (a.name < b.name ? -1 : 1));
for (const entry of used) if (!/^[0-9a-f]{64}$/.test(entry.sha256)) throw new Error(`Özeti yok: ${basename(entry.url)}`);
const target = fileURLToPath(new URL(`./${platform}.lock.json`, import.meta.url));
writeFileSync(target, `${JSON.stringify(used, null, 1)}\n`);
console.log(`${basename(target)}: ${used.length} paket, ${files.size} dosya`);
