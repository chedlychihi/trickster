// #377 switch must part C, the setup check at session start (docs/specs/switch-part-c.md, Spec values 2, Test plan
// "Setup check"): the welcome hook waits at most its budget for the check, a slower one finishes in the background and
// its lines show once, at the next prompt, only to a session in the same checkout, as a systemMessage.
// Interfaces the spec fixes (scripts/hooks/setup-check.js): noticeLines({ checks, tools }) -> [line];
// startSetupCheck({ root, state, mode, budgetMs, timeoutMs, check }) -> { lines } | { background: true } | { skipped: true };
// takeSetupLines(state, top) -> [line] | null; welcome.js worstCaseMs(env) <= 14000.
// The fake checks below are node scripts: they print `{ checks, tools }` like `trickster doctor --setup --json`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, ROOT, killIfOurs } = require("../helpers/project");
const { scaled } = require("../../scripts/lib/load-factor");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const setupCheck = () => lib("hooks", "setup-check.js");
const FAIL = { checks: [{ level: "ok", text: "node 22" }, { level: "fail", text: "core.hooksPath does not run the git safety hooks" }], tools: [] };

async function until(check, ms = scaled(20000), why = "condition") {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 50))) if (check()) return;
  throw new Error(`timed out waiting for ${why}`);
}

// "Stopped" = the file's content (a heartbeat the live process rewrites) stays unchanged for 1.5 s; a pid alone can be reused
async function stopped(file, ms, why) {
  let last = null, since = Date.now();
  await until(() => { let now = null; try { now = fs.readFileSync(file, "utf8"); } catch { /* not written yet */ } if (now !== last) { last = now; since = Date.now(); return false; } return last !== null && Date.now() - since >= 1500; }, ms, why);
}

/**
 * A temp project, its state folder and a fake check script; `waitFor`: a file the check waits for; `hang`: never ends;
 * `tree`: it also starts a hanging child of its own (as a hung git), whose pid goes to `childFile`
 */
function setup(t, { waitFor = null, hang = false, tree = false } = {}) {
  let p;
  const pidIn = (file) => { try { return Number(fs.readFileSync(file, "utf8")); } catch { return null; } }; // never started
  // before project(): t.after runs in order, so the folder is still there for the sweep
  t.after(() => { try { killIfOurs([pidIn(pidFile), pidIn(childFile)], p.dir); } catch { /* setup failed before its files were named */ } });
  p = project(t);
  const state = path.join(p.main, ".trickster");
  fs.mkdirSync(state, { recursive: true });
  const starts = path.join(p.dir, "starts.txt");
  const pidFile = path.join(p.dir, "check.pid");
  const childFile = path.join(p.dir, "check child.pid");
  const script = path.join(p.dir, "fake check.js");
  const beatFile = path.join(p.dir, "check.beat");
  const childBeatFile = path.join(p.dir, "check child.beat");
  const childCode = `const f = ${JSON.stringify(childBeatFile)}, fs = require("fs"); const b = () => fs.writeFileSync(f, String(Date.now())); b(); setInterval(b, 100);`;
  fs.writeFileSync(script, `const fs = require("fs");
fs.appendFileSync(${JSON.stringify(starts)}, "start\\n");
fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));
${tree ? `fs.writeFileSync(${JSON.stringify(childFile)}, String(require("child_process").spawn(process.execPath, ["-e", ${JSON.stringify(childCode)}, ${JSON.stringify(p.dir)}], { stdio: "ignore", windowsHide: true }).pid));` : ""}
const done = () => process.stdout.write(${JSON.stringify(JSON.stringify(FAIL))});
${hang ? `const beat = () => fs.writeFileSync(${JSON.stringify(beatFile)}, String(Date.now())); beat(); setInterval(beat, 100);` : waitFor ? `const timer = setInterval(() => { if (fs.existsSync(${JSON.stringify(waitFor)})) { clearInterval(timer); done(); } }, 50);` : "done();"}
`);
  const startCount = () => { try { return fs.readFileSync(starts, "utf8").split("\n").filter(Boolean).length; } catch { return 0; } };
  return { p, state, check: [process.execPath, script], starts, pidFile, childFile, beatFile, childBeatFile, startCount, result: path.join(state, "setup-check.json") };
}

test("setup notice: one capped line per problem, controls removed, and a missing tool with its install labelled", () => {
  const long = `bad\n\u001b[31mvalue\r ${"x".repeat(400)}`;
  const lines = setupCheck().noticeLines({ checks: [{ level: "ok", text: "fine" }, { level: "fail", text: long }, { level: "warn", text: "gh not found" }],
    tools: [{ name: "rtk", install: "winget install rtk-ai.rtk", installed: false }, { name: "graphify", installed: true }] });
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^Setup: 2 to fix: bad/);
  assert.ok(lines[0].length <= 300 && !/[\u0000-\u001f\u007f]/.test(lines[0]), JSON.stringify(lines[0]));
  assert.equal(lines[1], "Missing tool rtk: you run winget install rtk-ai.rtk; trickster never runs it");
  assert.deepEqual(setupCheck().noticeLines({ checks: [{ level: "ok", text: "fine" }], tools: [{ name: "rtk", installed: true }] }), []);
});

test("setup notice: a missing tool without an install command is still named (ruling D1)", () => {
  assert.deepEqual(setupCheck().noticeLines({ checks: [], tools: [{ name: "graphify", installed: false }] }), ["Missing tool graphify"]);
});

test("setup check: a check done within the budget gives its lines to the welcome itself", async (t) => {
  const s = setup(t);
  const done = await setupCheck().startSetupCheck({ root: s.p.main, state: s.state, mode: "Normal", budgetMs: scaled(120000), timeoutMs: scaled(240000), check: s.check }); // the wait ends when the check does: the budget only bounds a check that never comes, so a slow start under load is no failure
  assert.deepEqual(done.lines, [`Setup: 1 to fix: ${FAIL.checks[1].text} (trickster doctor --setup)`]);
  assert.equal(setupCheck().takeSetupLines(s.state, s.p.main), null, "shown once: nothing left for the next prompt");
});

test("setup check: past the budget it goes on in the background and its lines show once", async (t) => {
  const goDir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "trk go "));
  t.after(() => { try { fs.rmSync(goDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* left in temp */ } });
  const go = path.join(goDir, "go");
  const s = setup(t, { waitFor: go });
  const done = await setupCheck().startSetupCheck({ root: s.p.main, state: s.state, mode: "Normal", budgetMs: 200, timeoutMs: scaled(30000), check: s.check });
  assert.deepEqual(done, { background: true });
  await until(() => s.startCount() === 1, undefined, "the check to start");
  fs.writeFileSync(go, "");
  await until(() => fs.existsSync(s.result), undefined, "the background result");
  assert.deepEqual(setupCheck().takeSetupLines(s.state, s.p.main), [`Setup: 1 to fix: ${FAIL.checks[1].text} (trickster doctor --setup)`]);
  assert.equal(setupCheck().takeSetupLines(s.state, s.p.main), null, "a third prompt shows nothing");
});

test("setup check: a session in another checkout never sees the line; the same checkout does", (t) => {
  const s = setup(t);
  fs.writeFileSync(s.result, JSON.stringify({ top: s.p.main, lines: ["Setup: 1 to fix: x (trickster doctor --setup)"], at: new Date().toISOString() }));
  assert.equal(setupCheck().takeSetupLines(s.state, s.p.wt), null);
  assert.ok(fs.existsSync(s.result), "kept for its own checkout");
  assert.deepEqual(setupCheck().takeSetupLines(s.state, s.p.main), ["Setup: 1 to fix: x (trickster doctor --setup)"]);
});

test("setup check: the next prompt's hook shows it as a systemMessage, never in Claude's context", (t) => {
  const s = setup(t);
  const line = "Missing tool rtk: you run winget install rtk-ai.rtk; trickster never runs it";
  fs.writeFileSync(s.result, JSON.stringify({ top: s.p.main, lines: [line], at: new Date().toISOString() }));
  const prompt = () => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "guided-collab.js")], { cwd: s.p.main, encoding: "utf8", windowsHide: true, timeout: 60000,
    input: JSON.stringify({ prompt: "hello", cwd: s.p.main, session_id: "s1" }), env: { ...process.env, CLAUDE_PROJECT_DIR: s.p.main } });
  const first = prompt();
  const out = JSON.parse(first.stdout || "{}");
  assert.equal(out.systemMessage, line, first.stdout);
  assert.ok(!String(out.hookSpecificOutput?.additionalContext || "").includes("winget"), "never in additionalContext");
  assert.ok(!String(prompt().stdout).includes(line), "shown once");
});

test("setup check: two sessions starting at once run one check", async (t) => {
  const goDir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "trk go "));
  t.after(() => { try { fs.rmSync(goDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* left in temp */ } });
  const go = path.join(goDir, "go");
  const s = setup(t, { waitFor: go });
  const start = () => setupCheck().startSetupCheck({ root: s.p.main, state: s.state, mode: "Normal", budgetMs: 200, timeoutMs: scaled(30000), check: s.check });
  await Promise.all([start(), start()]);
  await until(() => s.startCount() >= 1, undefined, "a check to start");
  fs.writeFileSync(go, "");
  await until(() => fs.existsSync(s.result), undefined, "the result");
  assert.equal(s.startCount(), 1);
});

test("setup check: a hanging check is stopped at its timeout, by its pid, and leaves no line", async (t) => {
  const s = setup(t, { hang: true });
  // the runner's timeout counts from the spawn, node's own boot included: on a loaded machine 3 s killed the check before
  // it wrote its pid (#735), so the timeout is long next to a slow process start and each wait is on the file itself
  const done = await setupCheck().startSetupCheck({ root: s.p.main, state: s.state, mode: "Normal", budgetMs: 200, timeoutMs: scaled(10000), check: s.check });
  assert.deepEqual(done, { background: true });
  await until(() => fs.existsSync(s.pidFile) && fs.readFileSync(s.pidFile, "utf8").trim() !== "", scaled(30000), "the check to start");
  await stopped(s.beatFile, scaled(60000), "the hanging check to be stopped");
  assert.equal(setupCheck().takeSetupLines(s.state, s.p.main), null);
});

// Windows: libuv puts a node check's own (non-detached) children in a kill-on-close job, so they go with it
test("setup check: at its timeout the check's own children are stopped too (security F2)", async (t) => {
  const s = setup(t, { hang: true, tree: true });
  // the timeout is long next to a loaded machine's process start, and each wait is on the child itself: it starts, is alive
  // (so the stop below is the timeout's work, not a child that never ran), then ends with the check
  await setupCheck().startSetupCheck({ root: s.p.main, state: s.state, mode: "Normal", budgetMs: 200, timeoutMs: scaled(10000), check: s.check });
  await until(() => fs.existsSync(s.childFile) && fs.readFileSync(s.childFile, "utf8").trim() !== "", scaled(30000), "the check's child to start");
  await stopped(s.beatFile, scaled(60000), "the hanging check to be stopped");
  await stopped(s.childBeatFile, scaled(60000), "the check's child to be stopped with it");
});

// #259 (docs/specs/dashboard-session-start.md, value 1): Away still starts the runner, but only for the dashboard; with no
// dashboard to start (`ensure: null`) nothing runs, and the setup check never runs in Away (test/unit/dashboard-start-runner.test.js)
test("setup check: Away runs no setup check, and with no dashboard to start nothing at all", { timeout: 60000 }, async (t) => {
  const s = setup(t);
  const done = await setupCheck().startSetupCheck({ root: s.p.main, state: s.state, mode: "Away", budgetMs: 200, timeoutMs: scaled(3000), check: s.check, ensure: null });
  assert.deepEqual(done, { skipped: true });
  assert.deepEqual([s.startCount(), fs.existsSync(s.result)], [0, false]);
});

test("welcome: the worst case (identity probes, orchestrate, the 1 s setup budget) fits 14 s at any load", () => {
  const { worstCaseMs } = lib("hooks", "welcome.js");
  for (const factor of ["1", "3", "10"]) {
    const ms = worstCaseMs({ TRICKSTER_LOAD_FACTOR: factor });
    assert.ok(Number.isFinite(ms) && ms >= 1000 && ms <= 14000, `factor ${factor}: ${ms} ms`);
  }
});
