// A stale lock taken over by one waiter (#823, lows #849: docs/specs/stale-lock-lows.md). Tests: test/lib/stale-lock-*.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const HOUR = 3600000;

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
  try {
    const old = Date.now() - fs.statSync(aside).mtimeMs > 2000;
    fs.utimesSync(aside, new Date(), new Date()); // the sweep below measures time since this takeover, not the lock's age
    let readable = false;
    try { readable = Number.isInteger(JSON.parse(staleText).pid); } catch { readable = false; /* empty or half-written */ }
    won = fs.readFileSync(aside, "utf8") === staleText && (readable || old);
  } catch { won = false; /* unreadable (a scanner holds it): cannot tell whose it is, put it back */ }
  try {
    if (!won) try { fs.linkSync(aside, lock); } catch { won = false; /* the name is taken again: that lock stands */ }
  } finally { try { fs.rmSync(aside, { force: true }); } catch { won = !!won; /* the sweep removes it later */ } }
  if (won) for (const name of fs.readdirSync(dir).filter((one) => one.startsWith(stale))) { // a crashed winner's leftover, older than 1 hour
    try { if (Date.now() - fs.statSync(path.join(dir, name)).mtimeMs > HOUR) fs.rmSync(path.join(dir, name), { force: true }); } catch { continue; /* gone meanwhile */ }
  }
  return won;
}

module.exports = { takeOverStale };
