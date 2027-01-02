// Masaüstü paketlerini yapar; her sistemin paketi o sistemde yapılır.
//   npm ci --prefix desktop
//   node desktop/build.mjs            → release/ klasörüne paketler
//   node desktop/build.mjs --dir      → yalnız açık klasör (denemek için, daha hızlı)
// Önce sunucu ve istemci derlenmiş olmalıdır (stage.mjs'in başına bak).
// Dosya adlarında sürüm yok; README'deki indirme bağlantıları hep son sürümü verir.
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "electron-builder";
import { stage, stageResources } from "./stage.mjs";

const desktop = fileURLToPath(new URL("./", import.meta.url));
const repo = join(desktop, "..");
const pkg = JSON.parse(await readFile(join(desktop, "package.json"), "utf8"));
const resources = await stageResources();

// The app itself is small: the window, its waiting page and the icon.
const app = join(stage, "app");
await mkdir(app, { recursive: true });
const ICON = join(repo, "client/public/pwa-512x512.png");
for (const file of ["main.mjs", "loading.html"]) await cp(join(desktop, file), join(app, file));
await cp(ICON, join(app, "icon.png"));
await writeFile(
  join(app, "package.json"),
  `${JSON.stringify(
    {
      name: "sahife",
      productName: "Sahife",
      version: pkg.version,
      description: pkg.description,
      homepage: "https://github.com/Teknoloji-Filozoflari/sahife",
      author: "Teknoloji Filozofları",
      license: pkg.license,
      type: "module",
      main: "main.mjs",
      desktopName: "sahife.desktop",
    },
    null,
    2,
  )}\n`,
);

// Linux panels want each size as its own file.
const icons = join(stage, "icons");
await mkdir(icons, { recursive: true });
const sharp = createRequire(join(repo, "server/package.json"))("sharp");
for (const size of [16, 24, 32, 48, 64, 128, 256, 512]) await sharp(ICON).resize(size, size).png().toFile(join(icons, `${size}x${size}.png`));

const linuxMaintainer = "Teknoloji Filozofları <noreply@github.com>";
await build({
  dir: process.argv.includes("--dir"),
  publish: "never",
  config: {
    appId: "com.teknolojifilozoflari.sahife",
    productName: "Sahife",
    copyright: "BookOrbit katkıcıları ve Teknoloji Filozofları, AGPL-3.0",
    directories: { app, output: join(desktop, "release"), buildResources: stage },
    electronVersion: pkg.devDependencies.electron,
    npmRebuild: false,
    asar: true,
    compression: "normal",
    electronLanguages: ["tr", "en-US"],
    // Copied as they are: the packager would leave files out of node_modules.
    afterPack: async ({ appOutDir }) => {
      await cp(resources, join(appOutDir, "resources"), { recursive: true, force: true });
    },
    linux: {
      target: ["AppImage", "deb", "rpm", "pacman"],
      executableName: "sahife",
      artifactName: "Sahife-linux-${arch}.${ext}",
      icon: icons,
      category: "Office",
      maintainer: linuxMaintainer,
      vendor: "Teknoloji Filozofları",
      synopsis: "Kişisel kitaplık ve okuyucu",
      desktop: {
        entry: {
          Name: "Sahife",
          Comment: "E-kitap, PDF, çizgi roman ve sesli kitap kitaplığın",
          "Comment[en]": "Your library of e-books, PDF, comics and audiobooks",
          Keywords: "kitap;e-kitap;epub;pdf;okuyucu;book;ebook;reader;audiobook;",
          StartupWMClass: "sahife",
        },
      },
    },
    // Without build ids: two Electron apps would otherwise own the same file on Fedora.
    rpm: { fpm: ["--rpm-rpmbuild-define=_build_id_links none"] },
    pacman: { depends: ["gtk3", "nss", "alsa-lib", "libxss", "libnotify", "xdg-utils"] },
    win: {
      target: [{ target: "nsis", arch: ["x64"] }],
      artifactName: "Sahife-Kurulum.${ext}",
      icon: ICON,
    },
    nsis: {
      oneClick: false,
      perMachine: false,
      allowToChangeInstallationDirectory: true,
      language: "1055",
      installerLanguages: ["tr_TR"],
      // The library stays when the app is removed.
      deleteAppDataOnUninstall: false,
      shortcutName: "Sahife",
      uninstallDisplayName: "Sahife",
    },
  },
});
