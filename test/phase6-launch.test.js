// Phase 6 (docs/specs/trickster.md, Order 6): the dashboard's crash log and the CLI's start, its pid file, --restart,
// and a pid file that points at someone else (a reused pid, another clone's dashboard on the port). Dashboards run on
// port 0 and every process a test starts is killed by that test.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { EventEmitter } = require("node:events");
const { ROOT, project, minimalConfig } = require("./helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const CLI = path.join(ROOT, "bin", "trickster.js");
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const where = (t) => project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" } }) });

test("crash log: an uncaught error, a signal and the exit code are written; a big log rolls to .1", () => {
  const { installCrashLog } = lib("dashboard", "crash-log.js");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "trk-crash-"));
  try {
    const file = path.join(dir, "logs", "dashboard.log");
    const proc = Object.assign(new EventEmitter(), { pid: 42, exit: () => {} });
    installCrashLog({ file, proc, maxBytes: 200 });
    proc.emit("uncaughtException", new Error("boom"));
    proc.emit("SIGTERM");
    proc.emit("exit", 3);
    const text = fs.readFileSync(file, "utf8") + (fs.existsSync(`${file}.1`) ? fs.readFileSync(`${file}.1`, "utf8") : "");
    assert.match(text, /pid 42: uncaught exception: Error: boom/);
    assert.match(text, /signal SIGTERM/);
    assert.match(text, /exit code 3/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/** `trickster dashboard <args>` in the background; killed after the test */
function startCli(t, cwd, args) {
  const child = spawn(process.execPath, [CLI, "dashboard", ...args], { cwd, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  child.stdout.on("data", (chunk) => { out += chunk; });
  child.stderr.on("data", (chunk) => { out += chunk; });
  t.after(async () => { try { child.kill(); } catch { /* already gone */ } if (child.exitCode === null && child.signalCode === null) await exited; });
  const exited = new Promise((resolve) => child.on("exit", (code) => resolve(code)));
  return { child, output: () => out, exited };
}

async function until(check, what, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; await pause(100)) { const value = check(); if (value) return value; }
  throw new Error(`timed out waiting for ${what}`);
}

const pidFile = (main) => path.join(main, ".trickster", "dashboard.json");
const readPid = (main) => { try { return JSON.parse(fs.readFileSync(pidFile(main), "utf8")); } catch { return null; } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };
/**
 * resolves once a dashboard started by startCli is gone: its own exit event, never its pid, which Windows may give to
 * another process as soon as this test has reaped it (#452)
 */
async function gone(run, what, ms = 20000) {
  let timer;
  const late = new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error(`timed out waiting for ${what}`)), ms); });
  try { await Promise.race([run.exited, late]); } finally { clearTimeout(timer); }
}

test("a stopped dashboard counts as gone even when Windows already gave its pid to another process", async () => {
  // the test's own pid stands for the reused one: alive, but no longer the dashboard that exited
  const stopped = { child: { pid: process.pid }, exited: Promise.resolve(1) };
  await gone(stopped, "the stopped dashboard gone", 1000);
});

test("trickster dashboard: prints the URL and the token, writes its pid file; a second start finds it; --restart replaces it", async (t) => {
  const p = where(t);
  const first = startCli(t, p.main, ["--port", "0"]);
  const one = await until(() => readPid(p.main), "the pid file");
  assert.equal(one.pid, first.child.pid);
  await until(() => /http:\/\/127\.0\.0\.1:\d+\//.test(first.output()) && /token/i.test(first.output()), "the URL and token printed");
  assert.match(first.output(), new RegExp(`http://127\\.0\\.0\\.1:${one.port}/`));
  assert.ok(first.output().includes(one.token), "the printed token is the pid file's");
  const again = startCli(t, p.main, ["--port", "0"]);
  assert.equal(await again.exited, 0);
  assert.match(again.output(), /already running/i);
  assert.equal(readPid(p.main).pid, one.pid);
  const second = startCli(t, p.main, ["--restart", "--port", "0"]);
  const two = await until(() => { const now = readPid(p.main); return now && now.pid !== one.pid ? now : null; }, "the new pid");
  assert.equal(two.pid, second.child.pid);
  await gone(first, "the old dashboard gone");
  assert.notEqual(two.token, one.token);
  const ping = await new Promise((resolve, reject) => http.get({ host: "127.0.0.1", port: two.port, path: "/api/ping", headers: { host: `127.0.0.1:${two.port}` } }, (res) => resolve(res.statusCode)).on("error", reject));
  assert.equal(ping, 200);
  second.child.kill();
  await second.exited;
});

test("ping answers the dashboard's pid and its main checkout", async (t) => {
  const p = where(t);
  const dashboard = lib("dashboard", "server.js").createDashboard({ root: p.main, port: 0, user: "alice" });
  await dashboard.listen(); t.after(() => dashboard.close());
  const answer = await lib("dashboard", "launch.js").ping(dashboard.address().port);
  assert.equal(answer.pid, process.pid);
  assert.equal(fs.realpathSync.native(answer.main).toLowerCase(), fs.realpathSync.native(p.main).toLowerCase());
});

test("a pid file naming a reused pid and another clone's dashboard on its port: neither trusted nor killed", async (t) => {
  const mine = where(t); const other = where(t);
  const dashboard = lib("dashboard", "server.js").createDashboard({ root: other.main, port: 0, token: "other-clone-token", user: "bob" }); // trickster: allow-secret (a test token)
  await dashboard.listen(); t.after(() => dashboard.close());
  const port = dashboard.address().port;
  // a live process that is no dashboard holds the old pid
  const bystander = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { windowsHide: true, stdio: "ignore" });
  t.after(() => { try { bystander.kill(); } catch { /* gone */ } });
  fs.mkdirSync(path.dirname(pidFile(mine.main)), { recursive: true });
  const stale = { pid: bystander.pid, port, url: `http://127.0.0.1:${port}/`, token: "other-clone-token" }; // trickster: allow-secret (a test token)
  fs.writeFileSync(pidFile(mine.main), JSON.stringify(stale));
  const start = startCli(t, mine.main, ["--port", "0"]);
  const own = await until(() => { const now = readPid(mine.main); return now && now.pid === start.child.pid ? now : null; }, "its own pid file");
  assert.doesNotMatch(start.output(), /already running|other-clone-token/);
  assert.notEqual(own.port, port);
  start.child.kill(); await start.exited;
  fs.writeFileSync(pidFile(mine.main), JSON.stringify(stale));
  const restart = startCli(t, mine.main, ["--restart", "--port", "0"]);
  await until(() => { const now = readPid(mine.main); return now && now.pid === restart.child.pid ? now : null; }, "the restarted pid file");
  assert.ok(alive(bystander.pid), "the unrelated process was not killed");
  restart.child.kill(); await restart.exited;
});
