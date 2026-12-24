// A check's source version (the commit, the branch, a fingerprint of the files, dirty or not) and whether two checks
// ran on the same source. Tracked and untracked files count; ignored files do not. Env files use tracked blob ids,
// never their secret bytes. Contents are hashed, never recorded. Tests: test/merge/lane-reuse-guards.test.js, line-endings.test.js.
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
/** Porcelain v2 supplies HEAD and paths without quoting. Keep the v1 status rows used by the fingerprint's filters. */
function statusRead(root) {
  const rows = git(root, "status", "--porcelain=v2", "--branch", "-z", "--untracked-files=all").split("\0");
  let commit, branch;
  const status = [], others = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.startsWith("# branch.oid ")) commit = row.slice(13);
    else if (row.startsWith("# branch.head ")) branch = row.slice(14) === "(detached)" ? "" : row.slice(14);
    else if (row.startsWith("? ")) { others.push(row.slice(2)); status.push(`?? ${row.slice(2)}`); }
    else if (/^[12u] /.test(row)) {
      const fields = row[0] === "1" ? 8 : row[0] === "2" ? 9 : 10;
      let end = 0;
      for (let n = 0; n < fields; n++) end = row.indexOf(" ", end) + 1;
      status.push(`${row.slice(2, 4).replace(/\./g, " ")} ${row.slice(end)}`);
      if (row[0] === "2") status.push(rows[++i]); // v1 -z also emits the original rename/copy path
    }
  }
  if (!commit || commit === "(initial)") throw new Error("Cannot fingerprint an unborn HEAD");
  return { commit, branch, others, status: status.filter((entry) => entry.length > 3) };
}

/** What git says about the source: two git calls. File bytes are not part of it; sourceVersion reads them each call. */
function gitRead(root, read = statusRead(root)) {
  const tracked = new Map(git(root, "ls-files", "-s", "-z").split("\0").filter(Boolean).map((row) => {
    const [mode, id] = row.split(" ");
    return [row.slice(row.indexOf("\t") + 1), { mode, id }];
  }));
  return { ...read, tracked };
}

// #744: a check holds one git read, so its many sourceVersion calls spawn no git
let held = null;
/** holdSource(root) reads git now and keeps it for that root until holdSource(root, false) */
function holdSource(root, on = true) { held = on ? { root, read: gitRead(root) } : null; }

const changedIn = (status) => new Set(status.map((entry) => entry.slice(3)));
/** A checkout may write a committed LF as CRLF: same source, so its LF bytes count (#1313). Only when git calls the
 * file unchanged and those bytes are exactly the tracked blob; anything else keeps the bytes on disk. */
function asCommitted(bytes, entry, changed) {
  if (!entry || changed || !bytes.includes("\r\n")) return bytes;
  const plain = Buffer.from(bytes.toString("latin1").replace(/\r\n/g, "\n"), "latin1");
  const blob = crypto.createHash(entry.id.length === 64 ? "sha256" : "sha1").update(`blob ${plain.length}\0`).update(plain).digest("hex");
  return blob === entry.id ? plain : bytes;
}
/** read(file): a file's bytes as sourceVersion counts them; one git read for many files */
function sourceReader(root) {
  const { tracked, status } = held?.root === root ? held.read : gitRead(root), changed = changedIn(status);
  return (file) => asCommitted(fs.readFileSync(path.join(root, file)), tracked.get(file), changed.has(file));
}

/** relevant(file): repository paths to count; untracked env files are omitted, tracked env files use blob ids.
 * again (after a lane ran): a held read gets a new git status, so a file added since it was taken counts; a moved
 * HEAD takes a whole new read, since a committed file shows in no status. */
function sourceVersion(root, { relevant: wanted = () => true, blankVersion = false, again = false } = {}) {
  const kept = held?.root === root ? held : null;
  if (kept && again) {
    const read = statusRead(root);
    if (read.commit !== kept.read.commit) kept.read = gitRead(root, read);
    else kept.read.status = read.status;
  }
  const { commit, branch, tracked, others, status } = kept ? kept.read : gitRead(root);
  const relevant = (file) => wanted(file) && (!isEnvFile(file) || tracked.has(file));
  const changed = changedIn(status);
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
        const bytes = asCommitted(fs.readFileSync(absolute), tracked.get(file), changed.has(file));
        content = `file:${digest(blankVersion && VERSION_FILES.includes(file) ? versionBytes(bytes) : bytes)}`;
      }
    }
    hash.update(`${file}\0${content}\0`);
  }
  const dirty = status.some((entry) => relevant(entry.slice(3)));
  return { commit, branch, dirty, fingerprint: hash.digest("hex"), node: process.version };
}

const sameSource = (left, right) => left.commit === right.commit && left.fingerprint === right.fingerprint;

module.exports = { sourceVersion, sourceReader, holdSource, sameSource, VERSION_FILES };
