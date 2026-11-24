// Collection compares actual file bytes, including untracked binary files and deletions; never follows a link.
// The job clone's .git/config is the agent's to write: every git call here turns off what it could make git run
// (hooks, fsmonitor, an external diff or textconv).
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const { scrubEnvironment } = require("../lanes/environment");

let noHooks;
/** An empty folder for core.hooksPath, made once per process and removed at its exit */
function emptyHooks() {
  if (!noHooks) {
    noHooks = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-no-hooks-"));
    process.on("exit", () => fs.rmSync(noHooks, { recursive: true, force: true }));
  }
  return noHooks;
}
const safe = () => ["-c", "core.autocrlf=false", "-c", "core.fsmonitor=false", "-c", `core.hooksPath=${emptyHooks()}`, "-c", "diff.external="];

function git(root, args, options = {}) {
  return execFileSync("git", [...safe(), ...args], { cwd: root, encoding: "utf8", windowsHide: true,
    env: scrubEnvironment(), stdio: ["pipe", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024, ...options });
}

function snapshot(root) {
  const names = git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]).split("\0").filter(Boolean);
  const files = new Map();
  for (const name of new Set(names)) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) continue;
    // All ancestors as well as the leaf: a changed parent must never redirect a read outside the clone.
    let part = root;
    for (const segment of name.split("/")) {
      part = path.join(part, segment);
      if (fs.lstatSync(part).isSymbolicLink()) throw new Error(`Job tree contains a link: ${name}`);
    }
    if (!fs.lstatSync(file).isFile()) throw new Error(`Job tree contains a non-file (submodules are unsupported): ${name}`);
    files.set(name, fs.readFileSync(file));
  }
  return files;
}

function sameTree(left, right) {
  const names = new Set([...left.keys(), ...right.keys()]);
  const different = [...names].filter((name) => !left.get(name)?.equals(right.get(name) || Buffer.alloc(0)) || !right.has(name));
  if (different.length) throw new Error(`Patches do not match the job working tree byte for byte: ${different.join(", ")}`);
}

function clone(root, target, base, branch) {
  git(root, ["clone", "--no-hardlinks", "--no-checkout", "--", root, target]);
  git(target, ["checkout", "-B", branch, base]);
  for (const key of ["user.name", "user.email"]) {
    const value = git(root, ["config", "--get", key]).trim();
    if (value) git(target, ["config", key, value]);
  }
  git(target, ["config", "commit.gpgsign", "false"]);
}

function changes(job) {
  let diff = git(job.worktree, ["diff", "--no-ext-diff", "--no-textconv", "--binary", job.base, "--"]);
  for (const name of git(job.worktree, ["ls-files", "-z", "--others", "--exclude-standard"]).split("\0").filter(Boolean)) {
    const result = spawnSync("git", [...safe(), "diff", "--no-ext-diff", "--no-textconv", "--no-index", "--binary", "--", "/dev/null", name], {
      cwd: job.worktree, env: scrubEnvironment(), encoding: "utf8", windowsHide: true, maxBuffer: 64 * 1024 * 1024,
    });
    if (result.error || result.status > 1) throw result.error || new Error(result.stderr);
    diff += result.stdout;
  }
  return diff || "No changes.";
}

module.exports = { git, snapshot, sameTree, clone, changes };
