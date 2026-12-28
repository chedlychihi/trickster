// Story #63 (docs/specs/test-quality.md, "Heavy jobs"): a Codex run, a `codex collect` and a ship check take one slot of
// the machine's heavy-job slots (heavy-<n>.json in the per-user lock folder): 1 where the profile's `heavy` is 1, else
// `heavySlots` (2). Run in-process with a private HOME; every slot taken is released in a cleanup that runs on failure too.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");

const heavy = () => require(path.join(ROOT, "scripts", "lib", "heavy-slot.js")); // a missing module fails its tests only
const busyRoot = (t) => project(t, { config: minimalConfig({ work: { profiles: { normal: { heavy: 1 } } }, heavySlots: 5 }) }).main; // one slot for its session

function home(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é heavy "));
  const saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE, TRICKSTER_LOCKS_DIR: process.env.TRICKSTER_LOCKS_DIR };
  process.env.HOME = dir; process.env.USERPROFILE = dir;
  process.env.TRICKSTER_LOCKS_DIR = path.join(dir, ".trickster", "locks"); // else busyRoot's project() picks another folder
  const held = []; require("../helpers/slot-machine").fakeOs(t, { usable: 20, total: 20, busy: 10 }); // a free machine (#714)
  t.after(async () => {
    for (const slot of held) { try { await slot.release(); } catch { /* released already */ } }
    for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ }
  });
  const locks = path.join(dir, ".trickster", "locks");
  return {
    locks,
    slots: () => (fs.existsSync(locks) ? fs.readdirSync(locks).filter((name) => /^heavy-\d+\.json$/.test(name)) : []),
    // takes a slot; with `waits` the lines the job printed while waiting
    take: async (root, job, story) => {
      const waits = [];
      const slot = await heavy().acquireHeavy({ root, job, story, onWait: (line) => waits.push(line) });
      held.push(slot);
      return { slot, waits };
    },
  };
}

async function until(check, what, ms = 15000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 25)); }
  throw new Error(`timed out waiting for ${what}`);
}

for (const busy of ["heavy 1"]) {
  test(`${busy}: two heavy jobs, the second waits (and says who holds) until the first ends`, { timeout: 30000 }, async (t) => {
    const h = home(t), root = busyRoot(t);
    const first = await h.take(root, "codex run", 63);
    assert.equal(h.slots().length, 1);
    const waits = [];
    let got = false;
    const second = heavy().acquireHeavy({ root, job: "ship check", story: 64, onWait: (line) => waits.push(line) }).then((slot) => { got = true; return slot; });
    t.after(async () => { try { (await second).release(); } catch { /* never got it */ } });
    await until(() => waits.length > 0, "the waiting line");
    assert.match(waits[0], /^waiting for a heavy-job slot: 1st of 1, held by codex run #63 for \d+ min$/);
    assert.equal(got, false, "the second job does not run while the first holds");
    await first.slot.release();
    const slot = await second;
    assert.equal(got, true);
    assert.equal(h.slots().length, 1, "one slot file, now the second job's");
    await slot.release();
    assert.deepEqual(h.slots(), [], "no slot file left");
  });
}

for (const busy of ["default heavy"]) {
  test(`${busy}: two heavy jobs both run, a third waits`, { timeout: 30000 }, async (t) => {
    const h = home(t);
    const a = await h.take(undefined, "codex run", 1);
    const b = await h.take(undefined, "codex collect", 2);
    assert.deepEqual([...h.slots()].sort(), ["heavy-1.json", "heavy-2.json"]);
    assert.deepEqual([a.waits, b.waits].map((lines) => lines.filter((line) => !/^machine /.test(line))), [[], []], "neither waited");
    const waits = [];
    const third = heavy().acquireHeavy({ job: "ship check", story: 3, onWait: (line) => waits.push(line) });
    t.after(async () => { try { (await third).release(); } catch { /* never got it */ } });
    await until(() => waits.length > 0, "the third job's waiting line");
    await a.slot.release();
    await (await third).release();
  });
}

test("a dead holder's slot is freed: the next job takes it without waiting", { timeout: 30000 }, async (t) => {
  const h = home(t), root = busyRoot(t);
  const gone = spawnSync(process.execPath, ["-e", "process.stdout.write(String(process.pid))"], { encoding: "utf8", windowsHide: true });
  fs.mkdirSync(h.locks, { recursive: true });
  fs.writeFileSync(path.join(h.locks, "heavy-1.json"), JSON.stringify({ pid: Number(gone.stdout), job: "codex run", story: 9, startedAt: "2026-11-25T10:00:00.000Z", processStart: "gone" }));
  const next = await h.take(root, "codex collect", 10);
  assert.deepEqual(next.waits, [], "a dead holder is not waited for");
  assert.equal(h.slots().length, 1);
  assert.equal(JSON.parse(fs.readFileSync(path.join(h.locks, h.slots()[0]), "utf8")).pid, process.pid, "the slot is now this job's");
});

// #281 (as #280 for lane locks, test/unit/lane-lock.test.js 3d): under load the holder's start query took seconds, and the
// waiting line came only after it. The query is held unanswered here: the line must not wait for it.
test("a waiter prints the waiting line for a live holder while the holder's start query is still unanswered", { timeout: 30000 }, async (t) => {
  const h = home(t), root = busyRoot(t);
  const starts = require(path.join(ROOT, "scripts", "lib", "process-start.js"));
  const real = starts.processStart;
  t.after(() => { starts.processStart = real; });
  const idle = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { shell: false, windowsHide: true, stdio: "ignore" });
  t.after(() => { try { idle.kill("SIGKILL"); } catch { /* already gone */ } });
  const first = await h.take(root, "codex run", 63);
  const file = path.join(h.locks, "heavy-1.json");
  const own = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(own), pid: idle.pid, start: "holder's start" })); // the process is alive
  let answer;
  const query = new Promise((resolve) => { answer = resolve; });
  starts.processStart = () => query; // a loaded machine: the query has not answered yet
  const lines = [];
  const second = heavy().acquireHeavy({ root, job: "ship check", story: 64, onWait: (line) => lines.push(line) });
  t.after(async () => { // on failure too: free the slot so the waiter ends, never a loop left polling
    answer(null);
    try { fs.unlinkSync(file); } catch { /* released already */ }
    try { await (await second).release(); } catch { /* released already */ }
  });
  await until(() => lines.length === 1, "the waiting line before the start query answers", 5000);
  assert.match(lines[0], /^waiting for a heavy-job slot: 1st of 1, held by codex run #63 for \d+ min$/);
  answer("holder's start"); // the same process: still the holder
  fs.writeFileSync(file, own); // back to this process's own slot, for its release
  await first.slot.release();
  await second;
  assert.equal(lines.length, 1, "one waiting line");
});

// #375 (spec switch-part-a, Spec value 2): ships of one clone waiting for a heavy slot take it in the planner's
// rank (`rank`, 1 = first; none: after the ranked ones), ties in request order. Each waiter is asked only once the one
// before it waits (its first waiting line), so the request order is fixed; each releases the slot as soon as it has it.
const CLONE = "C:/Users/x/shop/.git/trickster";
function waiters(t, h, root) {
  const got = [], pending = [];
  t.after(async () => { for (const one of pending) { try { await one; } catch { /* never got it */ } } });
  return {
    got,
    ask: async (label, rank) => {
      const lines = [];
      pending.push(heavy().acquireHeavy({ root, job: "ship-check", story: label, clone: CLONE, branch: `feature/${label}`, rank, onWait: (line) => lines.push(line) })
        .then(async (slot) => { got.push(label); await slot.release(); }));
      await until(() => lines.length > 0, `${label}'s waiting line`);
    },
    all: () => Promise.all(pending),
  };
}

test("one clone: ships waiting for the slot take it in planner rank (1, 3), then the one with no rank", { timeout: 10000 }, async (t) => {
  const h = home(t), root = busyRoot(t);
  const first = await h.take(root, "codex run", 63);
  const w = waiters(t, h, root);
  await w.ask("rank3", 3); await w.ask("rank1", 1); await w.ask("none", undefined);
  await first.slot.release();
  await w.all();
  assert.deepEqual(w.got, ["rank1", "rank3", "none"]);
});

test("one clone: waiting ships of the same rank, and those with none, take the slot in request order", { timeout: 10000 }, async (t) => {
  const h = home(t), root = busyRoot(t);
  const first = await h.take(root, "codex run", 63);
  const w = waiters(t, h, root);
  await w.ask("noneA", undefined); await w.ask("twoB", 2); await w.ask("twoC", 2); await w.ask("noneD", undefined);
  await first.slot.release();
  await w.all();
  assert.deepEqual(w.got, ["twoB", "twoC", "noneA", "noneD"]);
});

// #375 Spec value 5: `trickster check` on its own takes a heavy slot (heavy 1: one) and waits with one line; it runs once freed
test("a bare check waits for a heavy slot while it is held, says so, then runs its lane", { timeout: 120000 }, async (t) => {
  const { fixture, seed, count, put } = require("../helpers/lanes");
  const p = fixture(t, { work: { profiles: { normal: { heavy: 1 } } } }); seed(p);
  put(p.wt, "A/input.txt", "two");
  const held = await heavy().acquireHeavy({ job: "codex run", story: 9, root: p.main, onWait: () => {} }); // this session's own job
  let released = false;
  const free = async () => { if (!released) { released = true; await held.release(); } };
  t.after(free);
  const child = spawn(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "check"], { cwd: p.wt, shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  let output = "", code = null;
  child.stdout.on("data", (data) => { output += data; }); child.stderr.on("data", (data) => { output += data; });
  const done = new Promise((resolve) => child.on("close", (exit) => { code = exit; resolve(); }));
  await until(() => /waiting for a heavy/i.test(output) || code !== null, "the waiting line or the check's end", 60000);
  assert.match(output, /waiting for a heavy-job slot: 1st of 1, held by codex run #9 for \d+ min/, `the check waits for the held slot: ${output}`);
  assert.equal(count(p, "A"), 0, "no lane runs while the slot is held");
  await free();
  await done;
  assert.equal(code, 0, output);
  assert.equal(count(p, "A"), 1, "the lane ran once the slot was free");
  assert.equal(output.match(/waiting for a heavy/gi).length, 1, "one waiting line");
});

// #375 fix round 1 (security 7, card Q1): a waiter row whose pid now belongs to another process (Windows reuses pids)
// is stale: its start differs from the row's, so it holds no ship; the row of a live process with another start is used
test("one clone: a waiting row whose pid is alive but started at another time holds no ship", { timeout: 30000 }, async (t) => {
  const h = home(t), root = busyRoot(t);
  const idle = idleChild(t);
  fs.mkdirSync(h.locks, { recursive: true });
  const stale = path.join(h.locks, "heavy-wait-stale.json");
  fs.writeFileSync(stale, JSON.stringify({ id: "stale", pid: idle.pid, start: "1", clone: path.resolve(CLONE), branch: "feature/crashed", story: 1, rank: 1, at: 0 }));
  const lines = [];
  let got = false;
  const pending = heavy().acquireHeavy({ root, job: "ship-check", story: 2, clone: CLONE, branch: "feature/next", rank: 2, onWait: (line) => lines.push(line) })
    .then((slot) => { got = true; return slot; });
  t.after(async () => { fs.rmSync(stale, { force: true }); try { await (await pending).release(); } catch { /* released already */ } }); // on failure too: the waiter ends
  await until(() => got || lines.length > 0, "the slot or a waiting line", 20000);
  assert.deepEqual(lines, [], "no wait behind a crashed ship's row");
  assert.equal(got, true);
});

// #375 fix round 1 (security 8) and round 2 (A): a check whose TRICKSTER_HEAVY_HELD names a live process holding a
// heavy-<n>.json of this lock folder takes no second slot (heavy 1 has one: it would wait for its own ancestor forever);
// a marker naming a live process that holds no slot (a made-up pid, a ship of another lock folder) is ignored: it waits
const idleChild = (t) => {
  const idle = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { shell: false, windowsHide: true, stdio: "ignore" });
  t.after(() => { try { idle.kill("SIGKILL"); } catch { /* already gone */ } });
  return idle;
};
async function checkUnder(t, marker) {
  const { fixture, seed, count, put } = require("../helpers/lanes");
  const p = fixture(t, { work: { profiles: { normal: { heavy: 1 } } } }); seed(p);
  put(p.wt, "A/input.txt", "two");
  const held = await heavy().acquireHeavy({ job: "ship-check", story: 9, root: p.main, onWait: () => {} }); // this session's own job
  let released = false;
  const free = async () => { if (!released) { released = true; await held.release(); } };
  t.after(free);
  const child = spawn(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "check"], { cwd: p.wt, shell: false, windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, TRICKSTER_HEAVY_HELD: String(marker(t)) } });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  let output = "", code = null;
  child.stdout.on("data", (data) => { output += data; }); child.stderr.on("data", (data) => { output += data; });
  const done = new Promise((resolve) => child.on("close", (exit) => { code = exit; resolve(); }));
  await until(() => /waiting for a heavy/i.test(output) || code !== null, "the waiting line or the check's end", 90000);
  const waited = /waiting for a heavy/i.test(output), ranWhileHeld = count(p, "A");
  await free(); await done; assert.equal(code, 0, output);
  return { waited, ranWhileHeld };
}
test("a check under a live heavy-slot holder (TRICKSTER_HEAVY_HELD) runs at once, taking no slot", { timeout: 120000 }, async (t) => {
  assert.deepEqual(await checkUnder(t, () => process.pid), { waited: false, ranWhileHeld: 1 });
});
test("a check whose TRICKSTER_HEAVY_HELD names a live process holding no heavy slot still waits for the slot", { timeout: 120000 }, async (t) => {
  assert.deepEqual(await checkUnder(t, (tt) => idleChild(tt).pid), { waited: true, ranWhileHeld: 0 });
});

// #375 round 2 (B): a matched waiting row is asked again; its pid then running another start (stubbed S1, S2) frees it
test("one clone: a waiting row that matched, whose pid then runs another process, stops holding a ship", { timeout: 60000 }, async (t) => {
  const h = home(t), root = busyRoot(t);
  const starts = require(path.join(ROOT, "scripts", "lib", "process-start.js"));
  const real = starts.processStart;
  let now = "S1";
  starts.processStart = async () => now; t.after(() => { starts.processStart = real; });
  const idle = idleChild(t);
  fs.mkdirSync(h.locks, { recursive: true });
  const row = path.join(h.locks, "heavy-wait-reused.json");
  fs.writeFileSync(row, JSON.stringify({ id: "reused", pid: idle.pid, start: "S1", clone: path.resolve(CLONE), branch: "feature/killed", story: 1, rank: 1, at: 0, seenAt: Date.now() }));
  const lines = []; let got = false;
  const pending = heavy().acquireHeavy({ root, job: "ship-check", story: 2, clone: CLONE, branch: "feature/next", rank: 2, onWait: (line) => lines.push(line) })
    .then((slot) => { got = true; return slot; });
  t.after(async () => { fs.rmSync(row, { force: true }); try { await (await pending).release(); } catch { /* released already */ } });
  await until(() => lines.length > 0, "the wait behind the live row");
  assert.match(lines[0], /^waiting for a heavy-job slot/);
  now = "S2"; // the pid now runs another process
  await until(() => got, "the slot once the row is stale", 45000);
});
