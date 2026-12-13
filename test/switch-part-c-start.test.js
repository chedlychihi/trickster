// #377 switch must part C, what starts at session start (docs/specs/switch-part-c.md, Spec values 1, 4, 5, 6; Test plan
// "Start" and "Graph"): the dashboard and its watcher only from the SHA-checked pinned copy, one per clone under a lock,
// never a pid killed on its own; the dashboard's own restart plan; the opt-in graph rebuild after a merge.
// Interfaces the spec fixes: ensure.js ensureDashboard({ main, state, mode, code, launcher }) with launcher.start(main,
// code); /api/ping { code, sha }; watcher.js claim(pidFile) (async, pid file { pid, start }) and stopWatcher(state);
// scripts/dashboard/self-update.js restartPlan({ running, pinned, tried }); scripts/install/graph.js
// graphAfterMerge(main, { config, base, env, spawn }) -> { started: { command, args, options } } | { skipped }.
// Every child a test starts is stopped by its own pid in t.after; GitHub is the fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { project, minimalConfig, saveCopy, bareRemote, killIfOurs, ROOT } = require("./helpers/project");
const { freePort, getJson } = require("./helpers/local-http"), { pingOf } = require("./helpers/dashboard-key");
const { scaled } = require("../scripts/lib/load-factor");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const { pidAlive } = lib("lib", "parent-watch.js");
const real = (file) => fs.realpathSync.native(file).toLowerCase();
const SHA = "a".repeat(64);
const CODE = { dir: "pinned copy", sha: SHA };

async function until(check, ms = scaled(20000), why = "condition") {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 50))) if (await check()) return;
  throw new Error(`timed out waiting for ${why}`);
}

/** A live process that is not trickster's (a stand-in for a reused pid), stopped by its pid after the test */
function standIn(t) {
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore", windowsHide: true });
  t.after(() => { try { child.kill(); } catch { /* gone already */ } });
  return child;
}

function stateOf(t) {
  const p = project(t);
  const state = path.join(p.main, ".trickster");
  fs.mkdirSync(state, { recursive: true });
  return { p, state };
}

// ---------- dashboard --ensure: pinned code, lock
/** A launcher whose start writes the pid file and from then on answers as our dashboard */
function statefulLauncher(p, state) {
  const calls = [];
  let answer = null;
  return {
    calls,
    owns: async () => null,
    alive: () => true,
    ping: async () => answer,
    stop: async (pid) => { calls.push(["stop", pid]); },
    start: async (main, code) => {
      calls.push(["start", main, code]);
      await new Promise((resolve) => setImmediate(resolve)); // a real start takes a while: the other session runs meanwhile
      fs.writeFileSync(path.join(state, "dashboard.json"), JSON.stringify({ pid: 5151, port: 7777, url: "http://127.0.0.1:7777" }));
      answer = { pid: 5151, main: p.main, sha: code?.sha };
      return { pid: 5151, port: 7777, url: "http://127.0.0.1:7777" };
    },
  };
}

test("ensure: a pinned copy failing its SHA check starts nothing and names the problem (A2)", async (t) => {
  const { p, state } = stateOf(t);
  const fake = statefulLauncher(p, state);
  const problem = "the pinned package v9.9.9 fails its SHA check (saved aaaaaaaaaaaa, found bbbbbbbbbbbb)";
  const done = await lib("dashboard", "ensure.js").ensureDashboard({ main: p.main, state, mode: "Normal", code: { problem }, launcher: fake });
  assert.equal(done.action, "failed");
  assert.match(done.line, /SHA check/);
  assert.ok(!done.line.includes("\n"));
  assert.deepEqual(fake.calls, [], "nothing started or stopped");
});

test("ensure: two sessions at once start one dashboard and both name its address (A8)", async (t) => {
  const { p, state } = stateOf(t);
  const fake = statefulLauncher(p, state);
  const ensure = () => lib("dashboard", "ensure.js").ensureDashboard({ main: p.main, state, mode: "Normal", code: CODE, launcher: fake });
  const [one, two] = await Promise.all([ensure(), ensure()]);
  assert.equal(fake.calls.filter(([call]) => call === "start").length, 1);
  assert.deepEqual([one.line, two.line], ["Dashboard: http://127.0.0.1:7777", "Dashboard: http://127.0.0.1:7777"]);
});

test("ensure from a worktree's CLI runs the pinned copy, its watcher follows the dashboard (A1, A6, A11)", { timeout: scaled(360000) }, async (t) => {
  const port = await freePort();
  let p;
  const pids = [];
  // before project(): t.after runs in order, so the folder is still there for the sweep
  t.after(() => { if (!p) return; try { pids.push(JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", "dashboard.json"), "utf8")).pid); } catch { /* none started */ } killIfOurs(pids, p.dir); });
  p = project(t, { config: minimalConfig({ dashboard: { port } }) });
  const pinned = saveCopy(p.main);
  const state = path.join(p.main, ".trickster");
  const env = { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh.json") };
  const ran = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "dashboard", "--ensure"], { cwd: p.wt, env, encoding: "utf8", windowsHide: true, timeout: scaled(150000) });
  assert.equal(ran.status, 0, `${ran.stdout}${ran.stderr}`); // ensure's own start wait is 90 s scaled: this one is longer
  const record = JSON.parse(fs.readFileSync(path.join(state, "dashboard.json"), "utf8"));
  pids.push(record.pid);
  // getJson gives up after 3 s and answers null: on a busy PC the dashboard's first answers can be later than that (#397)
  const slow = scaled(lib("dashboard", "ensure.js").waits.start);
  let answer = null;
  await until(async () => (answer = await pingOf(record.port, p.main)) !== null, slow, "the dashboard's full ping (its proof, then the key)");
  assert.equal(typeof answer?.code, "string", JSON.stringify(answer));
  assert.equal(real(answer.code), real(pinned), "the dashboard runs the pinned copy, not the worktree's CLI");
  const watcherFile = path.join(state, "watcher.pid");
  let watcher = null;
  // the watcher starts at normal priority: below normal, a busy PC leaves it unscheduled for minutes (#452)
  await until(() => { try { watcher = JSON.parse(fs.readFileSync(watcherFile, "utf8")); return Number.isInteger(watcher.pid) && Boolean(watcher.start); } catch { return false; } }, slow, "the watcher's { pid, start }");
  pids.push(watcher.pid);
  assert.notEqual(os.getPriority(watcher.pid), os.constants.priority.PRIORITY_BELOW_NORMAL, "the watcher is never started below normal (#452)");
  process.kill(record.pid);
  await until(() => !pidAlive(watcher.pid), slow, "the watcher to end with its dashboard");
});

test("ensure in Away: says why when it cannot start, then starts a real dashboard when none runs (#701)", { timeout: scaled(360000) }, async (t) => {
  let p;
  const pidIn = (name) => { try { return JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", name), "utf8")).pid; } catch { return null; } };
  t.after(() => { if (p) killIfOurs([pidIn("dashboard.json"), pidIn("watcher.pid")], p.dir); });
  p = project(t, { config: minimalConfig({ dashboard: { port: await freePort() } }) });
  p.git("config", "--local", "trickster.mode", "away");
  const env = { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh.json") };
  const ensure = () => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "dashboard", "--ensure"], { cwd: p.wt, env, encoding: "utf8", windowsHide: true, timeout: scaled(150000) });
  assert.match(ensure().stdout.trim(), /^Dashboard not started: [^\n]+$/, "no pinned copy yet");
  saveCopy(p.main);
  const ran = ensure(); // none running, still Away
  assert.equal(ran.status, 0, `${ran.stdout}${ran.stderr}`);
  const record = JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", "dashboard.json"), "utf8"));
  assert.equal(ran.stdout.trim(), `Dashboard: ${record.url}`);
  await until(async () => (await getJson(record.port, "/api/ping")) !== null, scaled(lib("dashboard", "ensure.js").waits.start), "the dashboard's ping");
});

// ---------- the watcher's pid file

test("watcher: a pid file naming a live process with another start, or a plain pid, is taken over (A5)", async (t) => {
  const { state } = stateOf(t);
  const other = standIn(t);
  const file = path.join(state, "watcher.pid");
  const { claim } = lib("story", "watcher.js");
  for (const text of [JSON.stringify({ pid: other.pid, start: "1" }), `${other.pid}\n`]) {
    fs.writeFileSync(file, text);
    assert.equal(await claim(file), true, text);
    const held = JSON.parse(fs.readFileSync(file, "utf8"));
    assert.equal(held.pid, process.pid);
    assert.ok(held.start, "the pid file keeps this process's start");
    fs.rmSync(file, { force: true });
  }
  assert.ok(pidAlive(other.pid), "the other process is never signalled");
});

test("watcher: stopWatcher signals the pid only when its start matches", async (t) => {
  const { state } = stateOf(t);
  const { stopWatcher } = lib("story", "watcher.js");
  const { processStart } = lib("lib", "process-start.js");
  const file = path.join(state, "watcher.pid");
  const other = standIn(t);
  fs.writeFileSync(file, JSON.stringify({ pid: other.pid, start: "1" }));
  await stopWatcher(state);
  assert.ok(pidAlive(other.pid), "a pid whose start differs is never killed");
  const ours = standIn(t);
  let start = null;
  await until(async () => (start = await processStart(ours.pid)) !== null, undefined, "the stand-in's start");
  fs.writeFileSync(file, JSON.stringify({ pid: ours.pid, start }));
  await stopWatcher(state);
  await until(() => !pidAlive(ours.pid), undefined, "the matching watcher to stop");
});

// ---------- the dashboard's own restart

test("restart plan: once per new pinned SHA, never into a copy that fails its check", () => {
  const { restartPlan } = lib("dashboard", "self-update.js");
  const B = "b".repeat(64);
  assert.equal(restartPlan({ running: SHA, pinned: { dir: "x", sha: B }, tried: new Set() }), "restart");
  assert.equal(restartPlan({ running: SHA, pinned: { dir: "x", sha: SHA }, tried: new Set() }), null, "same code: no restart");
  assert.equal(restartPlan({ running: SHA, pinned: { problem: "fails its SHA check" }, tried: new Set() }), null);
  assert.equal(restartPlan({ running: SHA, pinned: { dir: "x", sha: B }, tried: new Set([B]) }), null, "a SHA already tried is not tried again");
});

test("restart: no POST route restarts the dashboard (A25)", async (t) => {
  const { fixture, serve } = require("./helpers/dashboard-live");
  const dashboard = await serve(t, fixture(t, { bare: true }).main);
  assert.ok(!dashboard.postRoutes.some((route) => /restart|reload|update/i.test(route)), dashboard.postRoutes.join(", "));
});

// ---------- the graph after a merge

/** A main checkout equal to origin/main with a graph; `outside`: a fake graphify outside the repository */
function graphProject(t) {
  const p = project(t);
  bareRemote(p);
  p.git("fetch", "-q", "origin");
  fs.mkdirSync(path.join(p.main, "graphify-out"));
  fs.writeFileSync(path.join(p.main, "graphify-out", "graph.json"), "{}");
  const outside = path.join(p.dir, "tools bin é");
  const shims = path.join(p.dir, "shim bin");
  for (const dir of [outside, shims]) fs.mkdirSync(dir);
  for (const name of ["graphify", "graphify.exe"]) {
    fs.writeFileSync(path.join(outside, name), "", { mode: 0o755 });
    fs.writeFileSync(path.join(p.main, name), "", { mode: 0o755 }); // planted in the repository: never run
  }
  fs.writeFileSync(path.join(shims, "graphify.cmd"), "@echo off\r\n");
  const calls = [];
  const fakeSpawn = (command, args, options) => { calls.push({ command, args, options }); return { pid: 0, unref() {}, on() {} }; };
  const envOf = (...dirs) => { const PATH = dirs.join(path.delimiter); return { PATH, Path: PATH, PATHEXT: ".COM;.EXE;.BAT;.CMD" }; };
  const run = ({ config = { graph: { afterMerge: true } }, env = envOf(p.main, shims, outside) } = {}) => {
    const logged = [];
    const log = console.log;
    console.log = (...line) => logged.push(line.join(" "));
    try { return { done: lib("install", "graph.js").graphAfterMerge(p.main, { config, base: "main", env, spawn: fakeSpawn }), logged }; } finally { console.log = log; }
  };
  return { p, outside, calls, envOf, run };
}

test("graph: runs `graphify update .` from outside the repository, in the main checkout, without a shell (A29, A31, A33)", (t) => {
  const g = graphProject(t);
  g.run();
  assert.equal(g.calls.length, 1);
  const [call] = g.calls;
  assert.ok(path.isAbsolute(call.command), call.command);
  assert.equal(real(path.dirname(call.command)), real(g.outside), "the repository's own graphify and a .cmd shim are skipped");
  assert.deepEqual(call.args, ["update", "."]);
  assert.equal(real(call.options.cwd), real(g.p.main));
  assert.ok(!call.options.shell, "no shell");
});

test("graph: graphify starts with a scrubbed environment, no GitHub token, no trickster variable (security F5, R3-1)", (t) => {
  const g = graphProject(t);
  g.run({ env: { ...g.envOf(g.outside), AWS_SECRET_ACCESS_KEY: "secret", GH_TOKEN: "token", TRICKSTER_LOAD_FACTOR: "1" } });
  assert.equal(g.calls.length, 1);
  const { env } = g.calls[0].options;
  assert.ok(env && (env.PATH || env.Path) && [env.AWS_SECRET_ACCESS_KEY, env.GH_TOKEN, env.TRICKSTER_LOAD_FACTOR].every((one) => one === undefined), JSON.stringify(env));
});

test("graph: off, no graph yet, no graphify, a busy main, main off origin or an update running start nothing and print nothing (A27, A28, A30)", (t) => {
  const cases = [
    ["key off", (g) => g.run({ config: { graph: { afterMerge: false } } })],
    ["no key", (g) => g.run({ config: {} })],
    ["no graph.json", (g) => { fs.rmSync(path.join(g.p.main, "graphify-out"), { recursive: true, force: true }); return g.run(); }],
    ["no graphify", (g) => g.run({ env: g.envOf(path.join(g.p.dir, "empty")) })],
    ["dirty main", (g) => { fs.writeFileSync(path.join(g.p.main, "trickster.config.json"), minimalConfig({ project: { name: "dirty" } })); return g.run(); }],
    ["main not on origin/main", (g) => { g.p.git("commit", "-q", "--allow-empty", "-m", "not pushed"); return g.run(); }],
    ["a tag origin/main at an unpushed HEAD (security F1)", (g) => { g.p.git("commit", "-q", "--allow-empty", "-m", "not pushed"); g.p.git("tag", "origin/main"); return g.run(); }],
    ["an update running", (g) => {
      const lock = path.join(lib("lib", "main-checkout.js").trustDir(g.p.main), "graph.lock");
      fs.mkdirSync(path.dirname(lock), { recursive: true });
      fs.writeFileSync(lock, JSON.stringify({ pid: standIn(t).pid }));
      return g.run();
    }],
  ];
  for (const [name, act] of cases) {
    const g = graphProject(t);
    const { done, logged } = act(g);
    assert.equal(g.calls.length, 0, name);
    assert.deepEqual(logged, [], `${name}: silent`);
    assert.ok(done?.skipped, `${name}: ${JSON.stringify(done)}`);
  }
});

test("graph: this repository turns the rebuild on", { skip: "set after the pin moves (story step)" }, () => {
  assert.equal(JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8")).graph?.afterMerge, true);
});
