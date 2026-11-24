// State files (spec "Created / changed" and "State safety"): JSON written atomically (temp file + rename), read back
// with a file that fails to parse moved aside as `<name>.corrupt-<time>` and named (never overwritten), and a lock
// whose holder's pid is dead removed. Tests: test/journeys/state.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { pidAlive } = require("./parent-watch");

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Writes the whole file or nothing: a crash before the rename leaves the old file as it was */
function writeJson(file, value, options) {
  writeText(file, `${JSON.stringify(value, null, 2)}\n`, options);
}

/** writeJson for any text (a JSON-lines log) */
function writeText(file, text, { io = fs, pause = sleep } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, text);
  try {
    // A Windows scanner or reader can briefly deny replacing a file: retry only those sharing errors
    for (let attempt = 0; ; attempt += 1) {
      try { io.renameSync(temporary, file); break; } catch (error) {
        if (!["EPERM", "EACCES", "EBUSY"].includes(error.code) || attempt >= 6) throw error;
        pause(10 * (attempt + 1));
      }
    }
  } catch (error) {
    fs.rmSync(temporary, { force: true });
    throw error;
  }
}

/** Moves a file aside as <file>.corrupt-<time>[-n], never over another one; returns the new path */
function setAside(file, at = new Date()) {
  const stamp = at.toISOString().replace(/[:.]/g, "-"); // Windows file names take no colon
  let target = `${file}.corrupt-${stamp}`;
  for (let n = 1; fs.existsSync(target); n += 1) target = `${file}.corrupt-${stamp}-${n}`;
  fs.renameSync(file, target);
  return target;
}

/** The parsed file; `fallback` when it is missing; a file that fails to parse is set aside, named through `warn` */
function readJson(file, fallback = null, { warn = (line) => process.stderr.write(`${line}\n`), now = () => new Date() } = {}) {
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
  try { return JSON.parse(text.replace(/^\uFEFF/, "")); } catch (error) {
    const aside = setAside(file, now());
    warn(`trickster: ${file} did not parse (${error.message}); moved aside as ${aside}`);
    return fallback;
  }
}

/** The lock's holder: { pid, stale } (an unreadable lock older than 2 s is stale: its writer died mid-write) */
function lockHolder(lock, isAlive) {
  try {
    const { pid } = JSON.parse(fs.readFileSync(lock, "utf8"));
    return { pid, stale: !isAlive(pid) };
  } catch (error) {
    if (error.code === "ENOENT") return { pid: null, stale: false }; // released meanwhile: try again
    let age = 0;
    try { age = Date.now() - fs.statSync(lock).mtimeMs; } catch { /* released meanwhile: try again */ }
    return { pid: "unknown", stale: age > 2000 };
  }
}

/**
 * Runs fn while holding <file>.lock: a lock whose pid is dead is removed, a live one waited on up to timeoutMs, then
 * an error naming its pid. shortcut: a pid the system gave to a new process keeps a dead holder's lock alive until
 * the timeout; compare the lock's time with the process's start when that shows up.
 */
function withLock(file, fn, { timeoutMs = 10000, everyMs = 50, pause = sleep, isAlive = pidAlive, io = fs } = {}) {
  const lock = `${file}.lock`;
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  const deadline = Date.now() + timeoutMs;
  for (let attempt = 0; ; attempt += 1) {
    try {
      io.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }), { flag: "wx" });
      break;
    } catch (error) {
      // Windows: a lock another process is still deleting refuses its creation (EPERM / EACCES; EBUSY from a scanner)
      // until the delete ends. That is a lock being released, not a failure: wait a little and take it then.
      if (["EPERM", "EACCES", "EBUSY"].includes(error.code)) {
        if (Date.now() >= deadline) throw new Error(`${file} is locked: ${lock} could not be created (${error.code})`);
        pause(Math.min(everyMs, 5 * (attempt + 1)));
        continue;
      }
      if (error.code !== "EEXIST") throw error;
    }
    const holder = lockHolder(lock, isAlive);
    if (holder.stale) { fs.rmSync(lock, { force: true }); continue; }
    if (Date.now() >= deadline) throw new Error(`${file} is locked by pid ${holder.pid} (${lock})`);
    pause(everyMs);
  }
  try { return fn(); } finally { fs.rmSync(lock, { force: true }); }
}

/** A file or folder copied, folder by folder. Never fs.cpSync: on Node 22 under Windows it silently left files out when
 * the target path had an 8.3 short name and accents (trickster issue #11). A link (a symlink, a junction) is refused:
 * copying what it points at would bring outside files in, and a loop would never end */
function copyTree(from, to) {
  const stat = fs.lstatSync(from);
  if (stat.isSymbolicLink()) throw new Error(`refused to copy a link: ${from}`);
  if (!stat.isDirectory()) return fs.copyFileSync(from, to);
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) copyTree(path.join(from, name), path.join(to, name));
}

module.exports = { writeJson, writeText, readJson, setAside, withLock, lockHolder, copyTree };
