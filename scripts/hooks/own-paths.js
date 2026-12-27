// #1184: how a typed word becomes a path, and how a pattern meets a name (own-folders.js judges with them)
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

/** The path with `..` and 8.3 names resolved (the deepest existing folder through realpath, the rest appended) */
function resolved(file, cwd) {
  let head = path.resolve(cwd, file);
  const tail = [];
  while (!fs.existsSync(head) && path.dirname(head) !== head) { tail.unshift(path.basename(head)); head = path.dirname(head); }
  return path.join(fs.realpathSync.native(head), ...tail);
}

/** A typed path as the system reads it: separators, `~`, Git Bash's /c/, the trailing dots and spaces Windows drops */
function typed(word) {
  let text = String(word).replace(/\\(?= )/g, "").replace(/\\/g, "/").replace(/^~(?=\/|$)/, () => os.homedir());
  if (process.platform === "win32") text = text.replace(/^\/([a-z])(?:\/|$)/i, "$1:/");
  return text.split("/").map((part) => (part === "." || part === ".." ? part : part.replace(/[. ]+$/, ""))).join("/");
}

const segments = (file) => file.toLowerCase().split(/[\\/]+/).filter(Boolean);

/** Does one glob segment (or plain name) match this name? Bash's `*` never takes a leading dot, PowerShell's does */
function fits(pattern, name, dots) {
  if (!/[*?[]/.test(pattern)) return pattern === name;
  if (!dots && name.startsWith(".") && !pattern.startsWith(".")) return false;
  const source = pattern.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  try { return new RegExp(`^${source}$`).test(name); } catch { return true; } // an odd [ ]: refuse
}

module.exports = { resolved, typed, segments, fits };
