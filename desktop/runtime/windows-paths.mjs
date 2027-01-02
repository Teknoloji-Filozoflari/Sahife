// BookOrbit'in sunucusu klasör yollarını POSIX biçiminde bekler ("/" ile başlar, "/" ile ayrılır).
// Windows'ta bu dosya sunucuya C:\Kitaplar'ı /C/Kitaplar olarak gösterir; böylece sunucunun
// kodu değişmeden kalır. Çeviri iki yerde olur:
//   - "path" modülü: sunucu ve paketleri posix-path.cjs'i alır (Node'un kendi içi almaz).
//   - "fs", "child_process" ve benzerleri: /C/… alınca gerçek yola çevirip çağırır. Yanıtlar,
//     soru nasıl sorulduysa o biçimde döner; Node'un kendi modül yükleyicisi bu yüzden etkilenmez.
import childProcess from "node:child_process";
import fs from "node:fs";
import { createRequire, registerHooks, syncBuiltinESMExports } from "node:module";
import url, { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import workerThreads from "node:worker_threads";

const require = createRequire(import.meta.url);

/** C:\a\b <-> /C/a/b, \\sunucu\paylaşım\a <-> /UNC/sunucu/paylaşım/a. Başka yazılara dokunmaz. */
export const windowsMapping = {
  toNative(path) {
    const drive = /^[\\/]([A-Z])(?:[\\/]+(.*))?$/s.exec(path);
    if (drive) return `${drive[1]}:\\${(drive[2] ?? "").replaceAll("/", "\\")}`;
    const share = /^[\\/]UNC[\\/]+([^\\/]+[\\/]+[^\\/]+.*)$/s.exec(path);
    return share ? `\\\\${share[1].replaceAll("/", "\\")}` : path;
  },
  toVirtual(path) {
    const plain = path.startsWith("\\\\?\\UNC\\") ? `\\\\${path.slice(8)}` : path.startsWith("\\\\?\\") ? path.slice(4) : path;
    const drive = /^([A-Za-z]):(?:[\\/]+(.*))?$/s.exec(plain);
    if (drive) {
      const rest = (drive[2] ?? "").replaceAll("\\", "/");
      return rest ? `/${drive[1].toUpperCase()}/${rest}` : `/${drive[1].toUpperCase()}`;
    }
    const share = /^\\\\([^\\/?.][^\\/]*[\\/]+[^\\/]+.*)$/s.exec(plain);
    return share ? `/UNC/${share[1].replaceAll("\\", "/")}` : path;
  },
  // A and B are floppy drives: asking an empty one can take seconds.
  drives: () => [..."CDEFGHIJKLMNOPQRSTUVWXYZ"],
  systemDrive: (process.env.SystemDrive ?? "C:")[0].toUpperCase(),
};

const ROOT_HIDDEN = /^(?:\$.*|System Volume Information|Recovery|Config\.Msi)$/i;
const SYSTEM_HIDDEN = /^(?:Windows(?:\.old)?|ProgramData|Program Files.*|PerfLogs|Documents and Settings|Windows\.~.*|MSOCache|OneDriveTemp)$/i;
const SAFE_INODE = (1n << 53n) - 1n;

/** Folders the server gets as settings and uses as they are written. */
const SERVER_FOLDERS = ["APP_DATA_PATH", "KOREADER_PLUGIN_PATH", "PICKER_HOME_PATH"];

export function installWindowsPaths(mapping = windowsMapping) {
  const { toNative, toVirtual } = mapping;
  for (const name of SERVER_FOLDERS) if (process.env[name]) process.env[name] = toVirtual(process.env[name]);
  const native = (value) => (typeof value === "string" ? toNative(value) : value);
  const isVirtual = (value) => typeof value === "string" && toNative(value) !== value;
  // Answers come back in the form the question had.
  const like = (asked, answer) => (isVirtual(asked) && typeof answer === "string" ? toVirtual(answer) : answer);

  globalThis[Symbol.for("sahife.paths")] = { toVirtual };
  const pathUrl = pathToFileURL(require.resolve("./posix-path.cjs")).href;
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "path" || specifier === "node:path") return { url: pathUrl, shortCircuit: true };
      if (!isVirtual(specifier)) return next(specifier, context);
      const file = toNative(specifier);
      return next(context.conditions?.includes("import") ? pathToFileURL(file).href : file, context);
    },
  });

  const original = { ...fs };
  const originalPromises = { ...fs.promises };

  // ---- "/" : the list of drives ----
  const driveRoot = (path) => (typeof path === "string" ? /^\/([A-Z])\/?$/.exec(path)?.[1] : undefined);
  const nameOf = (entry) => (typeof entry === "string" ? entry : Buffer.isBuffer(entry) ? entry.toString() : entry.name);
  const visible = (path, entries) => {
    const drive = driveRoot(path);
    if (!drive) return entries;
    return entries.filter((entry) => !ROOT_HIDDEN.test(nameOf(entry)) && !(drive === mapping.systemDrive && SYSTEM_HIDDEN.test(nameOf(entry))));
  };
  const asEntries = (letters, options) =>
    options?.withFileTypes ? letters.map((letter) => new fs.Dirent(letter, fs.constants.UV_DIRENT_DIR, "/")) : letters;
  const fixParent = (path, entries) => {
    if (isVirtual(path) && entries[0]?.parentPath !== undefined) for (const entry of entries) entry.parentPath = toVirtual(entry.parentPath);
    return entries;
  };

  // ---- File numbers: NTFS uses 64 bits, a JS number holds 53 ----
  const inode = (wide) => Number(wide & SAFE_INODE);
  const fixBig = (stats) => {
    if (stats && typeof stats.ino === "bigint") stats.ino &= SAFE_INODE;
    return stats;
  };
  const rootStat = (stats) => {
    if (stats) stats.dev = typeof stats.dev === "bigint" ? 0n : 0;
    return stats;
  };
  const systemRoot = `/${mapping.systemDrive}`;

  for (const name of ["stat", "lstat"]) {
    const sync = original[`${name}Sync`];
    fs[`${name}Sync`] = (path, options) => {
      const target = native(path === "/" ? systemRoot : path);
      const stats = fixBig(sync(target, options));
      if (stats && typeof stats.ino === "number" && stats.ino > Number.MAX_SAFE_INTEGER) {
        const wide = sync(target, { bigint: true, throwIfNoEntry: false });
        if (wide) stats.ino = inode(wide.ino);
      }
      return path === "/" ? rootStat(stats) : stats;
    };
    const asked = originalPromises[name];
    fs.promises[name] = async (path, options) => {
      const target = native(path === "/" ? systemRoot : path);
      const stats = fixBig(await asked(target, options));
      if (stats && typeof stats.ino === "number" && stats.ino > Number.MAX_SAFE_INTEGER) {
        const wide = await asked(target, { bigint: true }).catch(() => null);
        if (wide) stats.ino = inode(wide.ino);
      }
      return path === "/" ? rootStat(stats) : stats;
    };
    fs[name] = (path, options, callback) => {
      const done = callback ?? options;
      fs.promises[name](path, callback ? options : undefined).then(
        (stats) => process.nextTick(done, null, stats),
        (error) => process.nextTick(done, error),
      );
    };
  }
  const fstat = original.fstat;
  fs.fstat = (fd, options, callback) => {
    const done = callback ?? options;
    fstat(fd, callback ? options : {}, (error, stats) => {
      if (error || typeof stats.ino === "bigint" || stats.ino <= Number.MAX_SAFE_INTEGER) return done(error, fixBig(stats));
      fstat(fd, { bigint: true }, (failed, wide) => {
        if (!failed) stats.ino = inode(wide.ino);
        done(null, stats);
      });
    });
  };
  fs.fstatSync = (fd, options) => {
    const stats = fixBig(original.fstatSync(fd, options));
    if (typeof stats.ino === "number" && stats.ino > Number.MAX_SAFE_INTEGER) stats.ino = inode(original.fstatSync(fd, { bigint: true }).ino);
    return stats;
  };

  // ---- Reading folders ----
  const readdir = originalPromises.readdir;
  fs.promises.readdir = async (path, options) => {
    if (path === "/") {
      const found = await Promise.all(
        mapping.drives().map((letter) =>
          originalPromises.stat(toNative(`/${letter}`)).then(
            () => letter,
            () => null,
          ),
        ),
      );
      return asEntries(found.filter(Boolean), options);
    }
    return fixParent(path, visible(path, await readdir(native(path), options)));
  };
  fs.readdir = (path, options, callback) => {
    const done = callback ?? options;
    fs.promises.readdir(path, callback ? options : undefined).then(
      (entries) => process.nextTick(done, null, entries),
      (error) => process.nextTick(done, error),
    );
  };
  fs.readdirSync = (path, options) => {
    if (path === "/") return asEntries(mapping.drives().filter((letter) => original.existsSync(toNative(`/${letter}`))), options);
    return fixParent(path, visible(path, original.readdirSync(native(path), options)));
  };

  // ---- Everything that takes one or two paths ----
  const ONE = [
    "access", "appendFile", "chmod", "chown", "createReadStream", "createWriteStream", "exists", "lchown", "lutimes", "mkdir",
    "mkdtemp", "open", "openAsBlob", "opendir", "readFile", "readlink", "rm", "rmdir", "statfs", "truncate", "unlink",
    "unwatchFile", "utimes", "watch", "watchFile", "writeFile",
  ];
  const TWO = ["copyFile", "cp", "link", "rename", "symlink"];
  const ANSWERS = new Set(["mkdir", "mkdtemp", "readlink"]);
  const translate = (args, count) => args.map((arg, index) => (index < count ? native(arg) : arg));
  const answerBack = (args) => {
    const last = args.at(-1);
    if (typeof last !== "function") return args;
    return [...args.slice(0, -1), (error, answer) => last(error, like(args[0], answer))];
  };
  for (const [names, count] of [
    [ONE, 1],
    [TWO, 2],
  ])
    for (const name of names) {
      const answers = ANSWERS.has(name);
      const callbackForm = original[name];
      if (callbackForm) {
        fs[name] = (...args) => callbackForm(...translate(answers ? answerBack(args) : args, count));
        const custom = callbackForm[promisify.custom];
        if (custom) Object.defineProperty(fs[name], promisify.custom, { value: (...args) => custom(...translate(args, count)) });
      }
      const sync = original[`${name}Sync`];
      if (sync) fs[`${name}Sync`] = (...args) => (answers ? like(args[0], sync(...translate(args, count))) : sync(...translate(args, count)));
      const promised = originalPromises[name];
      if (promised)
        fs.promises[name] = answers
          ? async (...args) => like(args[0], await promised(...translate(args, count)))
          : (...args) => promised(...translate(args, count));
    }

  const root = (path) => path === "/";
  const realpathSync = original.realpathSync;
  fs.realpathSync = Object.assign((path, options) => (root(path) ? path : like(path, realpathSync(native(path), options))), {
    native: (path, options) => (root(path) ? path : like(path, realpathSync.native(native(path), options))),
  });
  const realpathPromise = originalPromises.realpath;
  fs.promises.realpath = async (path, options) => (root(path) ? path : like(path, await realpathPromise(native(path), options)));
  const realpathCallback = (path, options, callback) => {
    const done = callback ?? options;
    fs.promises.realpath(path, callback ? options : undefined).then(
      (answer) => process.nextTick(done, null, answer),
      (error) => process.nextTick(done, error),
    );
  };
  fs.realpath = Object.assign(realpathCallback, { native: realpathCallback });
  const access = fs.promises.access;
  fs.promises.access = async (path, mode) => (root(path) ? undefined : access(path, mode));

  // ---- Open files ----
  const probe = originalPromises.open(new URL(import.meta.url), "r");
  const handles = probe.then(async (handle) => {
    const prototype = Object.getPrototypeOf(handle);
    await handle.close();
    const { stat, sync } = prototype;
    prototype.stat = async function (options) {
      const stats = fixBig(await stat.call(this, options));
      if (typeof stats.ino === "number" && stats.ino > Number.MAX_SAFE_INTEGER) stats.ino = inode((await stat.call(this, { bigint: true })).ino);
      return stats;
    };
    // Windows cannot flush a folder; the server does it after a rename to be extra safe.
    prototype.sync = async function () {
      try {
        await sync.call(this);
      } catch (error) {
        if (error?.code !== "EPERM") throw error;
      }
    };
  });

  // ---- Other programs, workers, addresses ----
  const nativeArgs = (args) => args.map((arg) => (isVirtual(arg) ? toNative(arg) : arg));
  const nativeCall = (args) =>
    args.map((arg, index) => {
      if (index === 0) return native(arg);
      if (Array.isArray(arg)) return nativeArgs(arg);
      if (arg && typeof arg === "object" && typeof arg.cwd === "string") return { ...arg, cwd: native(arg.cwd) };
      return arg;
    });
  for (const name of ["spawn", "spawnSync", "execFile", "execFileSync", "fork"]) {
    const call = childProcess[name];
    childProcess[name] = (...args) => call(...nativeCall(args));
    const custom = call[promisify.custom];
    if (custom) Object.defineProperty(childProcess[name], promisify.custom, { value: (...args) => custom(...nativeCall(args)) });
  }

  const { Worker } = workerThreads;
  workerThreads.Worker = class extends Worker {
    constructor(file, options) {
      super(options?.eval ? file : native(file), options);
    }
  };
  const toUrl = url.pathToFileURL;
  url.pathToFileURL = (path, options) => toUrl(native(path), options);

  try {
    const sqlite = require("node:sqlite");
    const { DatabaseSync } = sqlite;
    sqlite.DatabaseSync = class extends DatabaseSync {
      constructor(path, ...rest) {
        super(native(path), ...rest);
      }
    };
  } catch {
    // Without it only the import from other libraries is missing, and the server says so.
  }

  syncBuiltinESMExports();

  // sharp hands the path to its own native library, past "fs".
  const moduleClass = require("node:module");
  const load = moduleClass._load;
  const wrapped = new WeakMap();
  moduleClass._load = function (request, ...rest) {
    const loaded = load.call(this, request, ...rest);
    if (request !== "sharp") return loaded;
    if (!wrapped.has(loaded)) wrapped.set(loaded, new Proxy(loaded, { apply: (target, self, args) => Reflect.apply(target, self, translate(args, 1)) }));
    return wrapped.get(loaded);
  };

  return handles;
}
