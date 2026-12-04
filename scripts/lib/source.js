// A check's source version (the commit, the branch, a fingerprint of the files, dirty or not) and whether two checks
// ran on the same source. Tracked and untracked files count; ignored files do not. Env files use tracked blob ids,
// never their secret bytes. Contents are hashed, never recorded. Tests: test/lane-reuse-guards.test.js.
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

/** relevant(file): repository paths to count; untracked env files are omitted, tracked env files use blob ids. */
function sourceVersion(root, { relevant: wanted = () => true, blankVersion = false } = {}) {
  const git = (...args) => execFileSync("git", args, { windowsHide: true, cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const commit = git("rev-parse", "HEAD").trim();
  const branch = git("branch", "--show-current").trim();
  const tracked = new Map(git("ls-files", "-s", "-z").split("\0").filter(Boolean).map((row) => {
    const [mode, id] = row.split(" ");
    return [row.slice(row.indexOf("\t") + 1), { mode, id }];
  }));
  const relevant = (file) => wanted(file) && (!isEnvFile(file) || tracked.has(file));
  const files = [...new Set([...tracked.keys(), ...git("ls-files", "--others", "--exclude-standard", "-z").split("\0")])].filter((file) => file && relevant(file)).sort();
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
  const dirty = git("status", "--porcelain", "--untracked-files=all", "-z").split("\0").some((entry) => entry.length > 3 && relevant(entry.slice(3)));
  return { commit, branch, dirty, fingerprint: hash.digest("hex"), node: process.version };
}

const sameSource = (left, right) => left.commit === right.commit && left.fingerprint === right.fingerprint;

module.exports = { sourceVersion, sameSource, VERSION_FILES };
