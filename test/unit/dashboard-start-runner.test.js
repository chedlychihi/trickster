// #259 (docs/specs/dashboard-session-start.md, Spec values 1 to 5; Test plan "session-starts-dashboard" in Away,
// "session-start-fails", "session-starts-one", "session-start-off"): the setup runner also runs the pinned
// `trickster dashboard --ensure`, after its setup check, and a failed start shows one line at the next prompt.
// Interfaces the spec leaves to these tests (scripts/hooks/setup-check.js, scripts/hooks/setup-runner.js):
//   ensureCommand({ root, env }) -> argv | null: [node, <pinned copy>/bin/trickster.js, "dashboard", "--ensure"]; null with `CI` set,
//     the dashboardStart switch off, or no verified pinned copy (the welcome hook passes no argv: this is its default)
//   startSetupCheck({ ..., ensure, ensureTimeoutMs }): `ensure` an argv or null (default: ensureCommand), run by the runner after the
//     setup check (Away: instead of it, and startSetupCheck then still answers { skipped: true }); `ensureTimeoutMs` default 120000
//   a non-zero exit adds the last output line (stdout or stderr) to <state>/setup-check.json's lines, behind any waiting line;
//   a timeout adds `Dashboard not started: no answer in <n> s`; the runner holds <state>/setup-check.lock until ensure ended.
// The fake check and the fake ensure are node scripts; every child is stopped by its pid or the folder sweep.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project, saveCopy, dashboardStartOff, killIfOurs, ROOT } = require("../helpers/project");
const { scaled } = require("../../scripts/lib/load-factor");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const setupCheck = () => lib("hooks", "setup-check.js");
const real = (file) => fs.realpathSync.native(file).toLowerCase();
const SETUP_LINE = "Setup: 1 to fix: core.hooksPath does not run the git safety hooks (trickster doctor --setup)";
const FAIL = { checks: [{ level: "fail", text: "core.hooksPath does not run the git safety hooks" }], tools: [] };

async function until(check, ms = scaled(20000), why = "condition") {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 50))) if (check()) return;
  throw new Error(`timed out waiting for ${why}`);
}
// "Stopped" = the file's content (a heartbeat the live process rewrites) stays unchanged for 1.5 s; a pid alone can be reused
async function stopped(file, ms, why) {
  let last = null, since = Date.now();
  await until(() => { let now = null; try { now = fs.readFileSync(file, "utf8"); } catch { /* not written yet */ } if (now !== last) { last = now; since = Date.now(); return false; } return last !== null && Date.now() - since >= 1500; }, ms, why);
}

// ---------- the switch and the command

test("switch dashboardStart: a per-clone on|off row, on by default", { timeout: 120000 }, (t) => {
  const p = project(t);
  const switches = lib("lib", "switches.js");
  const row = switches.SWITCHES.find((one) => one.name === "dashboardStart");
  assert.ok(row, "the table has a dashboardStart row");
  assert.deepEqual([row.type, row.default, row.owner], ["onoff", "on", true]);
  assert.equal(switches.get(p.main, "dashboardStart").value, "on");
  assert.equal(switches.parseValue(row, "off"), "off");
  assert.ok(switches.list(p.main, {}).includes("dashboardStart: on (default on)"));
  dashboardStartOff(p.main);
  assert.equal(switches.get(p.main, "dashboardStart").value, "off");
});

const ensureCommand = (args) => {
  assert.equal(typeof setupCheck().ensureCommand, "function", "setup-check.js exports ensureCommand");
  return setupCheck().ensureCommand(args);
};

test("ensureCommand: a verified pinned copy gives its own `dashboard --ensure`", { timeout: 120000 }, (t) => {
  const p = project(t);
  const copy = saveCopy(p.main);
  const argv = ensureCommand({ root: p.main, env: {} });
  assert.ok(Array.isArray(argv), JSON.stringify(argv));
  assert.equal(argv[0], process.execPath);
  assert.equal(real(argv[1]), real(path.join(copy, "bin", "trickster.js")), "the pinned copy's CLI, never this checkout's");
  assert.deepEqual(argv.slice(2), ["dashboard", "--ensure"]);
});

test("ensureCommand: nothing with CI set", { timeout: 120000 }, (t) => {
  const p = project(t);
  saveCopy(p.main);
  assert.equal(ensureCommand({ root: p.main, env: { CI: "true" } }), null);
});

test("ensureCommand: nothing with the switch off", { timeout: 120000 }, (t) => {
  const p = project(t);
  saveCopy(p.main);
  dashboardStartOff(p.main);
  assert.equal(ensureCommand({ root: p.main, env: {} }), null);
});

test("ensureCommand: nothing without a pinned copy, or with one that fails its SHA check", { timeout: 120000 }, (t) => {
  const none = project(t);
  assert.equal(ensureCommand({ root: none.main, env: {} }), null, "no copy");
  const broken = project(t);
  const copy = saveCopy(broken.main);
  fs.appendFileSync(path.join(copy, "package.json"), "\n");
  assert.equal(ensureCommand({ root: broken.main, env: {} }), null, "changed after its SHA was saved");
});

// ---------- the runner

/** A temp project with a fake check and a fake ensure; `ensure(options)` is the argv of one fake run */
function rig(t, { hang = false } = {}) {
  let p;
  const pidIn = (file) => { try { return Number(fs.readFileSync(file, "utf8")); } catch { return null; } };
  // before project(): t.after runs in order, so the folder is still there for the sweep
  t.after(() => { try { killIfOurs([pidIn(path.join(p.dir, "ensure.pid")), pidIn(path.join(p.dir, "check.pid"))], p.dir); } catch { /* setup failed early */ } });
  p = project(t);
  const state = path.join(p.main, ".trickster");
  fs.mkdirSync(state, { recursive: true });
  const f = (name) => path.join(p.dir, name);
  const check = path.join(p.dir, "fake check.js");
  fs.writeFileSync(check, `const fs = require("fs");
fs.appendFileSync(${JSON.stringify(f("check.starts"))}, "x");
fs.writeFileSync(${JSON.stringify(f("check.pid"))}, String(process.pid));
${hang ? "setInterval(() => {}, 100);" : `process.stdout.write(${JSON.stringify(JSON.stringify(FAIL))});`}
`);
  const script = path.join(p.dir, "fake ensure.js");
  // options: { out, err, exit, hang, waitFor }; it notes whether the setup lines were already written when it started
  fs.writeFileSync(script, `const fs = require("fs"); const o = JSON.parse(process.argv[2]);
fs.appendFileSync(${JSON.stringify(f("ensure.starts"))}, "x");
fs.writeFileSync(${JSON.stringify(f("ensure.pid"))}, String(process.pid));
fs.writeFileSync(${JSON.stringify(f("ensure.saw"))}, fs.existsSync(${JSON.stringify(path.join(state, "setup-check.json"))}) ? "lines" : "none");
setTimeout(() => process.exit(3), 180000); // a leak ends by itself
const done = () => { if (o.out) process.stdout.write(o.out); if (o.err) process.stderr.write(o.err); process.exit(o.exit || 0); };
if (o.hang) setInterval(() => fs.writeFileSync(${JSON.stringify(f("ensure.beat"))}, String(Date.now())), 100);
else if (o.waitFor) { const timer = setInterval(() => { if (fs.existsSync(o.waitFor)) { clearInterval(timer); done(); } }, 50); } else done();
`);
  const count = (name) => { try { return fs.readFileSync(f(name), "utf8").length; } catch { return 0; } };
  return {
    p, state, check: [process.execPath, check], go: f("go"), beat: f("ensure.beat"),
    ensure: (options = {}) => [process.execPath, script, JSON.stringify(options)],
    ensureStarts: () => count("ensure.starts"), checkStarts: () => count("check.starts"),
    saw: () => { try { return fs.readFileSync(f("ensure.saw"), "utf8"); } catch { return null; } },
    result: path.join(state, "setup-check.json"), lock: path.join(state, "setup-check.lock"),
    // the runner holds the lock until its last job ended; startSetupCheck wrote it before it answered
    finished: () => until(() => !fs.existsSync(path.join(state, "setup-check.lock")), scaled(90000), "the runner to finish"),
    start: (more) => setupCheck().startSetupCheck({ root: p.main, state, mode: "Normal", budgetMs: 0, timeoutMs: scaled(30000), check: [process.execPath, check], ensureTimeoutMs: scaled(60000), ...more }),
    take: () => setupCheck().takeSetupLines(state, p.main),
  };
}

test("session start in Away: the dashboard start runs, the setup check does not", { timeout: 120000 }, async (t) => {
  const s = rig(t);
  const done = await s.start({ mode: "Away", ensure: s.ensure({ out: "Dashboard: http://127.0.0.1:1\n" }) });
  assert.deepEqual(done, { skipped: true });
  await s.finished();
  assert.deepEqual([s.ensureStarts(), s.checkStarts(), fs.existsSync(s.result)], [1, 0, false]);
});

test("session start: the dashboard start runs after the setup lines are written, and a start that works adds no line", { timeout: 120000 }, async (t) => {
  const s = rig(t);
  await s.start({ ensure: s.ensure({ out: "Dashboard: http://127.0.0.1:1\n" }) });
  await s.finished();
  assert.equal(s.ensureStarts(), 1);
  assert.equal(s.saw(), "lines", "the setup check's lines were on disk before ensure started");
  assert.deepEqual(s.take(), [SETUP_LINE]);
});

test("session start: the dashboard start runs whatever the setup check's result, a check that timed out too", { timeout: 120000 }, async (t) => {
  const s = rig(t, { hang: true });
  await s.start({ timeoutMs: scaled(10000), ensure: s.ensure() });
  await s.finished();
  assert.equal(s.ensureStarts(), 1);
  assert.equal(s.take(), null, "a timed-out check leaves no line, a good start none either");
});

test("session start fails: the last output line shows once, behind the waiting setup line", { timeout: 120000 }, async (t) => {
  const s = rig(t);
  await s.start({ ensure: s.ensure({ exit: 1, out: "starting\nDashboard not started: port 7777 is taken by another program\n" }) });
  await s.finished();
  assert.deepEqual(s.take(), [SETUP_LINE, "Dashboard not started: port 7777 is taken by another program"]);
  assert.equal(s.take(), null, "shown once");
});

test("session start fails in Away: a line only on stderr is shown, behind a line not shown yet", { timeout: 120000 }, async (t) => {
  const s = rig(t);
  fs.writeFileSync(s.result, JSON.stringify({ top: s.p.main, lines: ["Setup: 1 to fix: earlier (trickster doctor --setup)"], at: new Date().toISOString() }));
  await s.start({ mode: "Away", ensure: s.ensure({ exit: 1, err: "boom: no pinned copy\n" }) });
  await s.finished();
  assert.deepEqual(s.take(), ["Setup: 1 to fix: earlier (trickster doctor --setup)", "boom: no pinned copy"]);
});

test("session start: a dashboard start with no answer is stopped at its timeout, by its pid, and says so", { timeout: 120000 }, async (t) => {
  const s = rig(t);
  await s.start({ mode: "Away", ensureTimeoutMs: scaled(10000), ensure: s.ensure({ hang: true }) });
  await until(() => s.ensureStarts() === 1, scaled(30000), "ensure to start");
  await stopped(s.beat, scaled(60000), "the hanging ensure to be stopped");
  await s.finished();
  const lines = s.take() || [];
  assert.equal(lines.length, 1, JSON.stringify(lines));
  assert.match(lines[0], /^Dashboard not started: no answer in \d+ s$/);
});

test("session start: the hook's answer does not wait for a slow dashboard start, which still runs once", { timeout: 120000 }, async (t) => {
  const s = rig(t);
  // the budget only bounds a check that never comes: the answer is the setup line, with ensure still waiting for its file
  const done = await s.start({ budgetMs: scaled(20000), ensure: s.ensure({ waitFor: s.go }) });
  assert.deepEqual(done.lines, [SETUP_LINE], JSON.stringify(done));
  fs.writeFileSync(s.go, "");
  await s.finished();
  assert.equal(s.ensureStarts(), 1);
});

test("two sessions at once: one dashboard start, no failure line", { timeout: 120000 }, async (t) => {
  const s = rig(t);
  const answers = await Promise.all([1, 2].map(() => s.start({ budgetMs: 200, ensure: s.ensure({ waitFor: s.go }) })));
  await until(() => s.ensureStarts() === 1, scaled(30000), "the one ensure to start");
  fs.writeFileSync(s.go, "");
  await s.finished();
  const shown = [...answers.flatMap((one) => one.lines || []), ...(s.take() || [])];
  assert.equal(s.ensureStarts(), 1, "the second session found the runner");
  assert.deepEqual(shown.filter((line) => /Dashboard not started/.test(line)), []);
});

test("session start with no dashboard to start (CI, the switch off, no pinned copy): no run and no line", { timeout: 120000 }, async (t) => {
  const s = rig(t);
  await s.start({ mode: "Away", ensure: null });
  const normal = await s.start({ ensure: null, budgetMs: scaled(20000) });
  assert.deepEqual(normal.lines, [SETUP_LINE], "the setup check alone, as today");
  await s.finished();
  assert.equal(s.ensureStarts(), 0);
});

// #926: the hook names the runner's pid in the lock after it started it, so on a busy PC that write can land after the runner's own
const late = (lock, pid) => `require("node:fs").writeFileSync(${JSON.stringify(lock)}, JSON.stringify({ pid: ${pid}, startedAt: new Date().toISOString() })); console.log("{}");`;
for (const [name, pid, stays] of [["the hook's late write of this runner's pid: the lock still goes", "process.ppid", false], ["another session's lock: it stays", process.pid, true]]) {
  test(`setup runner: ${name}`, { timeout: 120000 }, (t) => {
    const p = project(t);
    const state = path.join(p.main, ".trickster"), lock = path.join(state, "setup-check.lock");
    fs.mkdirSync(state, { recursive: true });
    const job = { state, top: p.main, timeoutMs: scaled(60000), check: [process.execPath, "-e", late(lock, pid)], ensure: null, ensureTimeoutMs: 1000 };
    const ran = require("node:child_process").spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "setup-runner.js"), JSON.stringify(job)], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: scaled(100000) });
    assert.equal(ran.status, 0, ran.stderr);
    assert.ok(fs.existsSync(path.join(state, "setup-check.json")), "the check ran");
    assert.equal(fs.existsSync(lock), stays);
  });
}

// #926 value 4: the hook names the runner's pid in the lock only while the lock still holds the hook's own. A fake `spawn` changes
// the lock before it returns, so each order is exact (no timing); no real child starts.
const NEVER = 2147483000; // a pid no process has
const RUNNER_TEXT = JSON.stringify({ pid: NEVER, startedAt: "2020-01-01T00:00:00.000Z", start: "the runner" });
for (const [name, change, expected] of [
  ["the lock still holds the hook's own: it names the runner", () => {}, (text) => assert.equal(JSON.parse(text).pid, NEVER)],
  ["the check is done and has removed the lock: nothing comes back", (lock) => fs.rmSync(lock), (text) => assert.equal(text, null)],
  ["the check has written its own text: the hook leaves it as it is", (lock) => fs.writeFileSync(lock, RUNNER_TEXT), (text) => assert.equal(text, RUNNER_TEXT)],
]) {
  test(`setup hook: ${name}`, { timeout: 120000 }, async (t) => {
    const p = project(t);
    const state = path.join(p.main, ".trickster"), lock = path.join(state, "setup-check.lock");
    const cp = require("node:child_process"), spawn = cp.spawn, file = path.join(ROOT, "scripts", "hooks", "setup-check.js");
    t.after(() => { cp.spawn = spawn; delete require.cache[file]; });
    cp.spawn = () => {
      change(lock);
      return Object.assign(new (require("node:events"))(), { pid: NEVER, unref() {} });
    };
    delete require.cache[file];
    await require(file).startSetupCheck({ root: p.main, state, mode: "Normal", budgetMs: 0, check: [process.execPath, "-e", ""], ensure: null });
    expected(fs.existsSync(lock) ? fs.readFileSync(lock, "utf8") : null);
  });
}
