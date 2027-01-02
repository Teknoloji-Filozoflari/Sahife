// Pakete giren her hazır parçanın adını, sürümünü, lisansını ve kaynağını yazar.
import { existsSync } from "node:fs";
import { cp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

// Their package.json does not say it, their own license text does.
const UNSTATED = { "passport-strategy": "MIT", pause: "MIT" };
const LICENSE_FILE = /^(licen[cs]e|copying|notice|copyright)/i;

// Every package beside the server, the ones nested in others included.
async function nodePackages(modules, licenses) {
  const found = new Map();
  const visit = async (folder) => {
    const file = join(folder, "package.json");
    if (!existsSync(file)) return;
    const { name, version, license, repository, homepage } = JSON.parse(await readFile(file, "utf8"));
    if (!name || !version || found.has(`${name}@${version}`)) return;
    const texts = (await readdir(folder)).filter((entry) => LICENSE_FILE.test(entry));
    found.set(`${name}@${version}`, {
      name,
      version,
      license: typeof license === "string" ? license : (license?.type ?? UNSTATED[name] ?? "belirtilmemiş"),
      url: (typeof repository === "string" ? repository : repository?.url) ?? homepage ?? `https://www.npmjs.com/package/${name}`,
    });
    for (const text of texts) {
      const target = join(licenses, `${name.replace("/", "+")}@${version}`, text);
      await mkdir(dirname(target), { recursive: true });
      await cp(join(folder, text), target, { recursive: true });
    }
  };
  const walk = async (folder) => {
    for (const name of await readdir(folder)) {
      if (name === ".bin" || name === ".pnpm") continue;
      const inside = name.startsWith("@") ? (await readdir(join(folder, name))).map((scoped) => join(name, scoped)) : [name];
      for (const one of inside) {
        await visit(join(folder, one));
        if (existsSync(join(folder, one, "node_modules"))) await walk(join(folder, one, "node_modules"));
      }
    }
  };
  await walk(modules);
  return [...found.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
}

const table = (items) => items.map(({ name, version, license, url }) => `- ${name} ${version} (${license}) ${url}`).join("\n");

export async function writeNotices({ parts, server, licenses }) {
  const packages = await nodePackages(join(server, "node_modules"), join(licenses, "npm"));
  const native = [...parts].sort((a, b) => (a.name < b.name ? -1 : 1));
  await writeFile(
    join(licenses, "UCUNCU-TARAF-BILDIRIMLERI.md"),
    `# Üçüncü taraf bildirimleri

Sahife, BookOrbit'in değiştirilmiş bir sürümüdür ve AGPL-3.0 ile dağıtılır. Koşullar üst
klasördeki LICENSE, NOTICE ve ADDITIONAL_TERMS.md dosyalarındadır. Sahife'nin kaynak kodu:
https://github.com/Teknoloji-Filozoflari/sahife

Paket, aşağıdaki hazır parçaları da taşır. Lisans metinleri bu klasörün içindeki \`native\` ve
\`npm\` klasörlerindedir. Electron'un ve Chromium'un bildirimleri uygulamanın kurulu olduğu
klasördeki LICENSE.electron.txt ve LICENSES.chromium.html dosyalarındadır.

## Ayrı çalışan programlar ve kitaplıkları

PostgreSQL, poppler, ffmpeg (LGPL derlemesi), djvulibre (yalnız Linux) ve bağlı kitaplıklar
conda-forge'un değiştirilmemiş derlemeleridir; yalnız içlerindeki derleme klasörü adresi sistemin
adresiyle değiştirilmiştir. Her birinin kaynak kodu ve derleme tarifi
https://github.com/conda-forge altında, paketin adıyla (ADI-feedstock) durur.

${table(native)}

## Sunucunun npm paketleri

${table(packages)}
`,
  );
}
