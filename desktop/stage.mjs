// Paketin içine girecek klasörü (resources) hazırlar: derlenmiş sunucu ve istemci, veritabanı
// ve yardımcı programlar, lisanslar. Önce sunucu ve istemci derlenmiş olmalıdır:
//   pnpm install --frozen-lockfile
//   pnpm --filter @bookorbit/types build; pnpm --filter client build-only; pnpm --filter server build
//   node desktop/stage.mjs
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, cp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { addWindowsKepubify, bundleNative } from "./native/bundle.mjs";
import { writeNotices } from "./notices.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));
const windows = process.platform === "win32";
const platform = windows ? "win-64" : "linux-64";

export const stage = join(repo, "desktop", ".stage");

async function size(folder) {
  let total = 0;
  for (const entry of await readdir(folder, { recursive: true, withFileTypes: true }))
    if (entry.isFile()) total += (await stat(join(entry.parentPath, entry.name))).size;
  return `${Math.round(total / 1024 / 1024)} MB`;
}

async function stageServer(server) {
  for (const built of ["server/dist/main.js", "client/dist/index.html"])
    if (!existsSync(join(repo, built))) throw new Error(`Önce derle: ${built} yok.`);
  // "hoisted": plain folders without symlinks, which installers and Windows cannot carry, and shorter paths.
  const settings = ["--config.allow-unused-patches=true", "--config.node-linker=hoisted"];
  const result = spawnSync("pnpm", [...settings, "--filter", "server", "deploy", "--prod", "--legacy", server], {
    cwd: repo,
    stdio: "inherit",
    shell: windows,
  });
  if (result.status !== 0) throw new Error("Sunucunun bağımlılıkları hazırlanamadı.");
  // pnpm deploy leaves the sources as well; the layout below is the Dockerfile's.
  const kept = new Set(["node_modules", "package.json"]);
  for (const name of await readdir(server)) if (!kept.has(name)) await rm(join(server, name), { recursive: true, force: true });
  await cp(join(repo, "server/dist"), join(server, "dist"), { recursive: true });
  await cp(join(repo, "server/src/db/migrations"), join(server, "migrations"), {
    recursive: true,
    filter: (path) => !/_snapshot\.json$/.test(path),
  });
  await cp(join(repo, "client/dist"), join(server, "public"), { recursive: true });
  await cp(join(repo, "client/src/locales"), join(server, "locales"), { recursive: true });
  await cp(join(repo, "server/vendor/foliate"), join(server, "vendor/foliate"), { recursive: true });
  await cp(join(repo, "koreader-plugin/bookorbit.koplugin"), join(server, "koreader-plugin/bookorbit.koplugin"), { recursive: true });
  const kepubify = join(server, "bin", "kepubify");
  await mkdir(kepubify, { recursive: true });
  if (windows) await addWindowsKepubify(kepubify);
  else {
    await cp(join(repo, "server/bin/kepubify/kepubify-linux-64bit"), join(kepubify, "kepubify-linux-64bit"));
    await chmod(join(kepubify, "kepubify-linux-64bit"), 0o755);
  }

  // As in the published image: attestation stays strict whatever NODE_ENV says.
  const release = join(server, "dist/modules/app-attest/release-build.js");
  const source = await readFile(release, "utf8");
  const changed = source.replace("const RELEASE_BUILD = false;", "const RELEASE_BUILD = true;");
  if (changed === source) throw new Error(`${release}: RELEASE_BUILD bulunamadı.`);
  await writeFile(release, changed);

  // Only for developers: types and maps to the sources.
  for (const entry of await readdir(server, { recursive: true, withFileTypes: true }))
    if (entry.isFile() && /\.(map|d\.[cm]?ts|tsbuildinfo)$/.test(entry.name)) await rm(join(entry.parentPath, entry.name));
}

export async function stageResources() {
  const resources = join(stage, "resources");
  const licenses = join(resources, "licenses");
  await rm(stage, { recursive: true, force: true });
  await mkdir(licenses, { recursive: true });
  const [parts] = await Promise.all([
    bundleNative(platform, join(resources, "native"), join(licenses, "native")),
    stageServer(join(resources, "server")),
    cp(join(repo, "desktop/runtime"), join(resources, "runtime"), { recursive: true }),
  ]);
  for (const name of ["LICENSE", "NOTICE", "ADDITIONAL_TERMS.md"]) await cp(join(repo, name), join(resources, name));
  await writeNotices({ parts, server: join(resources, "server"), licenses });
  for (const name of ["native", "server", "licenses"]) console.log(`${name}: ${await size(join(resources, name))}`);
  return resources;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await stageResources();
