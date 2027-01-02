// Sunucunun gördüğü "path" modülü: her yerde POSIX kuralları, C:\… biçimindeki girdiler /C/… olur.
// Adlar tek tek yazılı, çünkü ESM paketleri `import { join } from "path"` diyebilmeli.
"use strict";

const { posix } = require("node:path/posix");
const { win32 } = require("node:path/win32");
const { toVirtual } = globalThis[Symbol.for("sahife.paths")];

const inner = posix;
const virtual = (value) => (typeof value === "string" ? toVirtual(value) : value);
const absolute = (...parts) => inner.resolve(toVirtual(process.cwd()), ...parts.map(virtual));

exports.join = (...parts) => inner.join(...parts.map(virtual));
exports.resolve = absolute;
exports.normalize = (path) => inner.normalize(virtual(path));
exports.isAbsolute = (path) => inner.isAbsolute(virtual(path));
exports.relative = (from, to) => inner.relative(absolute(from), absolute(to));
exports.dirname = (path) => inner.dirname(virtual(path));
exports.basename = (path, suffix) => inner.basename(virtual(path), suffix);
exports.extname = (path) => inner.extname(virtual(path));
exports.parse = (path) => inner.parse(virtual(path));
exports.format = (parts) => inner.format(parts);
exports.matchesGlob = (path, pattern) => inner.matchesGlob(virtual(path), pattern);
exports.toNamespacedPath = (path) => path;
exports.sep = "/";
exports.delimiter = win32.delimiter;
exports.posix = exports;
exports.win32 = win32;
