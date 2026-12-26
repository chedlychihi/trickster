// The branch view of `trickster doctor --audit` (#1357): which findings did this branch add since its merge base?
// The base tree is the tracked files with the changed ones put back from their old blobs, in a temp folder (no
// checkout); untracked files are not in it. Two git starts. Tests: test/unit/audit-branch.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const Baseline = require("./baseline");
const { branches, remoteBase } = require("../lib/branches");

/** The checked-out branch, read from HEAD (no git start); null when detached */
function headBranch(root) {
  let dir = path.join(root, ".git");
  if (fs.statSync(dir).isFile()) dir = path.resolve(root, fs.readFileSync(dir, "utf8").replace(/^gitdir:\s*/, "").trim());
  return /^ref: refs\/heads\/(.+)/.exec(fs.readFileSync(path.join(dir, "HEAD"), "utf8").trim())?.[1] ?? null;
}

const git = (root, args, input) => execFileSync("git", args, { cwd: root, input, windowsHide: true, maxBuffer: 512 * 1024 * 1024, stdio: ["pipe", "pipe", "ignore"] });

/** Writes the merge base's tree into `dir` and returns { files, renamed: old path -> new path }; throws when the base cannot be read */
function writeBase(root, base, tracked, dir) {
  const parts = git(root, ["diff", "--raw", "-z", "-M", "--abbrev=64", "--merge-base", remoteBase(base)]).toString("utf8").split("\0");
  const old = new Map(); // changed file -> its blob at the merge base, null when the base has no such file
  const renamed = new Map();
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const [, , blob, , status] = parts[i].split(" ");
    if (status.startsWith("R")) { // old path, new path: the base tree keeps the old one
      renamed.set(parts[i + 1], parts[i + 2]);
      old.set(parts[i + 1], blob);
      old.set(parts[i++ + 2], null);
    } else old.set(parts[i + 1], status === "A" ? null : blob);
  }
  const put = (file, write) => {
    const to = path.join(dir, file);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    write(to);
  };
  const files = tracked.filter((file) => !old.has(file));
  for (const file of files) {
    const from = path.join(root, file);
    if (fs.statSync(from, { throwIfNoEntry: false })?.isFile()) put(file, (to) => fs.copyFileSync(from, to));
  }
  const back = [...old].filter(([, blob]) => blob);
  if (!back.length) return { files, renamed };
  const out = git(root, ["cat-file", "--batch"], back.map(([, blob]) => `${blob}\n`).join(""));
  let at = 0;
  for (const [file] of back) {
    const end = out.indexOf(10, at);
    const [, type, size] = out.toString("utf8", at, end).split(" ");
    at = end + 1;
    if (type === "missing") continue; // a submodule: its commit is not in this repository
    const bytes = out.subarray(at, at + Number(size));
    put(file, (to) => fs.writeFileSync(to, bytes));
    files.push(file);
    at += Number(size) + 1;
  }
  return { files, renamed };
}

// A finding is the same one when only its numbers differ; how many there are is its `count`
const keyOf = (one) => `${one.file}\n${one.text.replace(/\d+/g, "#")}`;
const sums = (findings) => findings.reduce((map, one) => map.set(keyOf(one), (map.get(keyOf(one)) || 0) + (one.count || 1)), new Map());

/** { added, older } of `done` (audit() of root) against the merge base, or null where the full list is the answer:
 *  on a protected branch, or when the base cannot be read. `judge(dir, options)`: audit() of another tree */
function sinceBase(root, config, done, judge) {
  let dir;
  try {
    if (branches(config).protected.includes(headBranch(root))) return null;
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-audit-"));
    const { files, renamed } = writeBase(root, branches(config).base, done.tracked, dir);
    // a renamed file's old findings are told under its new name
    const moved = (one) => (renamed.has(one.file) ? { ...one, file: renamed.get(one.file), text: one.text.split(one.file).join(renamed.get(one.file)) } : one);
    // both trees are judged by this checkout's baselines
    const before = sums(judge(dir, { tracked: files, baselines: path.join(root, Baseline.DIR) }).findings.map(moved));
    const now = sums(done.findings);
    const added = done.findings.filter((one) => now.get(keyOf(one)) > (before.get(keyOf(one)) || 0));
    return { added, older: done.findings.length - added.length };
  } catch (error) {
    console.error(`audit: the base cannot be read, so every finding is listed (${error.message.split("\n")[0]})`);
    return null;
  } finally {
    try { if (dir) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch (error) { console.error(`audit: left ${dir} (${error.code})`); }
  }
}

module.exports = { sinceBase };
