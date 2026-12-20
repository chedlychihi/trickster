// Machine-wide concurrency for expensive jobs, shared by every clone of every repository for this user.
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { tryMachineLock, lockFolder, pauseAsync, writeJson } = require("./artifacts");
const { readState, UnreadableStateError } = require("./state-read");
const { pidAlive } = require("./parent-watch");
const starts = require("./process-start"); // through the module: a test stubs processStart
const { machine, settings, liveHolders } = require("./machine");
const { mainCheckout, trustDir } = require("./main-checkout");

const cloneKey = (dir) => { try { return fs.realpathSync.native(dir); } catch { return path.resolve(dir); } };
let lastAt = 0;
const dead = new Set(), asked = new Map(); // row ids whose pid runs another start (never turns back); row id -> last query
const ASK_EVERY = 10000; // a live row's start is asked again at most this often (a PowerShell spawn on Windows)
const BEAT = 5000, SILENT = 60000; // a waiter rewrites `seenAt` this often; a row silent this long holds nothing
const beating = (row) => Date.now() - (row.seenAt ?? row.at) < SILENT; // a pid alone lies: Windows reuses it (#1107)

// Request order across projects. Rank rearranges only the places already belonging to one clone.
function ordered(rows, savePositions, folder) {
  const at = (row) => row.orderAt ?? row.at, id = (row) => row.orderId ?? row.id;
  const queue = rows.sort((a, b) => at(a) - at(b) || String(id(a)).localeCompare(String(id(b))));
  const places = queue.map((row) => ({ orderAt: at(row), orderId: id(row) }));
  const groups = new Map();
  for (const row of queue) {
    const key = row.clone || row.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const rank = (row) => Number.isFinite(row.rank) ? row.rank : Infinity;
  for (const group of groups.values()) group.sort((a, b) => rank(a) - rank(b) || a.at - b.at || String(a.id).localeCompare(String(b.id)));
  return queue.map((row, index) => {
    const next = groups.get(row.clone || row.id).shift();
    const placed = { ...next, ...places[index] };
    // Keep a rank swap after its winner leaves: the other clone retains its place between the two ships.
    if (savePositions && (at(next) !== placed.orderAt || id(next) !== placed.orderId)) {
      writeJson(path.join(folder, `heavy-wait-${next.id}.json`), placed);
    }
    return placed;
  });
}

function waitRows(folder) {
  let names = [];
  try { names = fs.readdirSync(folder).filter((name) => /^heavy-wait-.+\.json$/.test(name)); } catch (error) {
    if (error.code === "ENOENT") return [];
    throw new UnreadableStateError(folder, error);
  }
  return names.flatMap((name) => {
    try {
      const row = readState(path.join(folder, name), null);
      return row && typeof row.id === "string" && name === `heavy-wait-${row.id}.json` && Number.isFinite(row.at) && Number.isInteger(row.pid) && row.pid > 0
        && pidAlive(row.pid) && beating(row) && !dead.has(row.id) ? [row] : [];
    } catch { return []; } // a crashed writer or manual edit never blocks the queue
  });
}

/** Removes what ended jobs left: wait rows no longer live, Codex markers of a dead pid. Under the admission lock only. */
function reap(folder) {
  const live = new Set(waitRows(folder).map((row) => `heavy-wait-${row.id}.json`));
  for (const name of fs.readdirSync(folder).filter((one) => /^(?:heavy-wait|codex-run)-.+\.json$/.test(one) && !live.has(one))) {
    try {
      const file = path.join(folder, name), row = readState(file, null);
      if (Number.isInteger(row?.pid) && (name.startsWith("heavy-wait-") || !pidAlive(row.pid))) fs.rmSync(file, { force: true });
    } catch { continue; } // unreadable or held by a scanner: left for a later pass
  }
}

/** All live waiters, or one clone's ships for ship --queue. Reused PIDs are checked again every 10 s; `query: false`
 * (under the admission lock) asks none. */
async function waiting(clone, folder = lockFolder(), savePositions = false, query = true) {
  const key = clone ? cloneKey(clone) : null;
  const rows = waitRows(folder).filter((row) => !key || (row.clone === key && (!row.job || row.job === "ship-check")));
  // a matched row is asked again: its process may end and Windows give the pid to another. All at once: one query's
  // time, so a waiter's own heartbeat never waits for a row each
  await Promise.all((query ? rows : []).map(async (row) => {
    if (!row.start || dead.has(row.id) || Date.now() - (asked.get(row.id) ?? -Infinity) < ASK_EVERY) return;
    asked.set(row.id, Date.now());
    const start = row.pid === process.pid ? await starts.ownStart() : await starts.processStart(row.pid).catch(() => null);
    if (start && !starts.sameStart(start, row.start)) dead.add(row.id); // a failed query: the row counts as live
  }));
  return ordered(rows.filter((row) => !dead.has(row.id) && pidAlive(row.pid)), savePositions, folder);
}

const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th")}`;
const eligible = (row, holders, count) => holders.length < (row.count ?? count)
  && (!row.session || holders.filter((one) => one.session === row.session).length < (row.limit ?? Infinity));

/** Every job joins the shared queue. Session limits and the machine-wide count are checked and taken under one lock. */
async function acquireHeavy({ mode, job, story, clone, branch, rank, heavySlots, root, onWait = console.log }) {
  const given = settings(root, heavySlots); // read once per acquire (it runs git)
  const folder = lockFolder();
  const sessionRoot = mainCheckout(root || process.cwd()) || root || process.cwd();
  const session = cloneKey(sessionRoot);
  const limit = mode === "Light" ? 1 : given.sessionLimit ?? given.ceiling;
  lastAt = Math.max(Date.now(), lastAt + 1);
  const me = randomUUID(), mine = path.join(folder, `heavy-wait-${me}.json`);
  const row = { id: me, pid: process.pid, start: await starts.ownStart(), session, limit,
    clone: cloneKey(clone || trustDir(root || process.cwd()) || sessionRoot), branch, job, story,
    rank: Number.isFinite(rank) ? rank : null, at: lastAt, seenAt: lastAt };
  writeJson(mine, row);
  let nextNotice = 0;
  const say = (line) => { if (Date.now() >= nextNotice) { onWait(line); nextNotice = Date.now() + 60000; } };
  // Synchronous snapshot: even a holder whose Windows start query is slow gets a waiting line (#281).
  const notice = (met, holders) => {
    const live = [];
    if (holders) live.push(...holders);
    else for (let n = 1; n <= 8; n += 1) {
      try { const held = readState(path.join(folder, `heavy-${n}.json`), null); if (held && Number.isInteger(held.pid) && held.pid > 0 && pidAlive(held.pid)) live.push(held); } catch { continue; } // unreadable rows are skipped
    }
    if (!live.length && met) live.push(met);
    const queue = ordered(waitRows(folder));
    const place = Math.max(1, queue.findIndex((one) => one.id === me) + 1);
    const held = live.map((one) => {
      const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(one.startedAt)) / 60000) || 0);
      return `${one.job} #${one.story} for ${minutes} min`;
    }).join(" and ") || "another queued job";
    say(`waiting for a heavy-job slot: ${ordinal(place)} of ${Math.max(1, queue.length)}, held by ${held}`);
  };
  const decide = () => machine(root, { settings: given, onLive: notice });
  try {
    let verdict = await decide(), checked = Date.now();
    console.log(verdict.line);
    row.count = verdict.count;
    for (;;) {
      if (Date.now() - checked >= 10000) { // a waiting job reads the machine again; a line only when the verdict changes
        const next = await decide();
        checked = Date.now();
        if (next.free !== verdict.free) console.log(next.line);
        verdict = next;
        row.count = verdict.count;
      }
      // Start queries (seconds each on a loaded PC) run here; under the admission lock only their kept answers are read
      await liveHolders(folder, notice);
      await waiting(null, folder);
      const admission = await tryMachineLock(path.join(folder, "heavy-queue.json"), { job: "heavy admission" }, undefined, { pidOnly: true, maxAge: SILENT });
      if (admission.again) continue;
      if (admission.release) try {
        const saved = readState(mine, null);
        if (!saved || saved.count !== row.count || Date.now() - saved.seenAt >= BEAT) writeJson(mine, { ...(saved || row), count: row.count, seenAt: Date.now() });
        reap(folder);
        const queue = await waiting(null, folder, true, false);
        const live = await liveHolders(folder, null, { query: false });
        const first = queue.find((one) => eligible(one, live, verdict.count));
        if (first?.id === me && eligible(row, live, verdict.count)) {
          for (let n = 1; n <= verdict.count; n += 1) {
            const result = await tryMachineLock(path.join(folder, `heavy-${n}.json`), { job, story, session }, undefined, { pidOnly: true });
            if (result.release) {
              fs.rmSync(mine, { force: true });
              return { release: result.release };
            }
            if (result.again) { n -= 1; continue; }
          }
        }
        notice(null, live);
      } finally { await admission.release(); }
      await pauseAsync(40);
    }
  } finally { if (mine) fs.rmSync(mine, { force: true }); }
}

/** A verified heavy holder or Codex runner: its nested check takes no additional slot. */
async function holdsSlot(pid, folder = lockFolder()) {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid || !pidAlive(pid)) return false;
  let names = [];
  try { names = fs.readdirSync(folder).filter((name) => /^(?:heavy-\d+|codex-run-.+)\.json$/.test(name)); } catch { return false; }
  for (const name of names) {
    let slot;
    try { slot = JSON.parse(fs.readFileSync(path.join(folder, name), "utf8")); } catch { continue; } // unknown ownership never permits a child to bypass taking its own slot
    if (slot?.pid !== pid) continue;
    const start = await starts.processStart(pid).catch(() => null);
    if (!start || !slot.start || starts.sameStart(start, slot.start)) return true;
  }
  return false;
}

module.exports = { acquireHeavy, waiting, holdsSlot };
