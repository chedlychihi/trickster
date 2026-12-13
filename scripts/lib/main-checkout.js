// The main checkout of a repository (git's common dir), from any worktree: where the clone's state folder (.trickster/:
// stories, facts, the pinned package) lives, shared by every worktree. Tests: test/phase1-hooks.test.js.
const path = require("path");
const fs = require("node:fs");
const { execFileSync } = require("child_process");
const { loadConfig } = require("./config");

const STATE_DIR = ".trickster"; // the default of the config's `state.dir`

const commonDirs = new Map();
function gitCommonDir(cwd = process.cwd()) {
  const folder = fs.realpathSync.native(cwd);
  if (!commonDirs.has(folder)) {
    const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: folder, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true, timeout: 5000 });
    commonDirs.set(folder, common); // only successful reads survive the question
  }
  return commonDirs.get(folder);
}

/** The main checkout's folder, null when root is not in a git checkout */
function mainCheckout(root, { exec = gitCommonDir } = {}) {
  try {
    return path.dirname(path.resolve(String(exec(root)).trim()));
  } catch {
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
  } catch {
    return null;
  }
}

module.exports = { mainCheckout, gitCommonDir, stateDir, trustDir, STATE_DIR };
