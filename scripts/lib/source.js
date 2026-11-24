// A check's source version (the commit, the branch, a fingerprint of the files, dirty or not) and whether two checks
// ran on the same source. Tracked and untracked files count; gitignored ones (the state folder) do not; contents are
// hashed, never recorded. Tests: test/phase2-config.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");

/** relevant(file): which repository paths (forward slashes) count; every file by default */
function sourceVersion(root, { relevant = () => true } = {}) {
  const git = (...args) => execFileSync("git", args, { windowsHide: true, cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const commit = git("rev-parse", "HEAD").trim();
  const branch = git("branch", "--show-current").trim();
  const files = [...new Set(`${git("ls-files", "-z")}\0${git("ls-files", "--others", "--exclude-standard", "-z")}`.split("\0").filter((file) => file && relevant(file)))].sort();
  const hash = crypto.createHash("sha256");
  for (const file of files) {
    const absolute = path.join(root, file);
    hash.update(`${file}\0`).update(fs.existsSync(absolute) ? fs.readFileSync(absolute) : "<deleted>").update("\0");
  }
  const dirty = git("status", "--porcelain", "--untracked-files=all", "-z").split("\0").some((entry) => entry.length > 3 && relevant(entry.slice(3)));
  return { commit, branch, dirty, fingerprint: hash.digest("hex"), node: process.version };
}

const sameSource = (left, right) => left.commit === right.commit && left.fingerprint === right.fingerprint;

module.exports = { sourceVersion, sameSource };
