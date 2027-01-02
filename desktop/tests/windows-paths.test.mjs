// Yol çevirisini Windows olmadan dener: "C:\" yerine geçici bir klasör konur. Gerçek Windows'ta
// son denemenin yerini paketlenmiş uygulamanın denemesi (smoke.mjs) tutar.
// Çalıştır: node --test desktop/tests/windows-paths.test.mjs
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { windowsMapping as w } from "../runtime/windows-paths.mjs";

test("Windows yolları sunucunun biçimine çevrilir ve geri döner", () => {
  for (const [native, virtual] of [
    ["C:\\Users\\Ayşe\\Kitaplar", "/C/Users/Ayşe/Kitaplar"],
    ["D:\\", "/D"],
    ["\\\\nas\\kitaplar\\Türkçe", "/UNC/nas/kitaplar/Türkçe"],
  ]) {
    assert.equal(w.toVirtual(native), virtual);
    assert.equal(w.toNative(virtual), native);
  }
  assert.equal(w.toVirtual("c:/Users//x"), "/C/Users//x");
  assert.equal(w.toVirtual("\\\\?\\C:\\uzun\\yol"), "/C/uzun/yol");
  assert.equal(w.toVirtual("\\\\?\\UNC\\nas\\kitaplar\\a"), "/UNC/nas/kitaplar/a");
  assert.equal(w.toNative("\\C\\Users"), "C:\\Users");
});

test("yol olmayan yazılara dokunulmaz", () => {
  for (const text of ["", ".", "kitap.epub", "a/b", "/", "/api/v1", "/tmp/x", "/c/x", "-i", "a\\b", "C:dosya", "\\\\.\\pipe\\x"]) {
    assert.equal(w.toNative(text), text);
    assert.equal(w.toVirtual(text), text);
  }
});

test("fs, path ve alt programlar çevrilmiş yolla çalışır", { skip: process.platform === "win32" }, () => {
  const base = mkdtempSync(join(tmpdir(), "sahife-paths-"));
  mkdirSync(join(base, "C", "Kitaplar", "Alt"), { recursive: true });
  mkdirSync(join(base, "C", "Windows"));
  mkdirSync(join(base, "D", "$RECYCLE.BIN"), { recursive: true });
  writeFileSync(join(base, "C", "Kitaplar", "a.txt"), "merhaba");
  const check = fileURLToPath(new URL("./windows-paths-check.cjs", import.meta.url));
  const preload = new URL("./fake-windows-preload.mjs", import.meta.url).href;
  const result = spawnSync(process.execPath, ["--import", preload, check], { env: { ...process.env, SAHIFE_FAKE_ROOT: base }, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /tamam/);
});
