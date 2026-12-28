// The main checkout of a repository (git's common dir), from any worktree: where the clone's state folder (.trickster/:
// stories, facts, the pinned package) lives, shared by every worktree. Tests: test/unit/phase1-hooks.test.js.
const path = require("path");
const fs = require("node:fs");
const { execFileSync } = require("child_process");
const { loadConfig } = require("./config");

const STATE_DIR = ".trickster"; // the default of the config's `state.dir`

const commonDirs = new Map();
function gitCommonDir(cwd = process.cwd()) {
  const folder = fs.realpathSync.native(cwd);
  // #825: read from disk, git only for what disk cannot say (an odd .git, GIT_DIR set)
  const disk = require("../../hooks/stub-parts").diskPaths(folder);
  if (disk) return disk.common;
  if (!commonDirs.has(folder)) {
    const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: folder, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true, timeout: 10000, killSignal: "SIGKILL" }); // as hooks/pinned.js: 5 s was too short on a loaded Windows
    commonDirs.set(folder, common); // only successful reads survive the question
  }
  return commonDirs.get(folder);
}

// A git that hung says nothing about the folder (#991): the caller fails with that error, never "not a git checkout"
const rethrowTimeout = (error) => { if (error.code === "ETIMEDOUT") throw error; };

/** The main checkout's folder, null when root is not in a git checkout */
function mainCheckout(root, { exec = gitCommonDir } = {}) {
  try {
    return path.dirname(path.resolve(String(exec(root)).trim()));
  } catch (error) {
    rethrowTimeout(error);
    // Not a git checkout (a copy of the scripts): no main checkout
    return null;
  }
}

/** The clone's state folder (the config's state.dir, read at root, in the main checkout), null outside a git checkout */
function stateDir(root, options = {}) {
  const main = mainCheckout(root, options);
  if (!main) return null;
  const config = options.config === undefined ? loadConfig(root) : options.config; // an invalid config throws, naming the key
  return path.join(main, config?.state.dir ?? STATE_DIR);
}

/**
 * The clone's trust folder, `<git common dir>/trickster`: command approvals and the lane cache. Git never tracks a file
 * there and no config key moves it, so a branch can neither approve its own commands nor ship a precomputed green.
 * null outside a git checkout.
 */
function trustDir(root, { exec = gitCommonDir } = {}) {
  try {
    return path.join(path.resolve(String(exec(root)).trim()), "trickster");
  } catch (error) {
    rethrowTimeout(error);
    return null;
  }
}

// Settings discovery reads .git and commondir directly. Empty clones need no settings registry and start no Git process.
const cloneSettings = (() => {
  const folders = new Map(), states = new Map();
  const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  const clean = (text) => String(text).replace(/[\x00-\x1f\x7f-\x9f\s]+/g, " ").trim();
  function fileOf(root) {
    let folder;
    try { folder = fs.realpathSync.native(root); } catch { return null; } // no such folder: no clone layer
    if (folders.has(folder)) return folders.get(folder);
    let file = null;
    try {
      for (let dir = folder; ; dir = path.dirname(dir)) {
        const dot = path.join(dir, ".git"), stat = fs.statSync(dot, { throwIfNoEntry: false });
        if (stat) {
          const git = stat.isDirectory() ? dot : path.resolve(dir, /^gitdir:\s*(.+)$/mi.exec(fs.readFileSync(dot, "utf8"))[1].trim());
          const link = path.join(git, "commondir");
          const common = fs.realpathSync.native(fs.existsSync(link) ? path.resolve(git, fs.readFileSync(link, "utf8").trim()) : git);
          file = path.join(trustDir(root, { exec: () => common }), "settings.json");
          break;
        }
        if (path.dirname(dir) === dir) break;
      }
    } catch { file = null; } // an unreadable .git means no clone layer
    folders.set(folder, file);
    return file;
  }
  function readFile(file) {
    try {
      if (!fs.lstatSync(file).isFile()) throw new Error("must be a regular file, never a link");
      const raw = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
      if (!object(raw)) throw new Error("must hold an object");
      return { entries: raw, why: null };
    } catch (error) {
      return { entries: {}, why: error.code === "ENOENT" ? null : `settings.json: ${clean(error.message)}` };
    }
  }
  function readState(root) {
    const file = fileOf(root);
    if (!file) return { entries: {}, why: null };
    if (!states.has(file)) states.set(file, readFile(file));
    return states.get(file);
  }
  function update(root, change, { reset = false, after, timeoutMs } = {}) {
    const file = fileOf(root);
    if (!file) throw new Error("not in a git checkout");
    const { withLock, writeJson } = require("./artifacts");
    return withLock(path.join(path.dirname(file), "switches.json"), () => {
      const state = readFile(file);
      if (state.why && !reset) throw new Error(`${state.why}; use trickster set --reset to clear it`);
      const entries = reset ? {} : state.entries;
      change(entries);
      writeJson(file, entries);
      states.set(file, { entries, why: null });
      after?.(); // still inside the lock: two ready sets at once never mix values and profile (#1211)
      return entries;
    }, timeoutMs ? { timeoutMs } : undefined);
  }
  const forget = (root) => states.delete(fileOf(root)); // after a restore rewrote the file
  return { fileOf, forget, readState, update, object };
})();

module.exports = { mainCheckout, gitCommonDir, stateDir, trustDir, STATE_DIR, cloneSettings };
