// A stale lock taken over by one waiter (#823, lows #849: docs/specs/stale-lock-lows.md). Tests: test/lib/stale-lock-*.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Start = require("./process-start");

const HOUR = 3600000;

/** The aside linked back to the lock name, a few tries: true when the file is home or the name is taken again (EEXIST) */
function linkBack(aside, lock) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try { fs.linkSync(aside, lock); return true; } catch (error) {
      if (error.code === "EEXIST") return true;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  }
  return false;
}

/**
 * A waiter that read `staleText` as a stale lock takes it over: true when this waiter won and may create the lock.
 * The lock is renamed to a unique name (one rename wins; ENOENT, or EPERM/EACCES/EBUSY on Windows, is a lost race);
 * a file that is not the stale text, or one that cannot be read, was a faster waiter's live lock: linked back, lost.
 * An empty or unparseable stale text also needs a lock older than 2 s (else it is a half-written new lock).
 * shortcut: between that rename and the link-back the live holder's lock name is empty for microseconds; a lease would close it.
 */
function takeOverStale(lock, staleText, io = fs) {
  const dir = path.dirname(lock);
  const stale = `${path.basename(lock)}.stale-`;
  const aside = path.join(dir, `${stale}${process.pid}-${crypto.randomBytes(4).toString("hex")}`);
  try { io.renameSync(lock, aside); } catch (error) {
    if (["ENOENT", "EPERM", "EACCES", "EBUSY"].includes(error.code)) return false;
    throw error;
  }
  let won = false;
  let lost = null;
  try {
    const old = Date.now() - fs.statSync(aside).mtimeMs > 2000;
    fs.utimesSync(aside, new Date(), new Date()); // the sweep below measures time since this takeover, not the lock's age
    let pid; // undefined for an empty or half-written text
    try { pid = JSON.parse(staleText).pid; } catch (error) { pid = error.name; }
    won = fs.readFileSync(aside, "utf8") === staleText && (Number.isInteger(pid) || old);
  } catch (error) { lost = error; /* unreadable (a scanner holds it): cannot tell whose it is, not ours */ }
  // The aside is removed only when it is ours to drop: won, linked back, or the name is taken again (EEXIST).
  // Any other link error: it may be the only copy of a live lock, so it stays for the 1-hour sweep (fail closed).
  let leftover = lost;
  if (won || linkBack(aside, lock)) try { fs.rmSync(aside, { force: true }); } catch (error) { leftover = error; /* the sweep removes it later */ }
  if (won) for (const name of fs.readdirSync(dir).filter((one) => one.startsWith(stale))) { // a crashed winner's leftover, older than 1 hour
    try { if (Date.now() - fs.statSync(path.join(dir, name)).mtimeMs > HOUR) fs.rmSync(path.join(dir, name), { force: true }); } catch (error) { leftover = error; /* gone meanwhile, or held: the next winner retries */ }
  }
  return won;
}

/** Is the lock's own time more than `ms` ago? No readable time: no */
function lockOlder(text, ms) {
  try { return Date.now() - Date.parse(JSON.parse(text).at) > ms; } catch { return false; }
}

/**
 * Did the number's holder start after the lock was written (Windows gave a dead writer's pid away)? true: take it over.
 * false: held (only Windows has a start independent of Linux's clock-sensitive btime; any unreadable identity stays held).
 * null: the lock was replaced or released during the slow lookup, so this answer is about a lock that is gone.
 */
function reusedPid(holder, lock) {
  if (process.platform !== "win32") return false;
  let reused;
  try {
    const at = Date.parse(JSON.parse(holder.text).at);
    if (!Number.isFinite(at)) return false;
    const start = Start.startedAtSync(holder.pid);
    reused = Number.isFinite(start) && start > at + 2000;
  } catch { return false; }
  try { return fs.readFileSync(lock, "utf8") === holder.text ? reused : null; } catch (error) { return error.code === "ENOENT" ? null : false; }
}

module.exports = { takeOverStale, reusedPid, lockOlder };
