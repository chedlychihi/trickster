// Machine-wide concurrency for expensive jobs, shared by every clone of every repository for this user.
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { tryMachineLock, lockFolder, pauseAsync } = require("./artifacts");
const { readState, UnreadableStateError } = require("./state-read");
const { pidAlive } = require("./parent-watch");
const starts = require("./process-start"); // through the module: a test stubs processStart
const { machine, settings, liveHolders } = require("./machine");

const cloneKey = (dir) => { try { return fs.realpathSync.native(dir); } catch { return path.resolve(dir); } };
let lastAt = 0;
const dead = new Set(), asked = new Map(); // row ids whose pid runs another start (never turns back); row id -> last query
const ASK_EVERY = 10000; // a live row's start is asked again at most this often (a PowerShell spawn on Windows)

/** This clone's ships waiting for a heavy slot (#375), in the order they take it: planner rank (none last), then request order.
 * A row whose pid now runs another process (Windows reuses pids) is a crashed ship's: its start differs, so it is skipped. */
async function waiting(clone, folder = lockFolder()) {
  let names = [];
  try { names = fs.readdirSync(folder).filter((name) => /^heavy-wait-.+\.json$/.test(name)); } catch (error) {
    if (error.code === "ENOENT") return [];
    throw new UnreadableStateError(folder, error);
  }
  const key = cloneKey(clone);
  const rows = names.flatMap((name) => {
    try { const row = readState(path.join(folder, name), null); return row?.clone === key && pidAlive(row.pid) ? [row] : []; } catch {
      return [{ id: name, branch: `unreadable ${name}`, rank: -Number.MAX_VALUE, at: 0 }]; // unknown ownership blocks the queue; never grants a slot
    }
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

/** A slot: { release }. A ship passes `clone` (its trust folder), `branch` and its planner `rank`: one clone's waiting ships go in rank order.
 * How many slots run at once follows the machine (#714): `root` finds the main checkout's ceiling, `heavySlots` is the fallback. */
async function acquireHeavy({ mode, job, story, clone, branch, rank, heavySlots, root, onWait = console.log }) {
  const given = settings(root, heavySlots); // read once per acquire (it runs git)
  const decide = () => machine(root, { settings: given, mode, onLive: (row) => notice(row) });
  const folder = lockFolder();
  let nextNotice = 0;
  // onLive prints before the holder's start query is awaited (seconds under load, #281), as acquireLane does
  const say = (line) => { if (Date.now() >= nextNotice) { onWait(line); nextNotice = Date.now() + 60000; } };
  // every live holder is named, not only the one just met; one holder reads "held by <job> #<story>, since <time>"
  const notice = (met) => {
    const live = [];
    for (let n = 1; n <= 8; n += 1) {
      try { const row = readState(path.join(folder, `heavy-${n}.json`), null); if (row && pidAlive(row.pid)) live.push(row); } catch {
        live.push({ job: `unreadable heavy-${n}.json`, story: "unknown" }); // the notice must not move aside an occupied slot
      }
    }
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
    let verdict = await decide(), checked = Date.now();
    console.log(verdict.line); // a decision line goes to the output itself: a caller's onWait may print only its own wait line once
    for (;;) {
      if (Date.now() - checked >= 10000) { // a waiting job reads the machine again; a line only when the verdict changes
        const next = await decide();
        checked = Date.now();
        if (next.free !== verdict.free) console.log(next.line);
        verdict = next;
      }
      const first = mine ? (await waiting(clone, folder))[0] : null;
      if (first && first.id !== me) say(`waiting for a heavy-job slot (behind ${first.branch} in this clone's ship order)`);
      else {
        const live = await liveHolders(folder, notice);
        let met = live[0];
        if (live.length < verdict.count) { // fewer live holders than the count: try slots 1..count
          for (let n = 1; n <= verdict.count; n += 1) {
            const result = await tryMachineLock(path.join(folder, `heavy-${n}.json`), { job, story }, notice);
            if (result.release) return { release: result.release };
            if (result.again) { n -= 1; continue; }
            met ??= result.holder;
          }
        }
        if (met) notice(met);
      }
      await pauseAsync(40);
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
    try { slot = JSON.parse(fs.readFileSync(path.join(folder, name), "utf8")); } catch { continue; } // unknown ownership never permits a child to bypass taking its own slot
    if (slot.pid !== pid) continue;
    const start = await starts.processStart(pid).catch(() => null);
    return !start || !slot.start || starts.sameStart(start, slot.start);
  }
  return false;
}

module.exports = { acquireHeavy, waiting, holdsSlot };
