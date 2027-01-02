// Sahife'nin masaüstü uygulaması (Electron). Paketteki sunucuyu ve veritabanını bu bilgisayarda
// açar (runtime/run.mjs) ve sayfayı bir pencerede gösterir; Docker, Node.js ya da tarayıcı
// gerekmez. Kitaplık yalnız bu bilgisayardan açılır. Kişisel veriler:
//   Windows: %LOCALAPPDATA%\Sahife\data
//   Linux:   ~/.local/share/sahife/data
// Güncelleme ve kaldırma bu klasöre dokunmaz. Kitap dosyaları kendi yerinde kalır.
import { app, BrowserWindow, dialog, Menu, session, shell } from "electron";
import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const windows = process.platform === "win32";
const PROJECT_PAGE = "https://github.com/Teknoloji-Filozoflari/sahife";
const RESOURCES = app.isPackaged ? process.resourcesPath : fileURLToPath(new URL("./.stage/resources", import.meta.url));
// On Linux the panel finds the icon through the installed .desktop file, which an AppImage lacks.
const WINDOW_ICON = fileURLToPath(new URL("./icon.png", import.meta.url));
const STEPS = {
  "first-run": "İlk açılış: kitaplığın hazırlanıyor…",
  database: "Kitaplığın açılıyor…",
  migrate: "Kitaplığın açılıyor…",
  server: "Az kaldı…",
};

// Before anything touches the folder, the instance lock included. The database must not travel
// with a roaming Windows profile, so it is not in %APPDATA%.
if (!app.commandLine.hasSwitch("user-data-dir")) {
  const local = windows
    ? process.env.LOCALAPPDATA || join(app.getPath("home"), "AppData", "Local")
    : process.env.XDG_DATA_HOME || join(app.getPath("home"), ".local", "share");
  const base = join(local, windows ? "Sahife" : "sahife");
  mkdirSync(base, { recursive: true });
  app.setPath("userData", base);
}
// Chromium's own files (cache, cookies) stay apart from the library.
app.setPath("sessionData", join(app.getPath("userData"), "window"));
const DATA = join(app.getPath("userData"), "data");

const first = app.requestSingleInstanceLock();
if (!first) app.quit();

let window;
let runtime;
let origin;
let quitting = false;
let reopen = false;

const inApp = (url) => {
  try {
    return !!origin && new URL(url).origin === origin;
  } catch {
    return false;
  }
};
const openOutside = (url) => /^(https?|mailto):/.test(url) && void shell.openExternal(url);

function buildMenu() {
  return Menu.buildFromTemplate([
    {
      label: "Dosya",
      submenu: [
        { label: "Veri klasörünü aç", click: () => void shell.openPath(DATA) },
        { type: "separator" },
        { role: "quit", label: "Çık" },
      ],
    },
    {
      label: "Görünüm",
      submenu: [
        { label: "Yenile", accelerator: "CmdOrCtrl+R", click: () => BrowserWindow.getFocusedWindow()?.webContents.reload() },
        { type: "separator" },
        { role: "zoomIn", label: "Yakınlaştır" },
        { role: "zoomOut", label: "Uzaklaştır" },
        { role: "resetZoom", label: "Özgün boyut" },
        { type: "separator" },
        { role: "togglefullscreen", label: "Tam ekran" },
      ],
    },
    {
      label: "Yardım",
      submenu: [
        { label: "Yeni sürüm var mı?", click: () => void shell.openExternal(`${PROJECT_PAGE}/releases/latest`) },
        { label: "Proje sayfası", click: () => void shell.openExternal(PROJECT_PAGE) },
        { label: "Lisanslar", click: () => void shell.openPath(join(RESOURCES, "licenses")) },
        { type: "separator" },
        { label: `Sürüm ${app.getVersion()}`, enabled: false },
        { label: "Powered by BookOrbit (değiştirilmiş sürüm)", enabled: false },
      ],
    },
  ]);
}

const windowOptions = () => ({
  width: 1280,
  height: 860,
  minWidth: 420,
  minHeight: 500,
  title: "Sahife",
  ...(windows ? {} : { icon: WINDOW_ICON }),
  autoHideMenuBar: true,
  backgroundColor: "#1a1822",
  webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
});

// Sahife's own pages may open a second window ("open in new tab"); other sites open in the browser.
app.on("web-contents-created", (_event, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    if (inApp(url)) return { action: "allow", overrideBrowserWindowOptions: windowOptions() };
    openOutside(url);
    return { action: "deny" };
  });
  contents.on("will-navigate", (event, url) => {
    if (inApp(url)) return;
    event.preventDefault();
    openOutside(url);
  });
});

function say(step) {
  if (!window || window.isDestroyed()) return;
  void window.webContents.executeJavaScript(`document.getElementById("step").textContent = ${JSON.stringify(STEPS[step] ?? "")}`).catch(() => {});
}

// Starts the server and the database; the returned promise gives the address to show.
function startRuntime() {
  const logs = join(DATA, "logs");
  mkdirSync(logs, { recursive: true });
  const log = openSync(join(logs, "app.log"), "w");
  const native = join(RESOURCES, "native", "bin", windows ? "node.exe" : "node");
  runtime = spawn(native, [join(RESOURCES, "runtime", "run.mjs")], {
    cwd: DATA,
    env: { ...process.env, SAHIFE_DATA_DIR: DATA, SAHIFE_VERSION: app.getVersion() },
    stdio: ["ignore", log, log, "ipc"],
    windowsHide: true,
  });
  closeSync(log);
  return new Promise((resolve, reject) => {
    runtime.once("error", reject);
    runtime.on("message", (message) => {
      if (message.type === "progress") say(message.step);
      else if (message.type === "ready") resolve(message.origin);
      else if (message.type === "failed") {
        reject(new Error(message.message));
        // After the start the promise is settled, so this says it.
        if (origin) failed(message.message);
      }
    });
    runtime.once("exit", (code) => {
      runtime = undefined;
      reject(new Error(`Sahife'nin sunucusu kapandı (kod ${code}).`));
    });
  });
}

// Waits until the server and then the database have closed by themselves.
async function stopRuntime() {
  const closing = runtime;
  if (!closing) return;
  const gone = new Promise((resolve) => closing.once("exit", resolve));
  if (closing.connected) closing.send("stop", () => {});
  await gone;
}

let reported = false;
function failed(reason) {
  if (reported || quitting) return;
  reported = true;
  const choice = dialog.showMessageBoxSync({
    type: "error",
    title: "Sahife",
    message: "Sahife açılamadı.",
    detail: `${reason}\n\nKitapların ve kitaplığın yerinde duruyor. Günlük dosyaları sorunun ne olduğunu söyler.`,
    buttons: ["Günlükleri aç", "Kapat"],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  });
  if (choice === 0) void shell.openPath(join(DATA, "logs")).then(() => app.quit());
  else app.quit();
}

app.on("second-instance", () => {
  // Opened again while the last one still closes its database: start once that is done.
  if (quitting) reopen = true;
  if (!window || window.isDestroyed()) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
});

app.on("window-all-closed", () => app.quit());

app.on("before-quit", (event) => {
  if (!runtime || !first) return;
  event.preventDefault();
  if (quitting) return;
  quitting = true;
  for (const open of BrowserWindow.getAllWindows()) open.hide();
  void stopRuntime().finally(() => {
    if (reopen) app.relaunch();
    app.exit(0);
  });
});

if (first)
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(buildMenu());
    // The window has spell checking off, but Chromium would still download its dictionary.
    session.defaultSession.setSpellCheckerLanguages([]);
    session.defaultSession.setPermissionRequestHandler((_contents, permission, allow) =>
      allow(["fullscreen", "clipboard-sanitized-write"].includes(permission)),
    );
    window = new BrowserWindow(windowOptions());
    // Windows is shutting down and will not wait: close the database now, whatever else happens.
    window.on("session-end", () => runtime?.connected && runtime.send("stop", () => {}));
    try {
      await window.loadFile(fileURLToPath(new URL("./loading.html", import.meta.url)));
      const ready = await startRuntime();
      if (quitting || window.isDestroyed()) return;
      origin = ready;
      await window.loadURL(`${origin}/`);
      window.webContents.navigationHistory.clear();
    } catch (error) {
      failed(String(error?.message ?? error));
    }
  });
