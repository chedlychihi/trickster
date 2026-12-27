// #259 (docs/specs/dashboard-session-start.md, Spec values 6 and 7; Test plan "update-replaces-dashboard"): the new copy that
// a running dashboard starts through `--restart` has that dashboard as its parent, so the pid proof must no longer refuse
// `process.ppid`; every other proof stays (the ping names the pid and this main checkout, the pid owns the listening
// socket; this process and pid 1 are refused). A restart that finds the port taken logs why in dashboard.log.
// Every process a test starts is stopped by its pid or the folder sweep; ports are free ones, never 7777.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { project, minimalConfig, saveCopy, killIfOurs, ROOT, PIN } = require("../helpers/project");
const { freePort } = require("../helpers/local-http");
const { pingOf } = require("../helpers/dashboard-key");
const { scaled } = require("../../scripts/lib/load-factor");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const CLI = path.join(ROOT, "bin", "trickster.js");
const { pidAlive } = lib("lib", "parent-watch.js");
const OLD = "a".repeat(64);
const same = (a, b) => path.resolve(a) === path.resolve(b);

async function until(check, ms = scaled(20000), why = "condition") {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 100))) { const value = await check(); if (value) return value; }
  throw new Error(`timed out waiting for ${why}`);
}
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; } };

// ---------- the proof of a pid that may be stopped

test("validPid: the parent process is no longer refused; this process and pid 1 still are", { timeout: 120000 }, () => {
  const { validPid } = lib("dashboard", "port-owner.js");
  assert.equal(validPid(process.ppid), true, `ppid ${process.ppid}`);
  assert.deepEqual([process.pid, 1, 0, -1, 1.5, "4242"].map(validPid), [false, false, false, false, false, false]);
});

test("a parent that does not own the port is still not stopped, and the refusal names the port, not the pid", { timeout: 120000 }, async () => {
  const { provenOurs } = lib("dashboard", "port-owner.js");
  const answer = { pid: process.ppid, main: ROOT, sha: OLD };
  const owns = async (pid, port) => `pid ${pid} does not own the listening socket on port ${port}`;
  const proof = provenOurs(answer, { pid: process.ppid, port: 4000, main: ROOT, same, owns });
  assert.equal(proof.ours, true);
  assert.match(await proof.stopWhy(), /does not own the listening socket on port 4000/);
});

test("this process itself is never stopped, whatever its ping and its socket say", { timeout: 120000 }, async () => {
  const { provenOurs } = lib("dashboard", "port-owner.js");
  const proof = provenOurs({ pid: process.pid, main: ROOT, sha: OLD }, { pid: process.pid, port: 4000, main: ROOT, same, owns: async () => null });
  assert.match(await proof.stopWhy(), /not a process this command may stop/);
});

test("another checkout's dashboard is never ours, its parent pid or not", { timeout: 120000 }, () => {
  const { provenOurs } = lib("dashboard", "port-owner.js");
  const proof = provenOurs({ pid: process.ppid, main: path.join(ROOT, "elsewhere"), sha: OLD }, { pid: process.ppid, port: 4000, main: ROOT, same, owns: async () => null });
  assert.equal(proof.ours, false);
});

test("ensure: a dashboard that is this process's parent, proven by ping and port, is replaced", { timeout: 120000 }, async (t) => {
  const p = project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" } }) });
  const calls = [];
  const launcher = { owns: async () => null, alive: () => true, ping: async () => ({ pid: process.ppid, main: p.main, sha: OLD }),
    stop: async (pid) => { calls.push(["stop", pid]); }, start: async () => ({ pid: 777, port: 7777, url: "http://127.0.0.1:7777" }) };
  const state = path.join(p.main, ".trickster");
  fs.mkdirSync(state, { recursive: true });
  const done = await lib("dashboard", "ensure.js").ensureDashboard({ main: p.main, state, mode: "Normal", code: { dir: "pinned copy", sha: "b".repeat(64) }, port: 7777, launcher });
  assert.deepEqual(calls, [["stop", process.ppid]], done.line);
});

// ---------- the log line of a restart that finds the port taken

test("dashboard --restart: a start that finds the port taken logs `not started: <reason>` before its exit code", { timeout: 120000 }, async (t) => {
  const p = project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" } }) });
  const holder = require("node:net").createServer((socket) => socket.destroy()); // another program: no dashboard answer
  await new Promise((resolve) => holder.listen(0, "127.0.0.1", resolve));
  t.after(() => holder.close());
  const { port } = holder.address();
  const child = spawn(process.execPath, [CLI, "dashboard", "--restart", "--port", String(port)], { cwd: p.main, windowsHide: true, stdio: "ignore" });
  const exited = new Promise((resolve) => child.on("exit", resolve));
  t.after(async () => { try { child.kill(); } catch { /* gone */ } await exited; });
  assert.equal(await exited, 1);
  const log = fs.readFileSync(path.join(p.main, ".trickster", "logs", "dashboard.log"), "utf8");
  assert.match(log, /not started: .*taken/i, log);
  assert.ok(log.search(/not started:/) < log.search(/exit code 1/), "the reason comes before the exit code");
});

// ---------- journey: a real dashboard starts its own replacement

test("update-replaces-dashboard: a real dashboard starts the new copy through startCopy, which takes its port", { timeout: 300000 }, async (t) => {
  let p;
  const pids = [];
  // before project(): t.after runs in order, so the folder is still there for the sweep
  t.after(() => { if (!p) return; for (const file of ["dashboard.json", "watcher.pid"]) pids.push(readJson(path.join(p.main, ".trickster", file))?.pid); killIfOurs(pids, p.dir); });
  const port = await freePort();
  p = project(t, { config: minimalConfig({ dashboard: { port } }) });
  const pinned = saveCopy(p.main);
  const state = path.join(p.main, ".trickster");
  fs.writeFileSync(path.join(state, "pkg", "current.json"), JSON.stringify({ version: PIN })); // the clone's version (#846): what the pin watcher reads
  // the parent: this checkout's real dashboard (its own pid file, ping and socket), whose pin watcher sees a pin it does not run
  const script = path.join(p.dir, "old dashboard.js");
  fs.writeFileSync(script, `const path = require("node:path");
const [root, main, sha] = process.argv.slice(2);
require(path.join(root, "scripts", "dashboard", "launch.js")).main([], main).then(() => {
  require(path.join(root, "scripts", "dashboard", "self-update.js")).watchPin({ main, running: sha, everyMs: 100 });
});
`);
  const old = spawn(process.execPath, [script, ROOT, p.main, OLD], { cwd: p.main, windowsHide: true, stdio: "ignore", env: { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh.json") } });
  pids.push(old.pid);
  const oldGone = new Promise((resolve) => old.on("exit", resolve));
  t.after(async () => { try { old.kill(); } catch { /* gone */ } await oldGone; });
  const logText = () => { try { return fs.readFileSync(path.join(state, "logs", "dashboard.log"), "utf8").split("\n").filter((line) => !/GET \/api\/ping/.test(line)).join("\n"); } catch { return "(no dashboard.log)"; } };
  let record = null;
  await until(async () => (record = readJson(path.join(state, "dashboard.json")))?.pid === old.pid && (await pingOf(port, p.main))?.pid === old.pid, scaled(60000), "the old dashboard to answer");
  // from here the pin watcher starts the pinned copy's `dashboard --restart`: its parent is the old dashboard
  let answer = null;
  await until(async () => (answer = await pingOf(port, p.main))?.pid && answer.pid !== old.pid, scaled(40000), "the new copy to answer on the same port")
    .catch((error) => { throw new Error(`${error.message}; the old dashboard (pid ${old.pid}) still answers: ${(answer || {}).pid === old.pid}; dashboard.log:\n${logText()}`); });
  record = readJson(path.join(state, "dashboard.json"));
  assert.equal(record.pid, answer.pid, "the pid file names the new dashboard");
  assert.equal(record.port, port);
  assert.equal(fs.realpathSync.native(answer.code).toLowerCase(), fs.realpathSync.native(pinned).toLowerCase(), "it runs the pinned copy");
  await until(() => !pidAlive(old.pid), scaled(30000), "the old dashboard to be gone");
});
