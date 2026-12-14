// #259 (docs/specs/dashboard-session-start.md, Spec values 1, 4, 5; Test plan "session-starts-dashboard",
// "session-starts-one", "session-start-off"): the real welcome hook of a project with a verified pinned copy starts the
// pinned `trickster dashboard --ensure` through its detached setup runner, for every session source; two hooks at once
// leave one dashboard and no failure line; the switch off or `CI` set start nothing. The runner's own rules (Away, the
// failure line, the timeout) are in test/unit/dashboard-start-runner.test.js with fake scripts.
// Every dashboard a test starts is on a free port (never 7777) and is stopped by its pid, or by the folder sweep, after
// the runner is quiet (a start that comes late must not outlive the test).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { project, minimalConfig, saveCopy, dashboardStartOff, killIfOurs, ROOT } = require("../helpers/project");
const { freePort } = require("../helpers/local-http");
const { pingOf } = require("../helpers/dashboard-key");
const { scaled } = require("../../scripts/lib/load-factor");

const { pidAlive } = require(path.join(ROOT, "scripts", "lib", "parent-watch.js"));
const real = (file) => fs.realpathSync.native(file).toLowerCase();
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; } };

async function until(check, ms, why) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 100))) { const value = await check(); if (value) return value; }
  throw new Error(`timed out waiting for ${why}`);
}

/** A project with a verified pinned copy and a free dashboard port; its leftovers are stopped after the runner is quiet */
async function session(t, { off = false } = {}) {
  let p;
  const port = await freePort();
  const lock = () => path.join(p.main, ".trickster", "setup-check.lock");
  t.after(async () => {
    if (!p) return;
    try { await until(() => !fs.existsSync(lock()), scaled(120000), "the runner to finish"); } catch { /* swept below */ }
    const pids = ["dashboard.json", "watcher.pid"].map((name) => readJson(path.join(p.main, ".trickster", name))?.pid);
    try { for (const pid of pids) if (Number.isInteger(pid) && pid > 1 && pidAlive(pid)) process.kill(pid); } catch { /* gone already */ }
    killIfOurs(pids, p.dir);
  });
  p = project(t, { config: minimalConfig({ dashboard: { port } }) });
  const copy = saveCopy(p.main);
  if (off) dashboardStartOff(p.main);
  fs.writeFileSync(path.join(p.dir, "gh.json"), "[]");
  const state = path.join(p.main, ".trickster");
  return { p, port, copy, state, quiet: () => until(() => !fs.existsSync(lock()), scaled(120000), "the runner to finish"),
    ping: () => pingOf(port, p.main), record: () => readJson(path.join(state, "dashboard.json")) };
}

/** The welcome hook as Claude Code runs it, with the CI variable only when the test sets it */
function runHook(s, source, env = {}) {
  const full = { ...process.env, CLAUDE_PROJECT_DIR: s.p.main, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(s.p.dir, "gh.json"), ...env };
  if (env.CI === undefined) delete full.CI;
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(ROOT, "scripts", "hooks", "welcome.js")], { cwd: s.p.main, env: full, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "", stderr = "", killed = false;
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.stdin.end(JSON.stringify({ hook_event_name: "SessionStart", source, cwd: s.p.main }));
    const timer = setTimeout(() => { killed = true; try { child.kill(); } catch { /* gone */ } }, scaled(60000));
    child.on("close", (status) => { clearTimeout(timer); resolve({ status, stdout, stderr, killed, message: () => { try { return JSON.parse(stdout).systemMessage || ""; } catch { return ""; } } }); });
  });
}
const answered = (s) => until(async () => { const answer = await s.ping(); return answer?.pid ? answer : null; }, scaled(100000), "the dashboard to answer");

test("session start: every source starts the pinned dashboard, none running", { timeout: 600000 }, async (t) => {
  for (const source of ["startup", "resume", "clear", "compact"]) {
    const s = await session(t);
    const hook = await runHook(s, source);
    assert.deepEqual([hook.status, hook.killed], [0, false], `${source}: ${hook.stderr}`);
    const answer = await answered(s);
    assert.equal(s.record()?.pid, answer.pid, `${source}: the pid file names the dashboard that answers`);
    assert.equal(real(answer.code), real(s.copy), `${source}: it runs the pinned copy, not this checkout`);
    process.kill(answer.pid); // this one is done: the next source starts from none
    await until(() => !pidAlive(answer.pid), scaled(30000), `the ${source} dashboard to stop`);
  }
});

test("two sessions at once: one dashboard and no failure line", { timeout: 300000 }, async (t) => {
  const s = await session(t);
  const hooks = await Promise.all([runHook(s, "startup"), runHook(s, "resume")]);
  for (const hook of hooks) assert.deepEqual([hook.status, hook.killed], [0, false], hook.stderr);
  const first = await answered(s);
  await s.quiet();
  assert.equal((await s.ping())?.pid, first.pid, "no second start replaced the first");
  assert.equal(s.record()?.pid, first.pid);
  const later = require(path.join(ROOT, "scripts", "hooks", "setup-check.js")).takeSetupLines(s.state, s.p.main) || [];
  for (const line of [...hooks.map((hook) => hook.message()), ...later]) assert.doesNotMatch(line, /Dashboard not started/);
});

test("session start with the switch off, or CI set: no dashboard, no start, no line", { timeout: 300000 }, async (t) => {
  for (const [name, off, env] of [["the switch off", true, {}], ["CI set", false, { CI: "true" }]]) {
    const s = await session(t, { off });
    const hook = await runHook(s, "startup", env);
    assert.deepEqual([hook.status, hook.killed], [0, false], `${name}: ${hook.stderr}`);
    await s.quiet();
    assert.equal(await s.ping(), null, `${name}: nothing answers`);
    assert.deepEqual([s.record(), fs.existsSync(path.join(s.state, "dashboard-ensure.lock")), fs.existsSync(path.join(s.state, "logs", "dashboard.log"))], [null, false, false], `${name}: no start was tried`);
    assert.doesNotMatch(hook.message(), /Dashboard/, `${name}: no line`);
  }
});
