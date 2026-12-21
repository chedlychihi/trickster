// Story #714 part 1 (docs/specs/slots-follow-machine.md, Test plan "Journey part 1"): the heavy-slot count follows the
// machine. Readings are faked (test/helpers/fake-cpu.js FAKE_CPUS + FAKE_BUSY for real `trickster` runs, test/helpers/
// slot-machine.js for in-process jobs); no real load, no real 2000 ms sample, no affinity set. Choices of these tests
// (spec silent): see the header of test/helpers/slot-machine.js; the decision lines may come through `onWait` or console.log.
// Row 1 and 2 seed a holder-free sample: holders are live there, and a sample is taken only with none (value 4).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { fixture, seed, count, put } = require("../helpers/lanes");
const { gating } = require("../helpers/merge-gate");
const sm = require("../helpers/slot-machine");

const T = { timeout: 180000 };
const FAKE = path.join(ROOT, "test", "helpers", "fake-cpu.js");
const WAIT = /waiting for a heavy-job slot/i;
const heavy = () => require(path.join(ROOT, "scripts", "lib", "heavy-slot.js"));

async function until(check, what, ms = 30000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 25)); }
  throw new Error(`timed out waiting for ${what}`);
}

/** `trickster <args>` with the fake machine ("<usable>/<total>", busy percent); output kept; stopped in cleanup */
function start(t, cwd, args, cpus, busy, env = process.env) {
  const preload = `${env.NODE_OPTIONS || ""} --require "${FAKE.replace(/\\/g, "/")}"`.trim();
  const child = spawn(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd, shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...env, NODE_OPTIONS: preload, FAKE_CPUS: cpus, FAKE_BUSY: String(busy), TRICKSTER_SAMPLE_MS: "0" } });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  const job = { output: "", code: null };
  child.stdout.on("data", (data) => { job.output += data; }); child.stderr.on("data", (data) => { job.output += data; });
  job.done = new Promise((resolve) => child.on("close", (code) => { job.code = code; resolve(job); }));
  return job;
}

function checking(t, extra) {
  const p = fixture(t, extra);
  seed(p);
  p.git("config", "trickster.mode", "normal");
  put(p.wt, "A/input.txt", "two");
  return p;
}
const folder = () => process.env.TRICKSTER_LOCKS_DIR;
const sample = (over) => {
  fs.mkdirSync(folder(), { recursive: true });
  fs.writeFileSync(path.join(folder(), "machine.json"), JSON.stringify({ at: Date.now() - 60000, usable: 20, total: 20, busy: 10, holders: 0, ...over }));
};
const hold = (t, n) => sm.holder(t, folder(), n);

test("free machine: a bare check beside two holders runs at once and prints the free line", T, async (t) => {
  const p = checking(t, { heavySlots: 3 });
  sample(); hold(t, 1); hold(t, 2);
  const job = await start(t, p.wt, ["check"], "20/20", 10).done;
  assert.equal(job.code, 0, job.output);
  assert.match(job.output, /machine free: 20 of 20 CPUs usable, 10% busy, 3 slots/);
  assert.doesNotMatch(job.output, /waiting for a heavy/i);
  assert.equal(count(p, "A"), 1);
});

test("capped machine (2/20): a bare check waits behind one holder and prints the under-load line", T, async (t) => {
  const p = checking(t, { heavySlots: 3 });
  sample(); const first = hold(t, 1);
  const job = start(t, p.wt, ["check"], "2/20", 10);
  await until(() => job.output.includes("machine under load") || job.code !== null, "the decision line");
  assert.ok(job.output.split("\n").includes("machine under load: 2 of 20 CPUs usable, 1 slot"), job.output);
  assert.equal(count(p, "A"), 0, "no lane runs while the one slot count is used");
  first.stop();
  await job.done;
  assert.equal(job.code, 0, job.output);
});

test("the merge gate under a cap waits behind one holder and prints the under-load line", T, async (t) => {
  const p = gating(t, { heavySlots: 3 });
  p.git("config", "trickster.mode", "normal");
  p.commit("A/input.txt", "two"); p.publish();
  const first = hold(t, 1);
  const job = start(t, p.wt, ["merge", "1"], "2/20", 10, p.env);
  await until(() => job.output.includes("machine under load") || job.code !== null, "the decision line");
  assert.match(job.output, /machine under load: 2 of 20 CPUs usable, 1 slot/);
  assert.deepEqual(p.ran(), [], "no gate lane ran while the count was used up");
  first.stop();
  await job.done;
  assert.equal(job.code, 0, job.output);
});

test("the ceiling is the main checkout's heavySlots (5), not the worktree's own (2): a check beside four holders runs", T, async (t) => {
  const p = checking(t, { heavySlots: 5 });
  fs.writeFileSync(path.join(p.wt, "trickster.config.json"), JSON.stringify({ ...JSON.parse(fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8")), heavySlots: 2 }));
  sample(); for (const n of [1, 2, 3, 4]) hold(t, n);
  const job = await start(t, p.wt, ["check"], "20/20", 10).done;
  assert.equal(job.code, 0, job.output);
  assert.match(job.output, /machine free: .*, 5 slots/);
});

test("TRICKSTER_HEAVY_HELD: a check inside a held slot prints no decision line and takes no slot", T, async (t) => {
  const p = checking(t, { heavySlots: 3 });
  const mine = hold(t, 1);
  const job = await start(t, p.wt, ["check"], "2/20", 10, { ...process.env, TRICKSTER_HEAVY_HELD: String(mine.pid) }).done;
  assert.equal(job.code, 0, job.output);
  assert.doesNotMatch(job.output, /machine (under load|free)|waiting for a heavy/i);
  assert.deepEqual(fs.readdirSync(folder()).filter((name) => /^heavy-\d+\.json$/.test(name)), ["heavy-1.json"]);
});

// In-process jobs: os is faked, the sample wait is 0 ms, holders are live idle children (never this process).
function ask(t, f, over = {}) {
  const lines = [], job = { lines, got: false };
  t.mock.method(console, "log", (...parts) => { lines.push(parts.join(" ")); });
  job.run = (more = {}) => {
    const one = { got: false };
    one.slot = heavy().acquireHeavy({ mode: "Normal", job: "ship check", story: 7, heavySlots: 3, root: f.root, onWait: (line) => lines.push(line), ...over, ...more })
      .then((slot) => { one.got = true; return slot; });
    t.after(async () => { try { await (await one.slot).release(); } catch { /* never got it */ } });
    return one;
  };
  return job;
}
const waited = (job, one) => until(() => job.lines.some((line) => WAIT.test(line)) || one.got, "the waiting line");

test("busy machine (20/20, 71%), no holder: the job runs in slot 1 and a second job waits", { timeout: 60000 }, async (t) => {
  const f = sm.locks(t); sm.fakeOs(t, { usable: 20, total: 20, busy: 71 });
  const job = ask(t, f, { heavySlots: 5 });
  const first = job.run();
  await until(() => first.got, "slot 1");
  assert.equal(job.lines[0], "machine under load: 20 of 20 CPUs usable, 71% busy, 1 slot");
  const second = job.run();
  await waited(job, second);
  assert.equal(second.got, false);
  assert.deepEqual(f.slots(), ["heavy-1.json"]);
});

test("a holder live and a holder-free 10% sample from before: a busy-90 reading now still runs the next job beside it, sample untouched", { timeout: 60000 }, async (t) => {
  const f = sm.locks(t); sm.fakeOs(t, { usable: 20, total: 20, busy: 90 });
  f.put(); const before = f.text(); f.holder(1);
  const job = ask(t, f);
  const one = job.run();
  await until(() => one.got, "the slot beside the holder");
  assert.match(job.lines[0], /^machine free: 20 of 20 CPUs usable, 10% busy, 3 slots$/);
  assert.equal(f.text(), before, "machine.json not rewritten");
});

test("under load with slot 1 free but slots 2 and 3 held by live holders: the job waits", { timeout: 60000 }, async (t) => {
  const f = sm.locks(t); sm.fakeOs(t, { usable: 2, total: 20, busy: 10 });
  f.holder(2); f.holder(3);
  const job = ask(t, f, { heavySlots: 5 });
  const one = job.run();
  await waited(job, one);
  assert.equal(one.got, false, "the live holders fill the count of 1");
  assert.equal(f.slots().includes("heavy-1.json"), false);
});

test("under load, a stale heavy-3.json (live pid, another start) never blocks: the job gets slot 1", { timeout: 60000 }, async (t) => {
  const f = sm.locks(t); sm.fakeOs(t, { usable: 2, total: 20, busy: 10 });
  f.holder(3, { start: "1" });
  const job = ask(t, f, { heavySlots: 5 });
  const one = job.run();
  await until(() => one.got, "slot 1");
  assert.equal(job.lines[0], "machine under load: 2 of 20 CPUs usable, 1 slot");
  assert.ok(f.slots().includes("heavy-1.json"));
});

test("race under load: two jobs at once, exactly one runs and machine.json is written once", { timeout: 60000 }, async (t) => {
  const f = sm.locks(t); sm.fakeOs(t, { usable: 20, total: 20, busy: 71 });
  const fs2 = require("node:fs"), real = fs2.renameSync, writes = [];
  t.mock.method(fs2, "renameSync", (from, to) => { if (path.basename(String(to)) === "machine.json") writes.push(to); return real(from, to); });
  const job = ask(t, f, { heavySlots: 5 });
  const a = job.run(), b = job.run();
  await until(() => a.got || b.got, "one winner");
  await until(() => job.lines.some((line) => WAIT.test(line)), "the loser's waiting line");
  assert.equal(Number(a.got) + Number(b.got), 1);
  assert.equal(writes.length, 1);
});

test("a running holder, then a cap starts: the holder is left alone and a waiter's count falls to 1", { timeout: 60000 }, async (t) => {
  const f = sm.locks(t); const state = sm.fakeOs(t, { usable: 20, total: 20, busy: 10 });
  f.put(); const first = f.holder(1);
  state.usable = 2;
  const job = ask(t, f);
  const one = job.run();
  await waited(job, one);
  assert.equal(one.got, false);
  assert.ok(f.slots().includes("heavy-1.json"), "the holder keeps its slot");
  first.stop();
  await until(() => one.got, "the slot once the holder ended");
});

test("the cap lifts while waiting: the waiter prints the free line once and takes a slot", { timeout: 60000 }, async (t) => {
  const f = sm.locks(t); const state = sm.fakeOs(t, { usable: 2, total: 20, busy: 10 });
  f.put({ at: Date.now() - 1000 }); f.holder(1);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const job = ask(t, f);
  const one = job.run();
  await waited(job, one);
  state.usable = 20;
  const deadline = Date.now() + 20000;
  while (!one.got && Date.now() < deadline) { t.mock.timers.tick(11000); await new Promise((resolve) => setTimeout(resolve, 25)); }
  assert.equal(one.got, true);
  assert.equal(job.lines.filter((line) => /^machine free: 20 of 20 CPUs usable, 10% busy, 3 slots$/.test(line)).length, 1, job.lines.join("\n"));
});

test("Light mode on a free machine takes a slot beside another session's holder", { timeout: 60000 }, async (t) => {
  const f = sm.locks(t); sm.fakeOs(t, { usable: 20, total: 20, busy: 10 });
  f.put(); f.holder(2);
  const job = ask(t, f, { mode: "Light", heavySlots: 5 });
  const one = job.run();
  await waited(job, one);
  assert.equal(one.got, true, "the holder is another session's: its job does not stop this one");
});
