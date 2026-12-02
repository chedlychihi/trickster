// Machine-wide concurrency for expensive jobs, shared by every clone of every repository for this user.
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { tryMachineLock, lockFolder, pauseAsync } = require("./artifacts");
const { pidAlive } = require("./parent-watch");
const starts = require("./process-start"); // through the module: a test stubs processStart

// shortcut: "Night" stays one slot (an old test pins it) although currentMode never returns it; drop it with that test
const slotsOf = (mode, heavySlots = 2) => Math.min(heavySlots, ["Light", "Night"].includes(mode) ? 1 : heavySlots);
const cloneKey = (dir) => { try { return fs.realpathSync.native(dir); } catch { return path.resolve(dir); } };
let lastAt = 0;
const dead = new Set(), asked = new Map(); // row ids whose pid runs another start (never turns back); row id -> last query
const ASK_EVERY = 10000; // a live row's start is asked again at most this often (a PowerShell spawn on Windows)

/** This clone's ships waiting for a heavy slot (#375), in the order they take it: planner rank (none last), then request order.
 * A row whose pid now runs another process (Windows reuses pids) is a crashed ship's: its start differs, so it is skipped. */
async function waiting(clone, folder = lockFolder()) {
  let names = [];
  try { names = fs.readdirSync(folder).filter((name) => /^heavy-wait-.+\.json$/.test(name)); } catch { return []; }
  const key = cloneKey(clone);
  const rows = names.flatMap((name) => {
    try { const row = JSON.parse(fs.readFileSync(path.join(folder, name), "utf8")); return row.clone === key && pidAlive(row.pid) ? [row] : []; } catch { return []; }
  });
  for (const row of rows) { // a matched row is asked again: its process may end and Windows give the pid to another
    if (!row.start || dead.has(row.id) || Date.now() - (asked.get(row.id) ?? -Infinity) < ASK_EVERY) continue;
    asked.set(row.id, Date.now());
    const start = row.pid === process.pid ? await starts.ownStart() : await starts.processStart(row.pid).catch(() => null);
    if (start && !starts.sameStart(start, row.start)) dead.add(row.id); // a failed query: the row counts as live
  }
  const live = rows.filter((row) => !dead.has(row.id));
  const rank = (row) => (Number.isFinite(row.rank) ? row.rank : Infinity);
  return live.sort((a, b) => rank(a) - rank(b) || a.at - b.at || String(a.id).localeCompare(String(b.id)));
}

/** A slot: { release }. A ship passes `clone` (its trust folder), `branch` and its planner `rank`: one clone's waiting ships go in rank order. */
async function acquireHeavy({ mode, job, story, clone, branch, rank, heavySlots, onWait = console.log }) {
  const slots = slotsOf(mode, heavySlots);
  const folder = lockFolder();
  let nextNotice = 0;
  // onLive prints before the holder's start query is awaited (seconds under load, #281), as acquireLane does
  const say = (line) => { if (Date.now() >= nextNotice) { onWait(line); nextNotice = Date.now() + 60000; } };
  // every live holder is named, not only the one just met; one holder reads "held by <job> #<story>, since <time>"
  const notice = (met) => {
    const live = [];
    for (let n = 1; n <= 8; n += 1) { try { const row = JSON.parse(fs.readFileSync(path.join(folder, `heavy-${n}.json`), "utf8")); if (pidAlive(row.pid)) live.push(row); } catch { /* no such slot */ } }
    if (!live.some((row) => row.pid === met.pid)) live.push(met);
    say(`waiting for a heavy-job slot (held by ${live.map((row) => `${row.job} #${row.story}`).join(" and ")}, since ${live.map((row) => row.startedAt).sort()[0]})`);
  };
  let mine = null, me = null;
  if (clone) {
    lastAt = Math.max(Date.now(), lastAt + 1);
    me = randomUUID();
    const row = { id: me, pid: process.pid, start: await starts.ownStart(), clone: cloneKey(clone), branch, story, rank: Number.isFinite(rank) ? rank : null, at: lastAt };
    fs.mkdirSync(folder, { recursive: true });
    mine = path.join(folder, `heavy-wait-${me}.json`);
    fs.writeFileSync(mine, JSON.stringify(row));
  }
  try {
    for (;;) {
      const first = mine ? (await waiting(clone, folder))[0] : null;
      if (first && first.id !== me) say(`waiting for a heavy-job slot (behind ${first.branch} in this clone's ship order)`);
      else {
        const holders = [];
        for (let n = 1; n <= slots; n += 1) {
          const result = await tryMachineLock(path.join(folder, `heavy-${n}.json`), { job, story }, notice);
          if (result.release) return { release: result.release };
          if (result.again) { n -= 1; continue; }
          if (result.holder) holders.push(result.holder);
        }
        if (holders.length) notice(holders[0]);
      }
      await pauseAsync(100);
    }
  } finally { if (mine) fs.rmSync(mine, { force: true }); }
}

/** #375: `pid` holds a heavy slot of this lock folder now (alive, its start the one saved in the slot; an unanswered start
 *  query counts as it): a `trickster check` it started (TRICKSTER_HEAVY_HELD) runs in that slot */
async function holdsSlot(pid, folder = lockFolder()) {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid || !pidAlive(pid)) return false;
  let names = [];
  try { names = fs.readdirSync(folder).filter((name) => /^heavy-\d+\.json$/.test(name)); } catch { return false; }
  for (const name of names) {
    let slot;
    try { slot = JSON.parse(fs.readFileSync(path.join(folder, name), "utf8")); } catch { continue; }
    if (slot.pid !== pid) continue;
    const start = await starts.processStart(pid).catch(() => null);
    return !start || !slot.start || starts.sameStart(start, slot.start);
  }
  return false;
}

module.exports = { acquireHeavy, waiting, holdsSlot };
