// Heavy slots follow the machine (#714): a precheck of the usable CPUs and a short
// load sample decides how many heavy jobs start at once. Read only: no affinity or priority of any process is ever set.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { lockFolder, removeLock } = require("./artifacts");
const { pidAlive } = require("./parent-watch");
const { mainCheckout } = require("./main-checkout");
const starts = require("./process-start"); // through the module: a test stubs processStart

const FRESH = 5000; // a holder-free sample this young is reused
const isInt = (value) => Number.isInteger(value);
const noun = (n) => `${n} slot${n === 1 ? "" : "s"}`;
const inflight = new Map(); // sample file -> the sample being taken now: two jobs of this process share one
const asked = new Map(); // `pid:startedAt` -> { at, ok }: a holder's start is queried at most every 10 s (a PowerShell spawn on Windows)

/** The machine ceiling and load keys, from the main checkout's config; `heavySlots` when it cannot be read.
 * A numeric work-profile `heavy` knob limits this session, independently of the machine ceiling. */
function settings(root, heavySlots = 2) {
  const { loadConfig, withDefaults } = require("./config");
  const fallback = { ceiling: heavySlots, load: withDefaults({}).load };
  try {
    const main = root ? mainCheckout(root) : null;
    const config = main ? loadConfig(main) : null;
    if (!config) return fallback;
    const heavy = require("./workflow-mode").profileOf(root, config).heavy;
    return { ceiling: config.heavySlots, sessionLimit: Number.isInteger(heavy) ? heavy : null, load: config.load };
  } catch { return fallback; }
}

/** The heavy slots held now: pid alive and its start the one saved in the slot (an unanswered start query counts as live).
 * `onLive(row)` runs when a start query is still unanswered after 2 s (it can take long under load, #281).
 * A slot whose pid runs another start is removed. `query: false`: only kept answers, an unasked holder counts as live. */
async function liveHolders(folder = lockFolder(), onLive, { query = true } = {}) {
  let names;
  try { names = fs.readdirSync(folder).filter((name) => /^heavy-[1-8]\.json$/.test(name)).sort(); } catch { return []; }
  const rows = [];
  for (const name of names) {
    let row, text;
    try { text = fs.readFileSync(path.join(folder, name), "utf8"); row = JSON.parse(text); } catch { continue; }
    if (!isInt(row?.pid) || row.pid <= 0 || !pidAlive(row.pid)) continue;
    const stored = row.start ?? row.processStart; // `processStart`: a slot of an older version
    if (stored) {
      const id = `${row.pid}:${row.startedAt}`, known = asked.get(id);
      let ok = known && (!query || Date.now() - known.at < 10000) ? known.ok : query ? undefined : true;
      if (ok === undefined) {
        const timer = onLive && setTimeout(() => onLive(row), 2000); // a query that stays unanswered must not hide the holder
        const start = row.pid === process.pid ? await starts.ownStart() : await starts.processStart(row.pid).catch(() => null);
        clearTimeout(timer);
        ok = !start || starts.sameStart(start, stored);
        asked.set(id, { at: Date.now(), ok });
      }
      if (!ok) { await removeLock(path.join(folder, name), text); continue; }
    }
    rows.push(row);
  }
  return rows;
}

const times = (cpus) => cpus.reduce((sum, cpu) => { for (const key of ["user", "nice", "sys", "idle"]) sum[key] += cpu.times[key]; return sum; }, { user: 0, nice: 0, sys: 0, idle: 0 });

/** Busy percent between two os.cpus() readings (irq left out); null when it cannot be told. */
function busyOf(before, after) {
  const a = times(before), b = times(after);
  const idle = b.idle - a.idle, all = idle + b.user - a.user + b.nice - a.nice + b.sys - a.sys;
  return all > 0 && idle >= 0 ? Math.min(100, Math.round(100 * (1 - idle / all))) : null;
}

/** A shared sample ({ at, usable, total, busy, holders }) only when every number is sane; else null. */
function readSample(file) {
  try {
    const row = JSON.parse(fs.readFileSync(file, "utf8"));
    return isInt(row.at) && row.at <= Date.now() && isInt(row.total) && isInt(row.usable) && row.usable >= 1 && row.usable <= row.total
      && isInt(row.busy) && row.busy >= 0 && row.busy <= 100 ? row : null;
  } catch { return null; }
}

function writeSample(file, row) {
  const temp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(temp, JSON.stringify(row)); fs.renameSync(temp, file); } catch { fs.rmSync(temp, { force: true }); } // a failed write is ignored
}

/** Two readings `wait` ms apart (one sample at a time per file), written for the other jobs of this machine; null when unreadable. */
function sample(file, read, wait, usable, total) {
  if (!inflight.has(file)) {
    const taken = (async () => {
      try {
        const first = read().cpus;
        await new Promise((resolve) => setTimeout(resolve, wait));
        const busy = busyOf(first, read().cpus);
        if (busy !== null) writeSample(file, { at: Date.now(), usable, total, busy, holders: 0 });
        return busy;
      } catch { return null; }
    })().finally(() => inflight.delete(file));
    inflight.set(file, taken);
  }
  return inflight.get(file);
}

/** The verdict now: { free, count, usable, total, busy, line }. Free: usable CPUs >= load.minUsablePercent AND busy < load.maxBusyPercent;
 * anything unreadable is under load (1 slot): it costs time, never a red. `read` returns { usable, cpus }; `wait` is the sample's ms. */
async function machine(root, { read = () => ({ usable: os.availableParallelism(), cpus: os.cpus() }), wait, heavySlots, settings: given, onLive } = {}) {
  const { ceiling, load } = given ?? settings(root, heavySlots);
  const top = ceiling;
  const folder = lockFolder(), file = path.join(folder, "machine.json");
  const ms = wait ?? (process.env.TRICKSTER_SAMPLE_MS === undefined ? 2000 : Number(process.env.TRICKSTER_SAMPLE_MS) || 0);
  const under = (line, usable = null, total = null, busy = null) => ({ free: false, count: 1, usable, total, busy, line: `machine under load: ${line}, 1 slot` });
  let usable, total;
  try { ({ usable, cpus: { length: total } } = read()); } catch { total = 0; }
  if (!isInt(usable) || !total || usable < 1) return under("CPU reading failed");
  let busy = null;
  if ((await liveHolders(folder, onLive)).length === 0) { // our own jobs never count as load: sample only with no holder
    const known = readSample(file);
    busy = known && Date.now() - known.at < FRESH ? known.busy : await sample(file, read, ms, usable, total);
  } else busy = readSample(file)?.busy ?? null;
  const counts = `${usable} of ${total} CPUs usable`;
  if (usable * 100 < total * load.minUsablePercent) return under(counts, usable, total, busy);
  if (busy === null) return under("CPU reading failed", usable, total);
  if (busy >= load.maxBusyPercent) return under(`${counts}, ${busy}% busy`, usable, total, busy);
  return { free: true, count: top, usable, total, busy, line: `machine free: ${counts}, ${busy}% busy, ${noun(top)}` };
}

module.exports = { machine, settings, liveHolders };
