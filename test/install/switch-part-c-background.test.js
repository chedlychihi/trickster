// #377 fix round 2 (docs/specs/switch-part-c.md; security review F5, F6): what session start leaves running in the
// background gets a scrubbed environment and below-normal priority (scripts/lib/background.js); the dashboard's pin
// watch retries a copy that failed its check once, so a fixed copy is picked up. The switch-part-c-start file is at its
// size limit, so these live here. Every child a test starts is stopped by its pid in t.after.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { project, killIfOurs, ROOT } = require("../helpers/project");
const { scaled } = require("../../scripts/lib/load-factor");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const SHA = "a".repeat(64);
const B = "b".repeat(64);

async function until(check, ms = scaled(20000), why = "condition") {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 20))) if (check()) return;
  throw new Error(`timed out waiting for ${why}`);
}

test("background env: keeps PATH, trickster's own and gh's login variables, drops the rest", { timeout: 20000 }, () => {
  const env = lib("lib", "background.js").backgroundEnv({ PATH: "p", TRICKSTER_PARENT_PID: "1", GH_TOKEN: "g", AWS_SECRET_ACCESS_KEY: "s" });
  assert.deepEqual([env.PATH, env.TRICKSTER_PARENT_PID, env.GH_TOKEN, env.AWS_SECRET_ACCESS_KEY], ["p", "1", "g", undefined]);
});

test("background env: { gh: false } drops the GitHub tokens, { trickster: false } trickster's variables (R3-1)", { timeout: 20000 }, () => {
  const all = { PATH: "p", TRICKSTER_LOAD_FACTOR: "1", GH_TOKEN: "g", GITHUB_TOKEN: "g", GH_ENTERPRISE_TOKEN: "g" };
  const { backgroundEnv } = lib("lib", "background.js");
  const pick = (env) => [env.PATH, env.TRICKSTER_LOAD_FACTOR, env.GH_TOKEN, env.GITHUB_TOKEN, env.GH_ENTERPRISE_TOKEN];
  assert.deepEqual(pick(backgroundEnv(all, { gh: false })), ["p", "1", undefined, undefined, undefined]);
  assert.deepEqual(pick(backgroundEnv(all, { gh: false, trickster: false })), ["p", undefined, undefined, undefined, undefined]);
});

test("background env: keeps the proxy, CA and Linux keyring variables in either case (round 4)", { timeout: 20000 }, () => {
  const names = ["HTTP_PROXY", "https_proxy", "NO_PROXY", "no_proxy", "SSL_CERT_FILE", "SSL_CERT_DIR", "NODE_EXTRA_CA_CERTS", "DBUS_SESSION_BUS_ADDRESS", "XDG_RUNTIME_DIR"];
  const env = lib("lib", "background.js").backgroundEnv(Object.fromEntries(names.map((name) => [name, "v"])), { gh: false, trickster: false });
  assert.deepEqual(names.filter((name) => env[name] !== "v"), []);
});

test("fake gh: without FAKE_GH_FILE it writes no `undefined.calls` (round 4)", { timeout: 30000 }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trk fake gh é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* left in temp */ } });
  const env = { ...process.env };
  delete env.FAKE_GH_FILE;
  require("node:child_process").spawnSync(process.execPath, [path.join(ROOT, "test", "helpers", "fake-gh.js"), "auth", "status"], { cwd: dir, env, windowsHide: true, timeout: 20000 });
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("setup runner: the check runs without the session's other variables or a GitHub token, below normal priority", { timeout: scaled(60000) }, async (t) => {
  let p;
  // before project(): t.after runs in order, so the folder is still there for the sweep (seen: unset if setup failed)
  t.after(() => { let pid = null; try { pid = JSON.parse(fs.readFileSync(seen, "utf8")).pid; } catch { /* never started */ } if (p) killIfOurs([pid], p.dir); });
  p = project(t);
  const state = path.join(p.main, ".trickster");
  fs.mkdirSync(state, { recursive: true });
  const seen = path.join(p.dir, "seen é.json");
  const script = path.join(p.dir, "fake check.js");
  fs.writeFileSync(script, `require("fs").writeFileSync(${JSON.stringify(seen)}, JSON.stringify({ pid: process.pid, keys: Object.keys(process.env), priority: require("os").getPriority() }));
process.stdout.write(JSON.stringify({ checks: [], tools: [] }));
`);
  for (const name of ["AWS_SECRET_ACCESS_KEY", "GH_TOKEN"]) {
    const before = process.env[name];
    process.env[name] = "secret";
    t.after(() => { if (before === undefined) delete process.env[name]; else process.env[name] = before; });
  }
  await lib("hooks", "setup-check.js").startSetupCheck({ root: p.main, state, mode: "Normal", budgetMs: 200, timeoutMs: scaled(30000), check: [process.execPath, script] });
  let found = null;
  await until(() => { try { found = JSON.parse(fs.readFileSync(seen, "utf8")); return true; } catch { return false; } }, undefined, "the check's whole report");
  assert.ok(!found.keys.includes("AWS_SECRET_ACCESS_KEY") && !found.keys.includes("GH_TOKEN"), found.keys.join(", "));
  assert.equal(found.priority, os.constants.priority.PRIORITY_BELOW_NORMAL);
});

/** watchPin with a pin record that names B and checks answering from `answers` (then a good copy of B) */
function pinWatch(t, answers) {
  const counts = { reads: 0, checks: 0 };
  const started = [];
  const timer = lib("dashboard", "self-update.js").watchPin({ main: "unused", running: SHA, everyMs: 20,
    read: () => { counts.reads += 1; return { saved: B }; },
    check: () => { counts.checks += 1; return answers.shift() ?? { dir: "x", sha: B }; },
    start: (main, pinned) => started.push(pinned.sha) });
  t.after(() => clearInterval(timer));
  return { counts, started };
}

test("self-update: a copy that failed its check is tried once more, and a fixed copy is picked up (security F6)", { timeout: scaled(30000) }, async (t) => {
  const w = pinWatch(t, [{ problem: "the pinned package fails its SHA check" }]);
  await until(() => w.started.length === 1, undefined, "the fixed copy to start");
  assert.deepEqual([w.started, w.counts.checks], [[B], 2]);
});

test("self-update: a copy that fails twice is given up, never started", { timeout: scaled(30000) }, async (t) => {
  const w = pinWatch(t, [{ problem: "fails" }, { problem: "fails" }]);
  await until(() => w.counts.reads >= 8, undefined, "a few more pin checks");
  assert.deepEqual([w.started, w.counts.checks], [[], 2]);
});

// A1 under load (#377): a below-normal dashboard can take over 20 s to start, so ensure waits on what happens (its pid
// file, or the dashboard's exit) with headroom, never on a fixed 20 s
test("ensure: a dashboard that exits before it starts is named as such, with its exit code", { timeout: scaled(120000) }, async (t) => {
  const p = project(t);
  const state = path.join(p.main, ".trickster");
  const code = path.join(p.dir, "copy é");
  fs.mkdirSync(path.join(code, "bin"), { recursive: true });
  fs.writeFileSync(path.join(code, "bin", "trickster.js"), "process.exitCode = 3;\n");
  const done = await lib("dashboard", "ensure.js").ensureDashboard({ main: p.main, state, mode: "Normal", code: { dir: code, sha: SHA } });
  assert.equal(done.action, "failed");
  assert.match(done.line, /exited \(code 3\)/);
});

// Security round 4 lows (#377): the lock outlasts a holder's longest hold; a start that timed out leaves no child; a
// spawn that failed is named, never taken for a start
// the clock is moved, not waited on: Date.now jumps past a holder's longest hold while the lock is still held
test("ensure: a second ensure waits for the lock longer than the first can hold it (stop + start)", { timeout: scaled(30000) }, async (t) => {
  const p = project(t);
  const state = path.join(p.main, ".trickster");
  const { ensureDashboard, waits } = lib("dashboard", "ensure.js");
  const held = await lib("lib", "artifacts.js").tryMachineLock(path.join(state, "dashboard-ensure.lock"), {});
  t.after(() => held.release?.());
  const realNow = Date.now.bind(Date);
  let skip = 0;
  let tries = 0; // ensure.js's clock reads after the jump: each failed lock try reads it once
  t.mock.method(Date, "now", () => { if (skip && /ensure\.js/.test(new Error().stack)) tries += 1; return realNow() + skip; });
  const launcher = { alive: () => false, ping: async () => null, stop: async () => {}, start: async () => ({ pid: 1, port: 1, url: "http://started" }) };
  const done = ensureDashboard({ main: p.main, state, mode: "Normal", code: { dir: p.dir, sha: SHA }, launcher });
  skip = scaled(waits.stop) + scaled(waits.start) + 1000;
  await until(() => tries >= 3, scaled(20000), "lock tries past the holder's longest hold");
  await held.release();
  assert.deepEqual(await done, { action: "started", line: "Dashboard: http://started" });
});

test("ensure: a dashboard that neither starts nor exits within the start wait is stopped", { timeout: scaled(60000) }, async (t) => {
  let p;
  const pids = [];
  t.after(() => { if (p) killIfOurs(pids, p.dir); }); // before project(): t.after runs in order
  p = project(t);
  const state = path.join(p.main, ".trickster");
  const code = path.join(p.dir, "copy é");
  const pidFile = path.join(code, "child pid");
  fs.mkdirSync(path.join(code, "bin"), { recursive: true });
  fs.writeFileSync(path.join(code, "bin", "trickster.js"), `require("node:fs").writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setInterval(() => {}, 1000);\n`);
  // the real start wait holds under load; the clock jumps past it only once the child is up, so the normal case is fast
  const { realLauncher, waits } = lib("dashboard", "ensure.js");
  const realNow = Date.now.bind(Date);
  const clock = t.mock.method(Date, "now", () => realNow() + (fs.existsSync(pidFile) ? scaled(waits.start) : 0));
  await assert.rejects(realLauncher(state).start(p.main, { dir: code, sha: SHA }), /did not start/);
  clock.mock.restore();
  pids.push(Number(fs.readFileSync(pidFile, "utf8")));
  await until(() => !lib("lib", "parent-watch.js").pidAlive(pids[0]), undefined, "the child to be stopped");
});

test("ensure: a dashboard that could not be spawned is named by its error", { timeout: scaled(60000) }, async (t) => {
  const p = project(t);
  const missing = path.join(p.dir, "no such main ü");
  const { realLauncher } = lib("dashboard", "ensure.js");
  await assert.rejects(realLauncher(path.join(p.main, ".trickster")).start(missing, { dir: p.dir, sha: SHA }), /the dashboard .*ENOENT.* before it started/);
});
