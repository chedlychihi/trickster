// #438 Fix 9a (docs/specs/workflow-simplify-part3.md, "Fix 9a: heavy slots", Test plan 9a): config `heavySlots` (default 2, range
// 1-8) sets how many heavy jobs run at once, 1 in Light mode; the rest wait and the waiting line names every holder; a
// dead holder frees its slot; the merge gate takes a slot for its lanes. Holders are live idle children whose slot file is
// written into the project's private locks folder (TRICKSTER_LOCKS_DIR); the jobs under test are real `trickster check`
// and `trickster merge` processes. Choices of these tests (not fixed by the spec): the holder rows carry job and story
// only (no start), and a line naming a holder prints its `#<story>`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT, PIN } = require("./helpers/project");
const { fixture, seed, count, put } = require("./helpers/lanes");
const { gating } = require("./helpers/merge-gate");

const T = { timeout: 180000 };
const WAIT = /heavy.{0,12}slot/i;

async function until(check, what, ms = 60000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) { if (await check()) return; await new Promise((resolve) => setTimeout(resolve, 50)); }
  throw new Error(`timed out waiting for ${what}`);
}

/** a live process holding heavy-<n>.json in the project's locks folder; `stop()` ends it (the slot is then a dead holder's) */
function holder(t, n, story) {
  const idle = spawn(process.execPath, ["-e", "setTimeout(() => {}, 120000)"], { shell: false, windowsHide: true, stdio: "ignore" });
  const stop = () => { try { idle.kill("SIGKILL"); } catch { /* already gone */ } };
  t.after(stop);
  fs.mkdirSync(process.env.TRICKSTER_LOCKS_DIR, { recursive: true });
  fs.writeFileSync(path.join(process.env.TRICKSTER_LOCKS_DIR, `heavy-${n}.json`), JSON.stringify({ pid: idle.pid, job: "codex-run", story, startedAt: "2026-12-02T10:00:00.000Z" }));
  return { stop, pid: idle.pid };
}

/** `trickster <args>` in `cwd` with its output kept; stopped in cleanup */
function start(t, cwd, args, env = process.env) {
  const child = spawn(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd, env, shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  const job = { output: "", code: null };
  child.stdout.on("data", (data) => { job.output += data; }); child.stderr.on("data", (data) => { job.output += data; });
  job.done = new Promise((resolve) => child.on("close", (code) => { job.code = code; resolve(job); }));
  return job;
}

/** a project whose bare check has one lane to run (A), the mode set for this clone */
function checking(t, mode, extra) {
  const p = fixture(t, extra);
  seed(p);
  p.git("config", "trickster.mode", mode);
  put(p.wt, "A/input.txt", "two");
  return p;
}

test("heavySlots 1 in Normal mode: a bare check waits behind one holder, then runs its lane", T, async (t) => {
  const p = checking(t, "normal", { heavySlots: 1 });
  const first = holder(t, 1, 11);
  const job = start(t, p.wt, ["check"]);
  await until(() => WAIT.test(job.output) || job.code !== null, "the waiting line");
  assert.match(job.output, WAIT, job.output);
  assert.equal(count(p, "A"), 0, "no lane runs while the only slot is held");
  first.stop();
  await job.done;
  assert.equal(job.code, 0, job.output);
  assert.equal(count(p, "A"), 1, "the lane ran once the slot was free");
});

test("heavySlots 3 in Normal mode: a bare check runs at once beside two holders", T, async (t) => {
  const p = checking(t, "normal", { heavySlots: 3 });
  holder(t, 1, 11); holder(t, 2, 12);
  const job = await start(t, p.wt, ["check"]).done;
  assert.equal(job.code, 0, job.output);
  assert.doesNotMatch(job.output, WAIT, "a third slot was free");
  assert.equal(count(p, "A"), 1);
});

test("default heavySlots (2): with both slots held a third job waits, and its waiting line names every holder", T, async (t) => {
  const saved = process.env.TRICKSTER_LOCKS_DIR;
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é slots "));
  process.env.TRICKSTER_LOCKS_DIR = folder;
  const { acquireHeavy } = require(path.join(ROOT, "scripts", "lib", "heavy-slot.js"));
  const held = [];
  t.after(async () => {
    for (const slot of held) { try { await slot.release(); } catch { /* released already */ } }
    if (saved === undefined) delete process.env.TRICKSTER_LOCKS_DIR; else process.env.TRICKSTER_LOCKS_DIR = saved;
    try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ }
  });
  held.push(await acquireHeavy({ mode: "Normal", job: "codex-run", story: 63, onWait: () => {} }));
  held.push(await acquireHeavy({ mode: "Normal", job: "codex-collect", story: 64, onWait: () => {} }));
  const lines = [];
  const third = acquireHeavy({ mode: "Normal", job: "ship-check", story: 65, onWait: (line) => lines.push(line) });
  t.after(async () => { try { await (await third).release(); } catch { /* never got it */ } });
  await until(() => lines.length > 0, "the waiting line", 20000);
  assert.match(lines[0], /#63\b/, lines[0]);
  assert.match(lines[0], /#64\b/, lines[0]);
  await held[0].release();
  await (await third).release();
});

test("Light mode runs one heavy job at a time even with heavySlots 3", T, async (t) => {
  const p = checking(t, "light", { heavySlots: 3 });
  const first = holder(t, 1, 11);
  const job = start(t, p.wt, ["check"]);
  await until(() => WAIT.test(job.output) || job.code !== null, "the waiting line");
  assert.match(job.output, WAIT, job.output);
  assert.equal(count(p, "A"), 0);
  first.stop();
  await job.done;
  assert.equal(job.code, 0, job.output);
});

test("with one of two holders killed, the waiting check takes its slot and runs while the other still holds", T, async (t) => {
  const p = checking(t, "normal");
  const first = holder(t, 1, 11); holder(t, 2, 12);
  const job = start(t, p.wt, ["check"]);
  await until(() => WAIT.test(job.output) || job.code !== null, "the waiting line");
  assert.equal(count(p, "A"), 0, "both slots held: nothing ran");
  first.stop();
  await job.done;
  assert.equal(job.code, 0, job.output);
  assert.equal(count(p, "A"), 1, "the dead holder's slot was taken");
});

test("the merge gate waits for a heavy slot before it runs its lanes", T, async (t) => {
  const p = gating(t, { heavySlots: 1 });
  p.git("config", "trickster.mode", "normal");
  p.commit("A/input.txt", "two"); p.publish();
  const first = holder(t, 1, 11);
  const job = start(t, p.wt, ["merge", "1"], p.env);
  await until(() => WAIT.test(job.output) || job.code !== null, "the waiting line");
  assert.match(job.output, WAIT, job.output);
  assert.deepEqual(p.ran(), [], "no gate lane ran while the slot was held");
  first.stop();
  await job.done;
  assert.equal(job.code, 0, job.output);
  assert.deepEqual(p.ran(), ["A"], "the gate ran its lane after the slot was free");
});

test("config: heavySlots 1 and 8 are valid, 0 and 9 and a non-integer are refused naming the key and its range", () => {
  const { validateConfig } = require(path.join(ROOT, "scripts", "lib", "config.js"));
  const errors = (value) => validateConfig({ version: 1, trickster: PIN, heavySlots: value });
  assert.deepEqual(errors(1), []);
  assert.deepEqual(errors(8), []);
  for (const bad of [0, 9, 2.5, "2"]) assert.ok(errors(bad).some((line) => /heavySlots/.test(line) && /\b1\b.*\b8\b/.test(line)), `${JSON.stringify(bad)}: ${errors(bad)}`);
});

test("format 8 adds heavySlots with its default 2 to a config that has none", () => {
  const { MIGRATIONS } = require(path.join(ROOT, "scripts", "lib", "migrations.js"));
  const step = MIGRATIONS.find((one) => one.to === 8);
  assert.equal(step.config({ version: 7, trickster: PIN, lanes: [] }).heavySlots, 2);
});
