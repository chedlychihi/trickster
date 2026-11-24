// Turns on this repository's git hooks (.githooks/) for whoever clones it: run by `npm install` (script prepare).
// Without .githooks, outside a git checkout (an npx copy has no .git) or on any error it changes nothing and never fails
// the install. A target project's core.hooksPath is set by `trickster doctor --git-hooks` after the OK on /trickster:setup instead.
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

/** true when core.hooksPath was set to .githooks */
function installHooks(root) {
  try {
    const hooks = path.join(root, ".githooks");
    if (!fs.existsSync(path.join(root, ".git")) || !fs.existsSync(hooks)) return false;
    execFileSync("git", ["config", "core.hooksPath", ".githooks"], { windowsHide: true, cwd: root, stdio: "ignore" });
    // On Linux / macOS hooks must be executable: git already keeps them 100755, so only a copy without the bits is
    // changed (changing a tracked file's mode would show it as modified)
    for (const hook of fs.readdirSync(hooks)) {
      const file = path.join(hooks, hook);
      if (process.platform !== "win32" && (fs.statSync(file).mode & 0o111) === 0) fs.chmodSync(file, 0o755);
    }
    return true;
  } catch (error) {
    process.stderr.write(`install-hooks: git hooks not enabled (${error.message})\n`); // never blocking
    return false;
  }
}

if (require.main === module && installHooks(path.join(__dirname, ".."))) console.log("Git hooks enabled (.githooks).");

module.exports = { installHooks };
