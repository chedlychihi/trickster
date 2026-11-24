const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { loadConfig } = require("../lib/config");
const { stateDir, trustDir } = require("../lib/main-checkout");

function git(root, ...args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", shell: false, windowsHide: true,
    maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }).trimEnd();
}
const source = (root) => ({ sha: git(root, "rev-parse", "HEAD"), dirty: git(root, "status", "--porcelain", "--untracked-files=all") });
function context(cwd) {
  const root = git(cwd, "rev-parse", "--show-toplevel");
  const config = loadConfig(root);
  if (!config) throw new Error(`no trickster.config.json in ${root}`);
  return { root, config, state: stateDir(root, { config }), trust: trustDir(root), branch: git(root, "branch", "--show-current") };
}
function template(root, config) {
  try { return require("node:fs").readFileSync(path.join(root, config.prGate.prTemplate), "utf8"); } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

module.exports = { git, source, context, template };
