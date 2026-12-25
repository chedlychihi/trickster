// #920 (docs/specs/own-cleanup.md value 7, "a program that outlives its starter"): such a program gets the system's temp values back and makes
// its own folder, so it still has one when its starter has ended. Interface: the comment block of test/unit/own-temp.test.js.
// Tested through what is passed to the child: backgroundEnv, scripts/lanes/why.js and scripts/ship/auto-ship.js (spawn is a stand-in, no
// program starts, no dashboard). Not tested here: scripts/dashboard/ensure.js, self-update.js and hooks/setup-check.js (they would start the dashboard).
const test = require("node:test");
const assert = require("node:assert/strict");
const childProcess = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { project, minimalConfig, ROOT } = require("../helpers/project");
const { approving } = require("../helpers/review-hook");
const { scene, same } = require("../helpers/own-temp");

/** the variables of a run under a starter's folder `run`, set in this process and put back after the test */
function starting(t, s) {
  const run = path.join(s.base, "starter run é");
  fs.mkdirSync(run);
  const values = { TEMP: run, TMP: run, TMPDIR: run, TRICKSTER_RUN_TEMP: run, TRICKSTER_SYSTEM_TEMP: JSON.stringify({ TEMP: s.system, TMP: s.system, TMPDIR: s.system }) };
  const before = Object.fromEntries(Object.keys(values).map((name) => [name, process.env[name]]));
  t.after(() => { for (const [name, value] of Object.entries(before)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; } });
  Object.assign(process.env, values);
  return run;
}
/** `spawn` replaced by a recorder: the arguments of its calls, no program started */
function recording(t) {
  const calls = [];
  t.mock.method(childProcess, "spawn", (...args) => { calls.push(args); return { pid: 2147483000, on() {}, unref() {}, once() {} }; });
  return calls;
}
const gotBack = (env, s, run) => {
  assert.ok(same(env.TEMP, s.system), `TEMP is the system's, not ${env.TEMP}`);
  assert.ok(same(env.TMP, s.system), `TMP is the system's, not ${env.TMP}`);
  assert.ok(env.TMPDIR === undefined || same(env.TMPDIR, s.system), "TMPDIR is the system's or unset");
  assert.notEqual(env.TRICKSTER_RUN_TEMP, run, "the starter's folder is not handed on");
  assert.ok(env.PATH || env.Path, "the rest of the environment still passes");
};

test("a program that outlives its starter makes its own folder and still has it after the starter ended", { timeout: 120000 }, async (t) => {
  const p = project(t), s = scene(t);
  const starter = await s.start("detach", p.main);
  const kid = starter.lines.at(-1).kid;
  s.pids.push(kid.pid);
  assert.equal(starter.code, 0);
  assert.ok(same(kid.startTemp, s.system), "it started with the system's temp values");
  assert.notEqual(kid.dir, starter.info.dir, "its own folder, not its starter's");
  assert.equal(kid.owned, true);
  assert.ok(same(kid.tmp, kid.dir), "its os.tmpdir() is its own folder");
  assert.equal(fs.existsSync(starter.info.dir), false, "the starter's folder went when it ended");
  assert.ok(fs.statSync(kid.dir).isDirectory(), "the program still has its folder");
  assert.doesNotThrow(() => process.kill(kid.pid, 0), "and it still runs");
});

test("scripts/lanes/why.js starts its background diagnostic with the system's temp values", { timeout: 120000 }, (t) => {
  const p = project(t, { config: minimalConfig({ tests: { onFinding: "story" } }) }), s = scene(t);
  const ctx = require(path.join(ROOT, "scripts", "ship", "context")).context(p.main);
  fs.mkdirSync(ctx.trust, { recursive: true });
  fs.writeFileSync(path.join(ctx.trust, "test-history.json"), JSON.stringify({ reported: { "slow test/a.test.js": "2026-12-01" }, diagnosed: {}, files: { "test/a.test.js": { runs: [{ ms: 5000 }] } } }));
  const run = starting(t, s), calls = recording(t);
  require(path.join(ROOT, "scripts", "lanes", "why")).startBatch(p.main);
  assert.equal(calls.length, 1, "the diagnostic was started");
  assert.equal(calls[0][2].detached, true);
  gotBack(calls[0][2].env, s, run);
});

test("scripts/ship/auto-ship.js starts the detached ship with the system's temp values", { timeout: 120000 }, (t) => {
  const p = approving(t), s = scene(t);
  const file = path.join(ROOT, "scripts", "ship", "auto-ship.js");
  const calls = recording(t);
  delete require.cache[file]; // loaded again, so that it takes the recorder as its spawn
  t.after(() => { delete require.cache[file]; });
  const run = starting(t, s);
  const ctx = require(path.join(ROOT, "scripts", "ship", "context")).context(p.main);
  const store = require(path.join(ROOT, "scripts", "story", "store")).openStore(ctx.root, { config: ctx.config });
  // a ship is due only once the head is approved (#1256, local route)
  const head = require("node:child_process").execFileSync("git", ["rev-parse", "HEAD"], { cwd: p.wt, encoding: "utf8", windowsHide: true }).trim();
  require(path.join(ROOT, "scripts", "story", "facts")).appendFact(path.join(store.dir, "facts.jsonl"), { story: "1", kind: "approved", by: "reviewer", data: { sha: head } });
  const line = require(file).autoShip(ctx.root, store, 1);
  assert.match(line, /ship of feature\/x started/, line);
  const ship = calls.find((call) => call[1].includes("ship"));
  assert.ok(ship, "the ship was started");
  assert.equal(ship[2].detached, true);
  assert.ok(ship[2].env, "an environment is passed, never the starter's own");
  gotBack(ship[2].env, s, run);
});

test("scripts/dashboard/key-cli.js opens the browser with the system's temp values: it lives on after the command", { timeout: 120000 }, (t) => {
  const s = scene(t), file = path.join(ROOT, "scripts", "dashboard", "key-cli.js"), calls = recording(t);
  delete require.cache[file]; // loaded again, so that it takes the recorder as its spawn
  t.after(() => { delete require.cache[file]; });
  const run = starting(t, s);
  const { TRICKSTER_OPEN, ...env } = process.env;
  require(file).openUrl("http://127.0.0.1:1/", env);
  assert.equal(calls.length, 1, "the opener was started");
  assert.ok(calls[0][2].env, "an environment is passed, never the starter's own");
  gotBack(calls[0][2].env, s, run);
});
