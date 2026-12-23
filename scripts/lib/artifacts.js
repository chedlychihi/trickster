// State files (spec "Created / changed" and "State safety"): JSON written atomically (temp file + rename), read back
// with a file that fails to parse moved aside as `<name>.corrupt-<time>` and named (never overwritten), and a lock
// whose holder's pid is dead removed. Tests: test/lib/state.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { pidAlive } = require("./parent-watch");
const { takeOverStale, reusedPid, lockOlder } = require("./stale-lock");

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Writes the whole file or nothing: a crash before the rename leaves the old file as it was */
function writeJson(file, value, options) {
  // #383 E1/E2: never write through a linked .claude folder or a file that is a link (the write would land elsewhere)
  const parts = path.resolve(file).split(path.sep);
  const claude = parts.lastIndexOf(".claude");
  const folder = claude > 0 ? parts.slice(0, claude + 1).join(path.sep) : null;
  for (const [target, kind] of [[folder, "folder"], [file, "file"]]) {
    let link = false;
    try { link = target !== null && fs.lstatSync(target).isSymbolicLink(); } catch { /* not there yet */ }
    if (link) {
      throw new Error(`${target} is a link (a write would land in the ${kind} it points to): replace it with a real ${kind}${
        kind === "folder" ? " holding its files" : " with its contents"}, then run again`);
    }
  }
  writeText(file, `${JSON.stringify(value, null, 2)}\n`, options);
}

/** writeJson for any text (a JSON-lines log) */
function writeText(file, text, { io = fs, pause = sleep, flush = false } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, text, flush ? { flush } : undefined); // on disk before the rename (the story list)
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
  let text; // what was read: takeOverStale checks the file it renames still holds it
  try {
    text = fs.readFileSync(lock, "utf8");
    const { pid } = JSON.parse(text);
    return { pid, stale: !isAlive(pid), text };
  } catch (error) {
    if (error.code === "ENOENT") return { pid: null, stale: false }; // released meanwhile: try again
    let age = 0;
    try { age = Date.now() - fs.statSync(lock).mtimeMs; } catch { /* released meanwhile: try again */ }
    return { pid: "unknown", stale: age > 2000, text };
  }
}

/**
 * Runs fn while holding <file>.lock: a lock whose pid is dead is removed, a live one waited on up to timeoutMs, then
 * an error naming its pid and the file to delete. A wait of 10 s or more that ends on a lock older than 60 s looks up
 * once whether the number is another process's by now (reusedPid), then waits timeoutMs once more (#851).
 */
function withLock(file, fn, { timeoutMs = 10000, everyMs = 50, pause = sleep, isAlive = pidAlive, io = fs } = {}) {
  const lock = `${file}.lock`;
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  let deadline = Date.now() + timeoutMs;
  let lookedUp = false;
  let mine;
  for (let attempt = 0; ; attempt += 1) {
    try {
      mine = JSON.stringify({ pid: process.pid, at: new Date().toISOString() });
      io.writeFileSync(lock, mine, { flag: "wx" });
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
    if (holder.stale) { takeOverStale(lock, holder.text, io); continue; }
    if (Date.now() < deadline) { pause(everyMs); continue; }
    const reused = !lookedUp && timeoutMs >= 10000 && lockOlder(holder.text, 60000) ? reusedPid(holder, lock) : false;
    if (reused === false) throw new Error(`${file} is locked by pid ${holder.pid} (if that is not a trickster process, delete ${lock})`);
    lookedUp = true;
    if (reused) takeOverStale(lock, holder.text, io);
    deadline = Date.now() + timeoutMs; // won or lost: without it the second of two waiters fails at once
  }
  try { return fn(); } finally {
    let now;
    try { now = fs.readFileSync(lock, "utf8"); } catch { now = mine; } // gone or unreadable: removed as ours, else a live pid keeps it
    if (now === mine) fs.rmSync(lock, { force: true }); // another's lock stays
  }
}

/** A file or folder copied, folder by folder. Never fs.cpSync: on Node 22 under Windows it silently left files out when
 * the target path had an 8.3 short name and accents (trickster issue #11). A link (a symlink, a junction) is refused:
 * copying what it points at would bring outside files in, and a loop would never end. `skipGone`: what vanishes from
 * `from` while it copies (ENOENT) is left out, never an error */
function copyTree(from, to, { skipGone = false } = {}) {
  const read = (fn) => { try { return fn(from); } catch (error) { if (skipGone && error.code === "ENOENT") return null; throw error; } };
  const stat = read(fs.lstatSync);
  if (!stat) return;
  if (stat.isSymbolicLink()) throw new Error(`refused to copy a link: ${from}`);
  if (!stat.isDirectory()) {
    try { fs.copyFileSync(from, to); } catch (error) {
      if (!skipGone || error.code !== "ENOENT" || fs.existsSync(from)) throw error; // still there: the target is what is missing
    }
    return;
  }
  const names = read(fs.readdirSync);
  if (!names) return;
  fs.mkdirSync(to, { recursive: true });
  for (const name of names) copyTree(path.join(from, name), path.join(to, name), { skipGone });
}

const pauseAsync = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const lockFolder = () => process.env.TRICKSTER_LOCKS_DIR || path.join(require("node:os").homedir(), ".trickster", "locks");
let lastStarted = 0;
const holderStarts = new Map(); // pid:startedAt -> { start, at }, kept 5 s: a 100 ms poll must not spawn powershell each time, a reused pid is seen within 5 s

// Re-check ownership on every Windows sharing-error retry; cleanup also tolerates manual removal.
async function removeLock(file, expected) {
  for (let n = 0; n < 8; n += 1) {
    try {
      if (fs.readFileSync(file, "utf8") !== expected) return false;
      fs.unlinkSync(file);
      return true;
    } catch (error) {
      if (error.code === "ENOENT") return true;
      if (!["EPERM", "EACCES", "EBUSY"].includes(error.code)) return false;
      await pauseAsync(10 * (n + 1));
    }
  }
  return false;
}

/** One atomic attempt, shared by lane locks and heavy slots. A live PID with a different start is stale.
 * `onLive(holder)` runs before the holder's start query is awaited: under load that query takes seconds (#280).
 * `pidOnly`: never that query, the holder's start is not judged; `maxAge` (ms): an older lock is stale whatever its pid. */
async function tryMachineLock(file, fields, onLive, { pidOnly = false, maxAge = Infinity } = {}) {
  const { processStart, ownStart, sameStart } = require("./process-start");
  const identity = await ownStart();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  lastStarted = Math.max(Date.now(), lastStarted + 1);
  const value = { pid: process.pid, ...fields, startedAt: new Date(lastStarted).toISOString(), start: identity }; // not `processStart`: older versions compare that exactly
  const text = JSON.stringify(value);
  try {
    fs.writeFileSync(file, text, { flag: "wx" });
    return { release: () => removeLock(file, text) };
  } catch (error) {
    if (!["EEXIST", "EPERM", "EACCES", "EBUSY"].includes(error.code)) throw error;
  }
  const state = lockHolder(file, (pid) => Number.isInteger(pid) && pid > 0 && pidAlive(pid));
  let holder, before;
  try { before = fs.readFileSync(file, "utf8"); holder = JSON.parse(before); } catch { /* writer still writing, or released */ }
  let stale = holder ? !Number.isInteger(holder.pid) || holder.pid <= 0 || !pidAlive(holder.pid) : state.stale;
  const stored = holder && (holder.start ?? holder.processStart); // `processStart`: a lock of an older version
  if (holder && Date.now() - Date.parse(holder.startedAt) > maxAge) stale = true;
  if (holder && !stale && stored && !pidOnly) {
    const id = `${holder.pid}:${holder.startedAt}`;
    let start = identity;
    if (holder.pid !== process.pid) {
      const known = holderStarts.get(id);
      if (known && Date.now() - known.at < 5000) start = known.start;
      else {
        onLive?.(holder);
        start = await processStart(holder.pid).catch(() => null);
        if (start) holderStarts.set(id, { start, at: Date.now() }); else holderStarts.delete(id); // a failed query is never kept
      }
    }
    stale = start !== null && !sameStart(start, stored);
    if (!pidAlive(holder.pid)) stale = true; // the holder may have exited during the query
  }
  if (stale && before !== undefined) {
    if (await removeLock(file, before)) return { again: true };
  }
  return { holder };
}

/** Removes the other lane locks in `folder` whose holder pid is dead, and unreadable ones older than 1 hour (a dead
 * writer): tests and old projects leave locks whose lane is never acquired again. A file that cannot go is skipped. */
async function reapLaneLocks(folder, own) {
  let names;
  try { names = fs.readdirSync(folder).filter((name) => /^lane-.+\.json$/.test(name) && name !== own); } catch { return; }
  for (const name of names) {
    const file = path.join(folder, name);
    try {
      const text = fs.readFileSync(file, "utf8");
      let pid = null;
      try { ({ pid } = JSON.parse(text)); } catch { /* unreadable: judged by its age */ }
      const dead = pid === null ? Date.now() - fs.statSync(file).mtimeMs > 3600000 : !Number.isInteger(pid) || pid <= 0 || !pidAlive(pid);
      if (dead) await removeLock(file, text);
    } catch { /* gone meanwhile, held, or not a file: skipped */ }
  }
}

/** A per-user, per-main-checkout, per-lane lock; polling and sharing-error retries are asynchronous. */
async function acquireLane(name, { onWait = console.log, root = process.cwd(), waitSeconds = 1800, signal, lane } = {}) {
  const { createHash } = require("node:crypto");
  const main = require("./main-checkout").mainCheckout(root) || root;
  const key = createHash("sha256").update(fs.realpathSync.native(main)).digest("hex").slice(0, 12);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) throw new Error(`Invalid lane name: ${name}`);
  const file = path.join(lockFolder(), `lane-${key}-${name.toLowerCase()}.json`); // one lock for names differing in case (Windows is case-insensitive)
  const worktree = fs.realpathSync.native(root);
  const deadline = Date.now() + waitSeconds * 1000;
  let nextNotice = 0;
  const waitLine = (held) => `waiting for ${name} (lane ${held?.lane || "unknown"}, held by ${held?.worktree || "unknown"}, pid ${held?.pid || "unknown"}, since ${held?.startedAt || "unknown"})`;
  const notice = (held) => { if (Date.now() >= nextNotice) { onWait(waitLine(held)); nextNotice = Date.now() + 60000; } };
  await reapLaneLocks(path.dirname(file), path.basename(file));
  for (;;) {
    signal?.throwIfAborted();
    const result = await tryMachineLock(file, { worktree, lane }, notice);
    if (signal?.aborted) { await result.release?.(); signal.throwIfAborted(); }
    if (result.release) return result;
    if (result.again) continue;
    const held = result.holder;
    if (held) notice(held);
    if (Date.now() >= deadline) throw new Error(`Lane lock wait timed out: ${waitLine(held)}`);
    await pauseAsync(Math.min(100, Math.max(1, deadline - Date.now())));
  }
}

module.exports = { writeJson, writeText, readJson, setAside, withLock, lockHolder, takeOverStale, copyTree,
  acquireLane, tryMachineLock, removeLock, lockFolder, pauseAsync, sleep };
