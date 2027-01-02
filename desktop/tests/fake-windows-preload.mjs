// Windows'u taklit eder: SAHIFE_FAKE_ROOT altındaki C, D… klasörleri sürücü sayılır.
import { installWindowsPaths } from "../runtime/windows-paths.mjs";

const base = process.env.SAHIFE_FAKE_ROOT;
await installWindowsPaths({
  toNative: (path) => (/^\/[A-Z](\/|$)/.test(path) ? base + path : path),
  toVirtual: (path) => (path.startsWith(`${base}/`) ? path.slice(base.length) : path),
  drives: () => ["C", "D", "E"],
  systemDrive: "C",
});
