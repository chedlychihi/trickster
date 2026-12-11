// #841 (docs/specs/dashboard-orphan.md): a dashboard of this checkout that holds the port without a pid file is
// recognised by its ping answer, replaced by --ensure and --restart, and the watcher retries a failed restart.
// Every dashboard a test starts is killed by that test; ports are free ones, never 7777.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("./helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const CLI = path.join(ROOT, "bin", "trickster.js");
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const where = (t) => project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" } }) });
const OLD = "a".repeat(64), NEW = "b".repeat(64);
const CODE = { dir: "pinned copy", sha: NEW };

function launcher(answer) {
  const calls = [];
  return { calls, owns: async () => null, alive: () => true, ping: async (port) => { calls.push(["ping", port]); return answer; },
    stop: async (pid) => { calls.push(["stop", pid]); }, start: async () => { calls.push(["start"]); return { pid: 777, port: 7777, url: "http://127.0.0.1:7777" }; } };
}
const did = (fake, name) => fake.calls.filter(([call]) => call === name);
// no pid file in the state folder: the dashboard answering on the port is an orphan
const ensure = (p, fake, mode = "Normal") => {
  const state = path.join(p.main, ".trickster");
  fs.mkdirSync(state, { recursive: true });
  return lib("dashboard", "ensure.js").ensureDashboard({ main: p.main, state, mode, code: CODE, port: 7777, launcher: fake });
};

test("ensure: an unrecorded dashboard of this checkout on another SHA is stopped by its pinged pid and replaced", { timeout: 120000 }, async (t) => {
  const p = where(t);
  const fake = launcher({ pid: 4242, main: p.main, sha: OLD });
  const done = await ensure(p, fake);
  assert.deepEqual(did(fake, "stop"), [["stop", 4242]]);
  assert.equal(did(fake, "start").length, 1);
  assert.equal(done.action, "replaced");
});

test("ensure: an unrecorded dashboard of this checkout on the pinned SHA, or in Away, is kept", { timeout: 120000 }, async (t) => {
  for (const [mode, sha] of [["Normal", NEW], ["Away", OLD]]) {
    const p = where(t);
    const fake = launcher({ pid: 4242, main: p.main, sha });
    const done = await ensure(p, fake, mode);
    assert.equal(done.action, "kept", done.line);
    assert.equal(did(fake, "stop").length + did(fake, "start").length, 0);
  }
});

test("ensure: an unrecorded dashboard answering for another checkout is never stopped", { timeout: 120000 }, async (t) => {
  const p = where(t);
  const fake = launcher({ pid: 4242, main: p.dir, sha: OLD });
  await ensure(p, fake);
  assert.equal(did(fake, "stop").length, 0);
});

// ---------- journey: a real orphan

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer().on("error", reject).listen(0, "127.0.0.1", () => { const { port } = server.address(); server.close(() => resolve(port)); });
});
function startCli(t, cwd, args) {
  const child = spawn(process.execPath, [CLI, "dashboard", ...args], { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { out += chunk; });
  const exited = new Promise((resolve) => child.on("exit", (code) => resolve(code)));
  t.after(async () => { try { child.kill(); } catch { /* gone */ } await exited; });
  return { child, exited, output: () => out };
}
async function until(check, what, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await pause(100)) { const value = check(); if (value) return value; }
  throw new Error(`timed out waiting for ${what}`);
}

test("dashboard --restart replaces a dashboard of this checkout whose pid file is gone", { timeout: 120000 }, async (t) => {
  const p = where(t);
  const port = await freePort();
  const pidFile = path.join(p.main, ".trickster", "dashboard.json");
  const orphan = startCli(t, p.main, ["--port", String(port)]);
  await until(() => fs.existsSync(pidFile), "the orphan's pid file");
  fs.rmSync(pidFile);
  const fresh = startCli(t, p.main, ["--restart", "--port", String(port)]);
  const record = await until(() => { try { return JSON.parse(fs.readFileSync(pidFile, "utf8")); } catch { return null; } }, "the new pid file", 8000)
    .catch((error) => { throw new Error(`${error.message}; output: ${fresh.output()}`); });
  assert.equal(record.pid, fresh.child.pid, "the new dashboard holds the port");
  let giveUp;
  const late = new Promise((_, reject) => { giveUp = setTimeout(() => reject(new Error("the orphan was not stopped")), 15000); });
  await Promise.race([orphan.exited, late]).finally(() => clearTimeout(giveUp));
  assert.doesNotMatch(fresh.output(), /taken by another program/);
});

// ---------- the watcher retries a failed restart

function watch(starts) {
  const calls = [];
  const ticks = { reads: 0 };
  const timer = lib("dashboard", "self-update.js").watchPin({
    main: "main", running: OLD, everyMs: 15,
    read: () => { ticks.reads += 1; return { saved: NEW }; }, check: () => ({ dir: "copy", sha: NEW }),
    start: () => { calls.push(Date.now()); return Promise.resolve(starts[Math.min(calls.length - 1, starts.length - 1)]); },
  });
  return { calls, ticks, stop: () => clearInterval(timer) };
}

// five more ticks than any start budget needs: a start past the limit would show by then
async function settle(...watchers) {
  const from = watchers.map((w) => w.ticks.reads);
  await until(() => watchers.every((w, i) => w.ticks.reads >= from[i] + 5), "five more watcher ticks");
}

test("watchPin: a restart child that exited non-zero is tried again at a later tick; a good one once", { timeout: 120000 }, async () => {
  const failing = watch([1, 0]); const good = watch([0]);
  await until(() => failing.calls.length >= 2 && good.calls.length >= 1, "the expected starts");
  await settle(failing, good);
  failing.stop(); good.stop();
  assert.equal(failing.calls.length, 2, "failed once, then started");
  assert.equal(good.calls.length, 1);
});

test("watchPin: a restart that always fails is tried 3 times, never more", { timeout: 120000 }, async () => {
  const always = watch([1]);
  await until(() => always.calls.length >= 3, "the third start");
  await settle(always);
  always.stop();
  assert.equal(always.calls.length, 3);
});

// ---------- the ping answer is self-reported: nothing is stopped unless the pid owns the listening socket

test("ensure: an answering dashboard of this checkout whose pid does not own the port is not stopped", { timeout: 120000 }, async (t) => {
  const p = where(t);
  const fake = launcher({ pid: 4242, main: p.main, sha: OLD });
  fake.owns = async (pid, port) => `pid ${pid} does not own the listening socket on port ${port}`;
  const done = await ensure(p, fake);
  assert.equal(done.action, "failed");
  assert.match(done.line, /was not stopped: pid 4242 does not own/);
  assert.equal(did(fake, "stop").length + did(fake, "start").length, 0);
});

test("ensure: a pid of -1, 0, 1, a fraction or a string is refused, never stopped", { timeout: 120000 }, async (t) => {
  for (const pid of [-1, 0, 1, 1.5, "4242", process.pid]) {
    const p = where(t);
    const fake = launcher({ pid, main: p.main, sha: OLD });
    fake.owns = async () => null;
    await ensure(p, fake);
    assert.equal(did(fake, "stop").length, 0, String(pid));
  }
});

const sleeper = (t, code) => {
  const child = spawn(process.execPath, ["-e", code], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
  const gone = new Promise((resolve) => child.on("exit", resolve));
  t.after(async () => { try { child.kill(); } catch { /* gone */ } await gone; });
  return child;
};

test("ownsPort: the listening child is proven, another live pid and a bad pid are not", { timeout: 120000 }, async (t) => {
  const { ownsPort } = lib("dashboard", "port-owner.js");
  const port = await freePort();
  const owner = sleeper(t, `require("net").createServer().listen(${port}, "127.0.0.1", () => console.log("up")); setInterval(() => {}, 1000)`);
  await new Promise((resolve) => owner.stdout.once("data", resolve));
  const other = sleeper(t, "setInterval(() => {}, 1000)");
  assert.equal(await ownsPort(owner.pid, port), null);
  assert.match(await ownsPort(other.pid, port), /does not own the listening socket/);
  assert.match(await ownsPort(-1, port), /not a process/);
  assert.match(await ownsPort(owner.pid, port, "plan9"), /no way to check/);
});

test("dashboard --restart: a foreign listener that answers ping with this checkout's main and another live pid is not stopped", { timeout: 120000 }, async (t) => {
  const p = where(t);
  const port = await freePort();
  const victim = sleeper(t, "setInterval(() => {}, 1000)");
  const server = require("node:http").createServer((req, res) => res.end(JSON.stringify({ app: "trickster-dashboard", pid: victim.pid, main: p.main, sha: OLD })));
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  t.after(() => server.close());
  const run = startCli(t, p.main, ["--restart", "--port", String(port)]);
  assert.equal(await run.exited, 1);
  assert.equal(victim.exitCode, null, "the other process is still alive");
  assert.match(run.output(), /is not stopped: pid \d+ does not own the listening socket/);
});

test("dashboard --restart: a pid file naming another live process that a fake listener vouches for is not stopped", { timeout: 120000 }, async (t) => {
  const p = where(t);
  const port = await freePort();
  const victim = sleeper(t, "setInterval(() => {}, 1000)");
  const server = require("node:http").createServer((req, res) => res.end(JSON.stringify({ app: "trickster-dashboard", pid: victim.pid, main: p.main, sha: OLD })));
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  t.after(() => server.close());
  fs.mkdirSync(path.join(p.main, ".trickster"), { recursive: true });
  fs.writeFileSync(path.join(p.main, ".trickster", "dashboard.json"), JSON.stringify({ pid: victim.pid, port, url: `http://127.0.0.1:${port}`, token: "x" }));
  const run = startCli(t, p.main, ["--restart", "--port", String(port)]);
  assert.equal(await run.exited, 1);
  assert.equal(victim.exitCode, null, "the other process is still alive");
  assert.match(run.output(), /is not stopped: pid \d+ does not own the listening socket/);
});

test("ensure: a launcher with no port-owner check stops nothing", { timeout: 120000 }, async (t) => {
  const p = where(t);
  const fake = launcher({ pid: 4242, main: p.main, sha: OLD });
  delete fake.owns;
  const done = await ensure(p, fake);
  assert.equal(done.action, "failed");
  assert.equal(did(fake, "stop").length + did(fake, "start").length, 0);
});
