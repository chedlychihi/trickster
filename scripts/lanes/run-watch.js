// #1260 (docs/specs/pc-stays-usable.md, value 3 and 4; -data.md): the agents' test runs on this PC share one memory
// limit. The runner calls planRun(), each lane worker calls watchRun(): it reads its own tree, writes its row in the
// machine's locks folder, ends the run when it is the biggest of too many, and says why.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const starts = require("../lib/process-start");
const { pidAlive } = require("../lib/parent-watch");
const { reader, testFile } = require("./run-read");

const FIRST_MS = 10000, EVERY_MS = 5000, LEAST_MS = 200;
const SILENT = 60000; // a row not rewritten this long does not count, as for heavy slots
const END_MS = 3000; // the last reading before a run is ended
const SHIPPED_PERCENT = 40;
const gb = (bytes) => `${(bytes / 2 ** 30).toFixed(1)} GB`;

/** An agent's run: TRICKSTER_AGENT, or CLAUDECODE where stdin or stdout is no terminal; everything else is the user's */
const isAgentRun = (env, { stdin, stdout }) => Boolean(env.TRICKSTER_AGENT || (env.CLAUDECODE && !(stdin && stdout)));

/** The time to the first reading and between readings; the tests' seam only shortens them */
function timesOf(env) {
  const seam = Number(env.TRICKSTER_RUN_READ_MS);
  const cut = (shipped) => (seam > 0 ? Math.min(shipped, Math.max(LEAST_MS, seam)) : shipped);
  return { first: cut(FIRST_MS), every: cut(EVERY_MS) };
}

/** The row to end: the biggest, when all together are over the lowest limit and none is being ended already */
function toEnd(rows) {
  if (!rows.length || rows.some((row) => row.marked)) return null;
  const total = rows.reduce((sum, row) => sum + row.bytes, 0);
  if (total <= Math.min(...rows.map((row) => row.limit))) return null;
  return rows.reduce((big, row) => (row.bytes > big.bytes ? row : big));
}

/** The run's processes by their parents; one seen stays listed. An id counts only with its start: a child of a reused id,
 * of one missing at an earlier reading (`gone`), or older than its parent, is not ours */
function track(list, table) {
  const known = new Map(list.map((one) => [one.pid, one]));
  const now = new Map(table.map((one) => [one.pid, one.start]));
  for (let more = true; more;) {
    more = false;
    for (const { pid, parent, start } of table) {
      const from = known.get(parent);
      if (!from || from.gone || known.get(pid)?.start === start || (now.has(parent) && now.get(parent) !== from.start) || BigInt(start) < BigInt(from.start)) continue;
      known.set(pid, { pid, start });
      more = true;
    }
  }
  return [...known.values()].map(({ pid, start, gone }) => ({ pid, start, gone: gone || now.get(pid) !== start }));
}

/** The listed pids that are alive with the start they were listed with: the only ones ever ended */
function stillOurs(list, table) {
  const now = new Map(table.map((one) => [one.pid, one.start]));
  return list.filter((one) => now.get(one.pid) === one.start).map((one) => one.pid);
}

/** read() every `first`, then `every` ms; each table goes to onTable. A failed reading is said once and skipped */
function startWatch({ read, times, onTable, warn }) {
  let timer, stopped = false, said = false;
  const turn = async () => {
    try {
      const table = await read();
      if (!stopped) await onTable(table);
    } catch (error) {
      if (!said && !stopped) warn(`test run size not readable (${error.message}): the time limit still ends the run`);
      said = true;
    }
    if (!stopped) timer = setTimeout(turn, times.every);
  };
  timer = setTimeout(turn, times.first);
  return { stop() { stopped = true; clearTimeout(timer); } };
}

/** The share of this PC in bytes that the run may use, from the base's config with this clone's settings over it; null: off */
function limitOf(root, env) {
  let percent = SHIPPED_PERCENT;
  try {
    const base = require("../lib/config-base").loadBaseConfig(root);
    const config = require("../lib/settings").apply(base, require("../lib/main-checkout").cloneSettings.readState(root).entries);
    percent = require("../lib/workflow-mode").profileOf(root, config).maxMemory ?? percent;
  } catch { percent = SHIPPED_PERCENT; } // no base config to read: the shipped limit holds, never the branch's
  if (percent >= 100) return null;
  const limit = Math.floor((os.totalmem() * percent) / 100), seam = Number(env.TRICKSTER_MAX_MEMORY_BYTES);
  return seam > 0 ? Math.min(limit, seam) : limit;
}

const limits = new Map(); // root -> limit: one config read per check

/** What the runner hands to the worker. owner: { root (whose config), agent (a Codex job or review) } */
function planRun(owner, lane, env = process.env) {
  const tty = require("node:tty");
  const words = String(lane.command || "").split(/\s+/);
  const plan = { name: words.find((word) => testFile.test(word) && !word.includes("*")) ?? lane.name ?? "the run" };
  if (env.TRICKSTER_RUN_WATCHED || !["win32", "linux"].includes(process.platform)) return plan; // the outer run counts it
  if (!limits.has(owner.root)) limits.set(owner.root, limitOf(owner.root, env));
  const limit = limits.get(owner.root);
  if (limit === null) return plan;
  return { ...plan, limit, times: timesOf(env), folder: require("../lib/artifacts").lockFolder(),
    agent: Boolean(owner.agent) || isAgentRun(env, { stdin: tty.isatty(0), stdout: tty.isatty(1) }) };
}

const rowFile = (folder, id) => path.join(folder, `test-run-${id}.json`);

/** Runs `work` under the rows' lock; false when another run holds it for half a second */
async function locked(folder, work) {
  const { acquireCoordinator } = require("../lib/coordinator");
  fs.mkdirSync(folder, { recursive: true });
  for (let n = 0; n < 20; n += 1) {
    let release;
    try { release = acquireCoordinator(path.join(folder, "test-runs.lock")); } catch { await new Promise((resolve) => setTimeout(resolve, 25)); continue; }
    try { work(); } finally { release(); }
    return true;
  }
  return false;
}

/** Writes this run's row, drops dead ones and marks the run to end → this run's mark, if it is the one */
async function judge(folder, mine, table) {
  const { writeJson, readJson } = require("../lib/artifacts");
  const now = new Map(table.map((one) => [one.pid, one.start]));
  const alive = (row) => pidAlive(row.pid) && Date.now() - row.at < SILENT && (!row.start || !now.has(row.pid) || starts.sameStart(now.get(row.pid), row.start));
  let marked;
  await locked(folder, () => {
    const rows = [];
    for (const name of fs.readdirSync(folder)) {
      const id = /^test-run-(.+)\.json$/.exec(name)?.[1];
      if (id === undefined) continue;
      const row = readJson(path.join(folder, name), null, { warn: () => {} });
      if (id === mine.id) marked = row?.start === mine.start ? row.marked : undefined; // a dead worker may have had this pid
      else if (row && alive(row)) rows.push({ ...row, id });
      else fs.rmSync(path.join(folder, name), { force: true });
    }
    rows.push({ ...mine, marked });
    const chosen = toEnd(rows);
    if (chosen) {
      const { id, ...row } = chosen;
      row.marked = { runs: rows.length, bytes: rows.reduce((sum, one) => sum + one.bytes, 0), limit: Math.min(...rows.map((one) => one.limit)) };
      if (id === mine.id) marked = row.marked; else writeJson(rowFile(folder, id), row);
    }
    const { id, ...own } = mine;
    writeJson(rowFile(folder, id), { ...own, ...(marked ? { marked } : {}) });
  });
  return marked;
}

/** A test file as the line names it: from the run's folder, with slashes */
function shown(root, file) {
  const real = (one) => { try { return fs.realpathSync.native(one); } catch { return one; } };
  return path.relative(real(root), real(path.resolve(root, file))).replace(/\\/g, "/");
}

/** The worker's watch of one lane child. end(kill): ends the whole run; stopped(reason): the line of spec value 4 */
// given: the process reader (the tests hand in a made-up table)
function watchRun(plan, { pid, root, minutes, onMemory, say, source: given }) {
  let list = [], table = null, biggest = plan.name, watch = null, source = given ?? null, mark = null, warned = false, row = false;
  const id = String(process.pid);
  const see = (next) => {
    table = next;
    if (!list.length) list = next.filter((one) => one.pid === pid && one.parent === process.pid);
    list = track(list, next);
    const ours = new Set(stillOurs(list, next));
    const mine = next.filter((one) => ours.has(one.pid));
    const test = mine.filter((one) => one.test).sort((a, b) => b.bytes - a.bytes)[0]?.test;
    if (test) biggest = shown(root, test);
    return mine.reduce((sum, one) => sum + one.bytes, 0);
  };
  const onTable = async (next) => {
    const bytes = see(next);
    if (!bytes) return;
    if (!plan.agent) {
      if (bytes > plan.limit && !warned) { warned = true; say(`this run uses ${gb(bytes)}, over maxMemory (${gb(plan.limit)}); it goes on`); }
      return;
    }
    row = true;
    const said = await judge(plan.folder, { id, pid: process.pid, start: await starts.ownStart(), bytes, limit: plan.limit, biggest, at: Date.now() }, next);
    mark = said || mark; // a busy lock says nothing: an earlier mark stands
    if (mark && watch) onMemory();
  };
  if (plan.limit) {
    source ??= reader();
    watch = startWatch({ read: source.read, times: plan.times, onTable, warn: say });
  }
  return {
    async end(kill) {
      if (!table) return kill(); // no reading yet: the tree is all there is to know
      let timer;
      const late = new Promise((resolve) => { timer = setTimeout(resolve, END_MS, null); });
      // asked now: a reading already under way may be an old one
      const next = await Promise.race([source.read().then(() => source.read()), late]).catch(() => null);
      clearTimeout(timer);
      if (!next) {
        say("no fresh reading of the processes: only the run's tree is ended; a process it left may live on");
        return kill();
      }
      see(next);
      let pids = [], failed;
      try { pids = kill(); } catch (error) { failed = error; }
      for (const one of stillOurs(list, table)) {
        if (one === process.pid) continue;
        try { process.kill(one, "SIGKILL"); pids.push(one); } catch (error) { if (error.code !== "ESRCH") failed ??= error; }
      }
      if (failed) throw failed;
      return pids;
    },
    stopped(reason) {
      const no = "; not a failing test";
      const fix = testFile.test(biggest) ? ": fix the endless test" : ""; // a lane or a Codex job names no test
      if (reason === "timeout") return `stopped: ${biggest} did not end within ${minutes} min${no}${fix}`;
      return mark.runs > 1
        ? `stopped: this PC was short: ${mark.runs} test runs used ${gb(mark.bytes)} (limit ${gb(mark.limit)}), ${biggest} the most${no}: run it again`
        : `stopped: ${biggest} grew to ${gb(mark.bytes)} (limit ${gb(mark.limit)} for all test runs)${no}${fix}`;
    },
    close() {
      watch?.stop();
      watch = null;
      source?.close();
      if (row) try { fs.rmSync(rowFile(plan.folder, id), { force: true, maxRetries: 5 }); } catch { row = false; /* dead with this pid: the next writer removes it */ }
    },
  };
}

module.exports = { isAgentRun, timesOf, toEnd, track, stillOurs, startWatch, planRun, watchRun };
