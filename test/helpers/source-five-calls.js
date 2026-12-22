// FROZEN copy of scripts/lib/source.js before #914 (five git calls): the old fingerprint the new one must equal. Never edit.
// A check's source version (the commit, the branch, a fingerprint of the files, dirty or not) and whether two checks
// ran on the same source. Tracked and untracked files count; ignored files do not. Env files use tracked blob ids,
// never their secret bytes. Contents are hashed, never recorded. Tests: test/merge/lane-reuse-guards.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");

const VERSION_FILES = ["package.json", ".claude-plugin/plugin.json"];
// .env and .env.<anything> hold secrets: never read, tracked or not.
const isEnvFile = (file) => /(^|\/)\.env(\.[^/]*)?$/.test(file);
const digest = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
function versionBytes(bytes) {
  try {
    const json = JSON.parse(bytes.toString("utf8"));
    if (typeof json?.version === "string") return JSON.stringify({ ...json, version: "" });
    return bytes;
  } catch { /* Invalid version files count byte for byte. */ return bytes; }
}

const git = (root, ...args) => execFileSync("git", args, { windowsHide: true, cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const statusOf = (root) => git(root, "status", "--porcelain", "--untracked-files=all", "-z").split("\0").filter((entry) => entry.length > 3);

/** What git says about the source: five git calls. File bytes are not part of it; sourceVersion reads them each call. */
function gitRead(root) {
  const commit = git(root, "rev-parse", "HEAD").trim();
  const branch = git(root, "branch", "--show-current").trim();
  const tracked = new Map(git(root, "ls-files", "-s", "-z").split("\0").filter(Boolean).map((row) => {
    const [mode, id] = row.split(" ");
    return [row.slice(row.indexOf("\t") + 1), { mode, id }];
  }));
  const others = git(root, "ls-files", "--others", "--exclude-standard", "-z").split("\0");
  return { commit, branch, tracked, others, status: statusOf(root) };
}

// #744: a check holds one git read, so its many sourceVersion calls spawn no git
let held = null;
/** holdSource(root) reads git now and keeps it for that root until holdSource(root, false) */
function holdSource(root, on = true) { held = on ? { root, read: gitRead(root) } : null; }

/** relevant(file): repository paths to count; untracked env files are omitted, tracked env files use blob ids.
 * again (after a lane ran): a held read gets a new git status, so a file added since it was taken counts; a moved
 * HEAD takes a whole new read, since a committed file shows in no status. */
function sourceVersion(root, { relevant: wanted = () => true, blankVersion = false, again = false } = {}) {
  const kept = held?.root === root ? held : null;
  if (kept && again) {
    if (git(root, "rev-parse", "HEAD").trim() !== kept.read.commit) kept.read = gitRead(root);
    else kept.read.status = statusOf(root);
  }
  const { commit, branch, tracked, others, status } = kept ? kept.read : gitRead(root);
  const relevant = (file) => wanted(file) && (!isEnvFile(file) || tracked.has(file));
  const added = status.filter((entry) => /^(\?\?|A.|.A) /.test(entry)).map((entry) => entry.slice(3));
  const files = [...new Set([...tracked.keys(), ...others, ...added])].filter((file) => file && relevant(file)).sort();
  const hash = crypto.createHash("sha256");
  for (const file of files) {
    const absolute = path.join(root, file);
    let content;
    if (tracked.get(file)?.mode === "160000") content = `gitlink:${tracked.get(file).id}`;
    else if (isEnvFile(file)) content = `blob:${tracked.get(file).id}`;
    else {
      let stat;
      try { stat = fs.lstatSync(absolute); } catch (error) { if (error.code !== "ENOENT") throw error; }
      if (!stat) content = "<deleted>";
      else if (stat.isSymbolicLink()) content = `link:${digest(fs.readlinkSync(absolute))}`;
      else if (stat.isDirectory()) content = "directory"; // Git lists an untracked nested repository as one folder.
      else {
        const bytes = fs.readFileSync(absolute);
        content = `file:${digest(blankVersion && VERSION_FILES.includes(file) ? versionBytes(bytes) : bytes)}`;
      }
    }
    hash.update(`${file}\0${content}\0`);
  }
  const dirty = status.some((entry) => relevant(entry.slice(3)));
  return { commit, branch, dirty, fingerprint: hash.digest("hex"), node: process.version };
}

const sameSource = (left, right) => left.commit === right.commit && left.fingerprint === right.fingerprint;

module.exports = { sourceVersion, holdSource, sameSource, VERSION_FILES };
