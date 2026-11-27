// Story #63 (docs/specs/test-quality.md): one run of a lane per machine (the lane lock in the per-user folder), no
// flaky retry, and the config/REPAIRS rules around both. The journeys start real `trickster check` runners in two
// worktrees with a fake lane script that holds until the test releases it; HOME/USERPROFILE point to a temp folder so
// no test touches the real lock folder. Every child is stopped in a cleanup that runs on failure too.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT, PIN, gitIn } = require("./helpers/project");
const { fixture, seed, count, put, command } = require("./helpers/lanes");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: one missing module fails its tests only
const CLI = path.join(ROOT, "bin", "trickster.js");
const LIMIT = 20000;

// The fake lane: counts its run, marks "started-<worktree>" next to the worktrees, then holds until "release" exists.
const GATE = `const fs = require("node:fs"); const path = require("node:path");
fs.appendFileSync(".trickster-count-A", "run\\n");
const dir = path.resolve("..");
fs.writeFileSync(path.join(dir, "started-" + path.basename(process.cwd())), "x");
const deadline = Date.now() + 30000;
(function poll() { if (fs.existsSync(path.join(dir, "release")) || Date.now() > deadline) return; setTimeout(poll, 50); })();
`;

async function until(check, what, ms = LIMIT) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`timed out waiting for ${what}`);
}

/** Two worktrees (wt, wt2) of one project with lane A holding until release(p); a private HOME for the lock folder */
function lockFixture(t, laneExtra = {}) {
  const lanes = ["A", "B"].map((name) => ({ name, command: command(`${name}.js`), files: [`${name}/**`], cache: true, ...(name === "A" ? laneExtra : {}) }));
  const p = fixture(t, { lanes });
  put(p.wt, "A.js", GATE);
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "gate lane");
  p.wt2 = path.join(p.dir, "wt two");
  p.git("worktree", "add", "-q", "-b", "feature/y", p.wt2, "feature/x");
  p.home = path.join(p.dir, "home é");
  fs.mkdirSync(p.home);
  // after-hooks run in registration order: the project's folder cleanup runs first, so a late release finds no folder
  p.release = () => { if (fs.existsSync(p.dir)) fs.writeFileSync(path.join(p.dir, "release"), "x"); };
  t.after(p.release); // a lane still holding never outlives its test
  seed(p);
  return p;
}

const lockFiles = (p) => {
  const dir = path.join(p.home, ".trickster", "locks");
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => /^lane-.*\.json$/.test(name)).map((name) => path.join(dir, name)) : [];
};
const readLock = (p) => { const [file, ...more] = lockFiles(p); assert.ok(file && !more.length, `exactly one lock file, got ${lockFiles(p).length}`); return { file, ...JSON.parse(fs.readFileSync(file, "utf8")) }; };
const markers = (p) => fs.readdirSync(p.dir).filter((name) => name.startsWith("started-"));
const env = (p) => ({ ...process.env, HOME: p.home, USERPROFILE: p.home });

/** `trickster check` in a worktree, not waited for: { out(), done (exit code), child } */
function start(t, p, cwd) {
  const child = spawn(process.execPath, [CLI, "check"], { cwd, env: env(p), shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let text = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { text += chunk; });
  const done = new Promise((resolve) => child.on("close", (code) => resolve(code)));
  t.after(() => { try { child.kill("SIGKILL"); } catch { /* already gone */ } });
  return { out: () => text, done, child };
}

/** In-process runLane with the private HOME */
function inProcessHome(t, p) {
  const saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  process.env.HOME = p.home; process.env.USERPROFILE = p.home;
  t.after(() => { for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
}

test("1. two runners of lane A start together: exactly one holds, the other prints the waiting line naming it, then runs; both green", { timeout: 60000 }, async (t) => {
  const p = lockFixture(t);
  put(p.wt, "A/input.txt", "two"); put(p.wt2, "A/input.txt", "three");
  const runners = [start(t, p, p.wt), start(t, p, p.wt2)];
  await until(() => runners.some((one) => /waiting for A/.test(one.out())), "a waiting line");
  const lock = readLock(p);
  assert.match(path.basename(lock.file), /^lane-[0-9a-f]+-A\.json$/);
  assert.deepEqual(Object.keys(lock).filter((key) => key !== "file").sort(), ["pid", "start", "startedAt", "worktree"]);
  assert.match(lock.worktree, /wt (one|two)/);
  const waiter = runners.find((one) => /waiting for A/.test(one.out()));
  assert.match(waiter.out(), new RegExp(`waiting for A \\(held by [^\\n]*wt (one|two)[^\\n]*, pid ${lock.pid}, since `));
  assert.equal(runners.filter((one) => /waiting for A/.test(one.out())).length, 1, "only one of the two waits");
  await until(() => markers(p).length >= 1, "the holder's lane marker");
  assert.equal(markers(p).length, 1, "only the holder runs the lane");
  p.release();
  assert.deepEqual(await Promise.all(runners.map((one) => one.done)), [0, 0]);
  assert.equal(markers(p).length, 2, "the waiter ran after the holder");
  assert.equal(lockFiles(p).length, 0, "no lock left");
});

test("2. the waiter reuses the holder's green result for the same files: one run in all", { timeout: 60000 }, async (t) => {
  const p = lockFixture(t);
  put(p.wt, "A/input.txt", "two"); put(p.wt2, "A/input.txt", "two");
  const holder = start(t, p, p.wt);
  await until(() => markers(p).length === 1, "the holder's lane to start");
  const waiter = start(t, p, p.wt2);
  await until(() => /waiting for A/.test(waiter.out()), "the waiting line");
  p.release();
  assert.deepEqual(await Promise.all([holder.done, waiter.done]), [0, 0]);
  assert.match(waiter.out(), /A: skipped cached/);
  assert.equal(count(p, "A") + (fs.existsSync(path.join(p.wt2, ".trickster-count-A")) ? 1 : 0), 1, "the lane ran once");
});

async function holderKilled(t) {
  const p = lockFixture(t);
  put(p.wt, "A/input.txt", "two"); put(p.wt2, "A/input.txt", "three");
  const holder = start(t, p, p.wt);
  await until(() => markers(p).length === 1, "the holder's lane to start");
  const lock = readLock(p);
  assert.equal(lock.pid, holder.child.pid, "the runner holds the lock");
  holder.child.kill("SIGKILL");
  await holder.done;
  p.release();
  return { p, lock };
}

test("3a. the holder is killed: the next runner removes the dead lock and runs", { timeout: 60000 }, async (t) => {
  const { p } = await holderKilled(t);
  assert.equal(lockFiles(p).length, 1, "a killed runner leaves its lock behind");
  const next = start(t, p, p.wt2);
  assert.equal(await next.done, 0, next.out());
  assert.doesNotMatch(next.out(), /waiting for/);
  assert.equal(fs.existsSync(path.join(p.wt2, ".trickster-count-A")), true, "the lane ran");
  assert.equal(lockFiles(p).length, 0);
});

test("3b. the holder's pid is reused by another process: the lock is dead, the next runner removes it and runs", { timeout: 60000 }, async (t) => {
  const { p, lock } = await holderKilled(t);
  const { file, ...held } = lock;
  fs.writeFileSync(file, JSON.stringify({ ...held, pid: process.pid, start: "another process, not the holder" }));
  const next = start(t, p, p.wt2);
  assert.equal(await next.done, 0, next.out());
  assert.doesNotMatch(next.out(), /waiting for/, "an alive pid with a different process start is not a holder");
  assert.equal(lockFiles(p).length, 0);
});

test("3c. a waiter polls a live holder, then the holder's pid is reused by a process with another start (lock file unchanged): the waiter frees the lock and runs", { timeout: 60000 }, async (t) => {
  const p = lockFixture(t);
  inProcessHome(t, p);
  const { acquireLane } = lib("lib", "artifacts.js");
  const starts = lib("lib", "process-start.js");
  const real = starts.processStart;
  t.after(() => { starts.processStart = real; });
  const idle = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { shell: false, windowsHide: true, stdio: "ignore" });
  t.after(() => { try { idle.kill("SIGKILL"); } catch { /* already gone */ } });
  const mine = await acquireLane("A", { root: p.wt, onWait: () => {} });
  const { file, ...held } = readLock(p);
  fs.writeFileSync(file, JSON.stringify({ ...held, pid: idle.pid, start: "holder's start" })); // the process is alive
  let current = "holder's start";
  starts.processStart = async () => current;
  let waits = 0;
  const waiter = acquireLane("A", { root: p.wt2, waitSeconds: 15, onWait: () => { waits += 1; } });
  await until(() => waits === 1, "the waiter to see a live holder");
  current = "another process's start"; // the pid is now reused; the lock file stays as it was
  const second = await waiter;
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).pid, process.pid, "the waiter took the lock");
  await second.release();
  await mine.release();
  assert.equal(lockFiles(p).length, 0);
});

// #280: under load the holder's start query (PowerShell on Windows) took 10 s or more, and the waiting line came only
// after it, so test 1 timed out waiting for it. The query is held unanswered here: the line must not wait for it.
test("3d. a waiter prints the waiting line for a live holder while the holder's start query is still unanswered", { timeout: 60000 }, async (t) => {
  const p = lockFixture(t);
  inProcessHome(t, p);
  const { acquireLane } = lib("lib", "artifacts.js");
  const starts = lib("lib", "process-start.js");
  const real = starts.processStart;
  t.after(() => { starts.processStart = real; });
  const idle = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { shell: false, windowsHide: true, stdio: "ignore" });
  t.after(() => { try { idle.kill("SIGKILL"); } catch { /* already gone */ } });
  const mine = await acquireLane("A", { root: p.wt, onWait: () => {} });
  const { file, ...held } = readLock(p);
  const own = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, JSON.stringify({ ...held, pid: idle.pid, start: "holder's start" })); // the process is alive
  let answer;
  const query = new Promise((resolve) => { answer = resolve; });
  t.after(() => answer(null));
  starts.processStart = () => query; // a loaded machine: the query has not answered yet
  const lines = [];
  const controller = new AbortController();
  t.after(() => controller.abort());
  const waiter = acquireLane("A", { root: p.wt2, waitSeconds: 30, onWait: (line) => lines.push(line), signal: controller.signal });
  waiter.catch(() => {}); // aborted in cleanup when the assertion fails
  await until(() => lines.length === 1, "the waiting line before the start query answers", 5000);
  assert.match(lines[0], new RegExp(`^waiting for A \\(held by [^\\n]*wt one[^\\n]*, pid ${idle.pid}, since `));
  answer("holder's start"); // the same process: still the holder
  fs.writeFileSync(file, own); // back to this process's own lock, for its release
  await mine.release();
  const second = await waiter;
  assert.equal(lines.length, 1, "one waiting line");
  await second.release();
  assert.equal(lockFiles(p).length, 0);
});

test("4. a lane past its own timeout is killed and the lock is released", { timeout: 60000 }, async (t) => {
  const p = lockFixture(t);
  inProcessHome(t, p);
  put(p.wt, "hang.js", "setInterval(() => {}, 1000);");
  const lane = { name: "A", command: command("hang.js"), timeoutMinutes: 0.03 };
  seed(p, [lane.command]);
  const run = lib("lanes", "runner.js").runLane(p.wt, lane, { trust: p.trust });
  await until(() => lockFiles(p).length === 1, "the lane's lock");
  const result = await run;
  assert.equal(result.reason, "timeout");
  assert.equal(lockFiles(p).length, 0, "the timeout kill released the lock");
});

test("5. a waiter past lockWaitSeconds is red naming the holder and leaves no lock of its own", { timeout: 60000 }, async (t) => {
  const p = lockFixture(t);
  inProcessHome(t, p);
  const { runLane } = lib("lanes", "runner.js");
  const lane = { name: "A", command: p.config.lanes[0].command };
  const first = runLane(p.wt, lane, { trust: p.trust });
  await until(() => lockFiles(p).length === 1, "the holder's lock");
  const before = readLock(p);
  const second = await runLane(p.wt2, { ...lane, lockWaitSeconds: 1 }, { trust: p.trust });
  assert.equal(second.status, "red");
  assert.match(`${second.reason} ${second.output}`, new RegExp(`held by [^\\n]*pid ${process.pid}`), "the holder is named");
  assert.deepEqual(readLock(p), before, "the holder's lock is untouched");
  assert.equal(fs.existsSync(path.join(p.wt2, ".trickster-count-A")), false, "the waiter never ran the lane");
  p.release();
  assert.equal((await first).status, "green");
  assert.equal(lockFiles(p).length, 0);
});

test("6. a lane with lock: false runs in both worktrees at once", { timeout: 60000 }, async (t) => {
  const p = lockFixture(t, { lock: false });
  put(p.wt, "A/input.txt", "two"); put(p.wt2, "A/input.txt", "three");
  const runners = [start(t, p, p.wt), start(t, p, p.wt2)];
  await until(() => markers(p).length === 2, "both lanes to run at once");
  assert.equal(lockFiles(p).length, 0, "no lock taken");
  p.release();
  assert.deepEqual(await Promise.all(runners.map((one) => one.done)), [0, 0], runners.map((one) => one.out()).join("\n"));
  assert.ok(runners.every((one) => !/waiting for A /.test(one.out()))); // lane B keeps its lock, so its waiting line is allowed
});

test("7. the checks page shows the waiting line (escaped) and an old two-attempt record, with no retry insight", () => {
  const { checksPage, runPage } = lib("dashboard", "checks.js");
  const waited = "waiting for unit (held by <b>wt one</b>, pid 12, since 2026-11-25T10:00:00.000Z)";
  const state = { now: Date.parse("2026-11-25T11:00:00.000Z"), config: { state: { retentionDays: 30 } },
    checks: [{ id: "1000-a", at: "2026-11-25T10:30:00.000Z", seconds: 5, red: false, lanes: [{ name: "unit", status: "green", seconds: 5, waited, attempts: [{}, {}] }] }] };
  const page = checksPage(state) + runPage(state, "1000-a");
  assert.match(page, /waiting for unit \(held by &lt;b&gt;wt one&lt;\/b&gt;, pid 12, since /);
  assert.doesNotMatch(page, /<b>wt one/);
  assert.match(page, /2 attempts/);
  assert.doesNotMatch(page, /data-insight="retried"/);
});

test("no retry: a lane red on its first run is red after one run, whatever its retry value", { timeout: 60000 }, async (t) => {
  const p = lockFixture(t);
  inProcessHome(t, p);
  put(p.wt, "once.js", "require('node:fs').appendFileSync('.trickster-count-once', 'run\\n'); process.exit(1);");
  const lane = { name: "once", command: command("once.js"), retry: 1 };
  seed(p, [lane.command]);
  const result = await lib("lanes", "runner.js").runLane(p.wt, lane, { trust: p.trust });
  assert.equal(result.status, "red");
  assert.equal(count(p, "once"), 1, "run once");
  assert.ok((result.attempts?.length ?? 1) <= 1);
});

// ---------- rules (unit)

const errorsOf = (lanes) => lib("lib", "config.js").validateConfig({ version: 1, trickster: PIN, lanes }).map(String);
const LANE = { name: "unit", command: "npm test", files: ["src/**"] };

test("config: lock is a boolean, lockWaitSeconds a positive number, retry is refused", () => {
  assert.deepEqual(errorsOf([{ ...LANE, lock: false, lockWaitSeconds: 60 }]), []);
  assert.match(errorsOf([{ ...LANE, lock: "no" }]).join("\n"), /lanes\[0\]\.lock/);
  for (const bad of [0, -5, "x"]) assert.match(errorsOf([{ ...LANE, lockWaitSeconds: bad }]).join("\n"), /lanes\[0\]\.lockWaitSeconds/, String(bad));
  assert.match(errorsOf([{ ...LANE, retry: 1 }]).join("\n"), /lanes\[0\]\.retry/);
  assert.match(errorsOf([{ ...LANE, retry: 0 }]).join("\n"), /lanes\[0\]\.retry/);
});

test("REPAIRS: lanes[].retry is dropped from every lane, noticed once, a second run changes nothing", () => {
  const { REPAIRS } = lib("lib", "migrations.js");
  const raw = { version: 1, trickster: PIN, lanes: [{ ...LANE, retry: 1 }, { ...LANE, name: "docs", retry: 0 }, { ...LANE, name: "lint" }] };
  const notices = REPAIRS.map((step) => step.notice?.(structuredClone(raw))).filter(Boolean).join("\n");
  assert.match(notices, /removed lanes\[\]\.retry from unit: a flaky test is fixed, never re-run/);
  assert.match(notices, /removed lanes\[\]\.retry from docs/);
  assert.doesNotMatch(notices, /from lint/);
  const fixed = REPAIRS.reduce((next, step) => (step.config ? step.config(next) : next), structuredClone(raw));
  assert.ok(fixed.lanes.every((lane) => !("retry" in lane)));
  assert.deepEqual(errorsOf(fixed.lanes), []);
  assert.deepEqual(REPAIRS.reduce((next, step) => (step.config ? step.config(next) : next), structuredClone(fixed)), fixed);
  assert.doesNotMatch(REPAIRS.map((step) => step.notice?.(fixed)).filter(Boolean).join("\n"), /retry/, "noticed once");
});
