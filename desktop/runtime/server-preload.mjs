// Sunucudan önce yüklenir. Windows'ta süreçlere kapanma sinyali gitmez; "stop" iletisi ya da
// kopan bağlantı, sunucunun SIGTERM'de yaptığı düzgün kapanışı başlatır.
import { isMainThread } from "node:worker_threads";

if (process.platform === "win32") {
  const { installWindowsPaths } = await import("./windows-paths.mjs");
  await installWindowsPaths();
}

if (isMainThread && process.send) {
  let asked = false;
  const close = () => {
    if (asked) return;
    asked = true;
    if (process.listenerCount("SIGTERM") > 0) process.emit("SIGTERM", "SIGTERM");
    else process.exit(0);
  };
  process.on("message", (message) => message === "stop" && close());
  process.on("disconnect", close);
}
