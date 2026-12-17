// One profile folder for agent hand-offs. Resolve existing ancestors too: a junction must not lead out of the repo.
const fs = require("node:fs");
const path = require("node:path");

const validFolder = (value) => typeof value === "string" && Boolean(value.trim())
  && !path.posix.isAbsolute(value) && !path.win32.isAbsolute(value)
  && !value.split(/[\\/]/).includes("..") && !/[<>:"|?*\x00-\x1f]/.test(value);
const inside = (root, file) => { const rel = path.relative(root, file); return !path.isAbsolute(rel) && rel.split(path.sep)[0] !== ".."; };

/** Resolve the nearest existing ancestor without creating a folder. */
function realFolder(folder) {
  try { return fs.realpathSync.native(folder); }
  catch (error) {
    if (error.code !== "ENOENT" || path.dirname(folder) === folder) throw error;
    if (fs.lstatSync(folder, { throwIfNoEntry: false })?.isSymbolicLink()) throw error; // a dangling link is not a missing folder
    return path.join(realFolder(path.dirname(folder)), path.basename(folder));
  }
}

// profileName reads the repository's settings (two process spawns, ~75 ms); the dashboard asks every few seconds
const names = new Map();
function profile(root, config) {
  const old = names.get(root), at = Date.now();
  if (old && at - old.at < 2000 && old.default === config.work.default) return old.name;
  const name = require("../lib/workflow-mode").profileName(root, config);
  names.set(root, { at, name, default: config.work.default });
  return name;
}

function handoffDir(root, config) {
  const name = config.work ? profile(root, config) : "normal";
  const key = `work.profiles.${name}.handoffDir`;
  const value = config.work?.profiles?.[name]?.handoffDir ?? ".trickster/handoffs";
  const fail = (why) => { throw new (require("../lib/config").ConfigError)(`${key}: ${why}`); };
  if (!validFolder(value)) fail("must be a relative path inside the repository");
  const folder = path.resolve(root, ...value.split(/[\\/]/));
  try {
    if (!inside(fs.realpathSync.native(root), realFolder(folder))) fail("leads outside the repository");
  } catch (error) {
    if (error.name === "ConfigError") throw error;
    fail(`cannot resolve folder (${error.code || "unreadable"})`);
  }
  return folder;
}

module.exports = { handoffDir, validFolder, inside };
