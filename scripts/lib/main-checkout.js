// The main checkout of a repository (git's common dir), from any worktree: where the clone's state folder (.trickster/:
// stories, facts, the pinned package) lives, shared by every worktree. Tests: test/phase1-hooks.test.js.
const path = require("path");
const { execFileSync } = require("child_process");

const STATE_DIR = ".trickster"; // placeholder until phase 2: the config's `state.dir`

const gitCommonDir = (cwd) => execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true });

/** The main checkout's folder, null when root is not in a git checkout */
function mainCheckout(root, { exec = gitCommonDir } = {}) {
  try {
    return path.dirname(path.resolve(String(exec(root)).trim()));
  } catch {
    // Not a git checkout (a copy of the scripts): no main checkout
    return null;
  }
}

/** The clone's state folder, null outside a git checkout */
function stateDir(root, options) {
  const main = mainCheckout(root, options);
  return main && path.join(main, STATE_DIR);
}

module.exports = { mainCheckout, stateDir, STATE_DIR };
