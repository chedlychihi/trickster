// Story #340 (docs/specs/worker-reaper.md): a hard-killed lane worker leaves no lane processes behind; the runner kills the
// lane's tree at a result-less close. Every scenario runs a runner script in its own process (outside the checkout): it patches
// child_process.spawn before runner.js loads (to learn the worker's pid, or to swap in a fake worker), may stub process-start.js
// in require.cache, and calls attempt(). The fake kill TRICKSTER_TREE_KILL appends each call to kills.log.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.join(__dirname, "..", "..");
const J = JSON.stringify;
const S = "100000000000000000"; // the start a worker sends; a stub returning it matches (sameStart), OTHER differs by far more than 2 s
const OTHER = "900000000000000000";
const DEAD = 2 ** 31 - 2; // above any live pid, below the accepted limit: pidAlive is false
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };
const until = async (check, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (check()) return true; await delay(100); } return check(); };
const lines = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean) : []);
const SLEEP = "setTimeout(() => {}, 60000);\n"; // a sleeper ends itself, so a failing run leaves nothing for long

/** Starts the runner script; o: messages (a fake worker sends them), children (sleepers the fake worker starts), stub (what
 * processStart answers), fakeKill (default true), throws, lane + abort (a real worker). Returns the handles the test reads. */
function start(t, o = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster reaper é ü "));
  const put = (name, text) => { const file = path.join(dir, name); fs.writeFileSync(file, text); return file; };
  const at = (name) => path.join(dir, name);
  const sleeper = put("sleeper.js", SLEEP);
  put("kill.js", `const fs = require("node:fs"), path = require("node:path"); const D = ${J(dir)};
exports.waitMs = 300;
exports.kill = (pid) => {
  fs.appendFileSync(path.join(D, "kills.log"), pid + "\\n");
  if (fs.existsSync(path.join(D, "throw"))) throw new Error("fake kill failed");
  if (fs.existsSync(path.join(D, "nokill"))) return [pid]; // a survivor
  const pids = [pid]; for (const f of ["lane.pid", "server.pid"]) try { pids.push(Number(fs.readFileSync(path.join(D, f), "utf8"))); } catch { /* none yet */ }
  for (const p of pids) try { process.kill(p, "SIGKILL"); } catch { /* gone */ }
  return pids;
};\n`);
  if (o.throws) put("throw", "");
  if (o.survives) put("nokill", "");
  const fake = o.messages ? put("fake-worker.js", `const fs = require("node:fs"), cp = require("node:child_process");
const kids = []; for (let i = 0; i < ${o.children || 0}; i += 1) { const k = cp.spawn(process.execPath, [${J(sleeper)}], { stdio: "ignore", detached: true, windowsHide: true }); k.unref(); kids.push(k.pid); }
fs.writeFileSync(${J(at("children.json"))}, JSON.stringify(kids));
const sub = (v) => ({ $RUNNER: process.ppid, $WORKER: process.pid, $CHILD0: kids[0], $CHILD1: kids[1] })[v] ?? v;
// ends only once the runner handled every message: Linux's childOf reads the sleeper's parent, so this worker must still live
const end = () => { const limit = Date.now() + 20000; setInterval(() => {
  if (Date.now() > limit || (fs.existsSync(${J(at("handled"))}) && Number(fs.readFileSync(${J(at("handled"))}, "utf8")) >= ${o.messages.length})) process.exit(0);
}, 10); };
process.once("message", () => { let i = 0; const next = () => {
  if (i >= ${o.messages.length}) return end();
  const m = ${J(o.messages)}[i++];
  process.send(m.result ? { code: 0, output: "" } : m.error ? { error: "spawn failed" } : { lanePid: sub(m.lanePid), start: m.start }, next);
}; next(); });\n`) : null;
  if (o.laneScript) put("lane.js", o.laneScript);
  const lane = o.laneScript ? { name: "t", command: "x", executable: process.execPath, args: [at("lane.js")], timeoutMinutes: 1, ...(typeof o.lane === "function" ? o.lane(dir) : o.lane) } : { name: "t", command: "x" };
  const harness = put("harness.js", `const fs = require("node:fs"), path = require("node:path"), cp = require("node:child_process");
const real = cp.spawn;
cp.spawn = function (file, args, opts) {
  const worker = String(args?.[0]).endsWith("worker.js");
  const child = real.call(this, file, worker && ${J(fake)} ? [${J(fake)}] : args, opts);
  if (worker) fs.writeFileSync(${J(at("worker.pid"))}, String(child.pid));
  let handled = 0; // written after the runner's own message handlers ran
  if (worker) child.on("message", () => { handled += 1; const n = String(handled); setImmediate(() => fs.writeFileSync(${J(at("handled"))}, n)); });
  return child;
};
if (${J(o.stub ?? null)}) {
  const mod = ${J(path.join(ROOT, "scripts", "lib", "process-start.js"))}; const orig = require(mod);
  require.cache[require.resolve(mod)].exports = { ...orig, processStart: async (pid) => { fs.appendFileSync(${J(at("starts.log"))}, pid + "\\n"); return ${J(o.stub ?? null)}; } };
}
const ac = new AbortController();
if (${J(!!o.abort)}) { const timer = setInterval(() => { if (fs.existsSync(${J(at("lane.pid"))})) { clearInterval(timer); ac.abort(); } }, 50); }
require(${J(path.join(ROOT, "scripts", "lanes", "runner.js"))}).attempt(${J(dir)}, ${J(lane)}, { ...process.env }, ac.signal)
  .then((r) => fs.writeFileSync(${J(at("result.json"))}, JSON.stringify({ status: r.status, reason: r.reason, error: r.error })));\n`);
  const env = { ...process.env, TEMP: dir, TMP: dir, TMPDIR: dir };
  if (o.fakeKill !== false) env.TRICKSTER_TREE_KILL = at("kill.js");
  const proc = spawn(process.execPath, [harness], { env, stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  let stderr = "";
  proc.stderr.on("data", (chunk) => { stderr += chunk; });
  const done = new Promise((resolve) => proc.on("exit", resolve));
  const pids = () => [...["worker.pid", "lane.pid", "server.pid"].map((n) => Number(lines(at(n))[0])), ...(fs.existsSync(at("children.json")) ? JSON.parse(fs.readFileSync(at("children.json"), "utf8")) : [])].filter(Boolean);
  t.after(() => {
    try { proc.kill("SIGKILL"); } catch { /* gone */ }
    for (const pid of pids()) try { process.kill(pid, "SIGKILL"); } catch { /* gone */ }
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ }
  });
  return { dir, at, put, done, stderr: () => stderr, kills: () => lines(at("kills.log")), starts: () => lines(at("starts.log")), pids,
    children: () => JSON.parse(fs.readFileSync(at("children.json"), "utf8")), result: () => JSON.parse(fs.readFileSync(at("result.json"), "utf8")) };
}

/** One scenario to its end */
async function run(t, o) { const r = start(t, o); await r.done; return r; }
const live = { messages: [{ lanePid: "$CHILD0", start: S }], children: 1, stub: S };
/** The control: a live child with a matching start and no result is killed, so a "nothing killed" check is not vacuous */
async function killsTheControl(t) { const r = await run(t, live); assert.deepEqual(r.kills(), [String(r.children()[0])], "a live matching pid is killed at a result-less close"); }

// a lane that starts a grandchild and sleeps; its pid files let the test find them
const LANE = `const fs = require("node:fs"), cp = require("node:child_process"), path = require("node:path");
fs.writeFileSync(path.join(__dirname, "lane.pid"), String(process.pid));
const server = cp.spawn(process.execPath, [path.join(__dirname, "sleeper.js")], { stdio: "ignore", windowsHide: true }); // Windows: the worker's job ends both when the worker dies (a breakaway grandchild is the Known gap)
fs.writeFileSync(path.join(__dirname, "server.pid"), String(server.pid));
setTimeout(() => {}, 25000);\n`;
/** A real worker with a lane that has a grandchild; the runner script learns the worker's pid */
const real = (t, o = {}) => start(t, { laneScript: LANE, ...o });
const lanePids = (r) => ["lane.pid", "server.pid"].map((n) => Number(lines(r.at(n))[0])).filter(Boolean);

test("a hard-killed worker leaves no lane process", { timeout: 120000 }, async (t) => {
  const r = real(t, { fakeKill: false });
  assert.ok(await until(() => lanePids(r).length === 2 && lines(r.at("worker.pid")).length, 30000), "the lane and its grandchild started");
  const [lane, server] = lanePids(r);
  process.kill(Number(lines(r.at("worker.pid"))[0]), "SIGKILL");
  assert.ok(await until(() => !alive(lane) && !alive(server), 45000), `still alive after the worker died: lane ${alive(lane)}, grandchild ${alive(server)}`);
});

test("a lane that ends normally is never killed", { timeout: 90000 }, async (t) => {
  await killsTheControl(t);
  const r = await run(t, { ...live, messages: [{ lanePid: "$CHILD0", start: S }, { result: true }] });
  assert.deepEqual(r.kills(), [], "a lane with a result is not reaped");
});

test("a pid with another start is not killed", { timeout: 90000 }, async (t) => {
  await killsTheControl(t);
  const r = await run(t, { ...live, stub: OTHER });
  assert.deepEqual(r.kills(), []);
  assert.equal(r.starts().length, 1, "the start is read once, at close");
});

test("a dead pid is not killed and prints nothing", { timeout: 90000 }, async (t) => {
  await killsTheControl(t);
  const r = await run(t, { messages: [{ lanePid: DEAD, start: S }], stub: S });
  assert.deepEqual(r.kills(), []);
  assert.doesNotMatch(r.stderr(), /lane process/);
});

test("bad lanePid values are refused", { timeout: 180000 }, async (t) => {
  await killsTheControl(t);
  // Linux checks the parent: a live pid that is nobody's child but this test's is refused too
  let stranger = null;
  if (process.platform === "linux") stranger = spawn(process.execPath, [start(t, {}).at("sleeper.js")], { stdio: "ignore", detached: true });
  t.after(() => { try { if (stranger) stranger.kill("SIGKILL"); } catch { /* gone */ } });
  const values = ["$RUNNER", "$WORKER", 2 ** 31, 1.5, "7", 0, -5, ...(stranger ? [stranger.pid] : [])];
  for (const value of values) {
    const r = await run(t, { messages: [{ lanePid: value, start: S }], children: 1, stub: S });
    assert.deepEqual(r.kills(), [], `lanePid ${J(value)} was killed`);
  }
});

test("only the first lanePid counts", { timeout: 90000 }, async (t) => {
  const r = await run(t, { messages: [{ lanePid: "$CHILD0", start: S }, { lanePid: "$CHILD1", start: S }], children: 2, stub: S });
  assert.deepEqual(r.kills(), [String(r.children()[0])], "only the first pid is killed");
  assert.ok(alive(r.children()[1]), "the second pid is untouched");
});

test("a failed kill gives one stderr line", { timeout: 90000 }, async (t) => {
  const r = await run(t, { ...live, throws: true });
  assert.equal(r.result().status, "red");
  const found = r.stderr().match(/lane process \d+ left[^\n]*/g) || [];
  assert.equal(found.length, 1, `stderr: ${r.stderr()}`);
  assert.match(found[0], new RegExp(`lane process ${r.children()[0]} left`));
});

test("a survivor message names the pids", { timeout: 90000 }, async (t) => {
  const r = await run(t, { ...live, survives: true });
  const found = r.stderr().match(/lane process \d+ left[^\n]*/g) || [];
  assert.equal(found.length, 1, `stderr: ${r.stderr()}`);
  assert.match(found[0], new RegExp(`: ${r.children()[0]}$`), "the surviving pid is named");
  assert.doesNotMatch(r.stderr(), /is not defined/);
});

test("a lane timeout is killed by the worker only", { timeout: 90000 }, async (t) => {
  const r = real(t, { lane: { timeoutMinutes: 0.02 } });
  await r.done;
  assert.equal(r.result().reason, "timeout");
  assert.equal(r.kills().length, 1, "one kill, the worker's: the runner reaps nothing after a result");
  assert.doesNotMatch(r.stderr(), /lane process/);
});

test("a backgrounded server with no shell", { timeout: 120000 }, async (t) => {
  // the shell's command ends but its server holds the output pipe, so the worker has no close yet when it is killed
  const script = `const fs = require("node:fs"), cp = require("node:child_process"), path = require("node:path");
const s = cp.spawn(process.execPath, [path.join(__dirname, "sleeper.js")], { stdio: ["ignore", "inherit", "inherit"], windowsHide: true });
fs.writeFileSync(path.join(__dirname, "server.pid"), String(s.pid));\n`;
  const r = start(t, { laneScript: script, fakeKill: false, lane: (dir) => ({ executable: undefined, args: undefined, command: `"${process.execPath}" "${path.join(dir, "lane.js")}"` }) });
  assert.ok(await until(() => lines(r.at("server.pid")).length && lines(r.at("worker.pid")).length, 30000), "the server started");
  const server = Number(lines(r.at("server.pid"))[0]);
  process.kill(Number(lines(r.at("worker.pid"))[0]), "SIGKILL");
  if (process.platform === "win32") { await r.done; assert.ok(alive(server), "Windows: a server whose shell is gone runs on (Known gap)"); }
  else assert.ok(await until(() => !alive(server), 20000), "POSIX: the group kill ended the server");
});

test("{stop} or abort with a live lane is killed by abandon() only", { timeout: 90000 }, async (t) => {
  const r = real(t, { abort: true });
  await r.done;
  assert.equal(r.result().status, "stopped");
  assert.equal(r.kills().length, 1, "one kill, abandon()'s");
  assert.doesNotMatch(r.stderr(), /lane process/);
});

test("lanePid after the result is ignored", { timeout: 90000 }, async (t) => {
  await killsTheControl(t);
  const r = await run(t, { ...live, messages: [{ result: true }, { lanePid: "$CHILD0", start: S }] });
  assert.deepEqual(r.kills(), []);
});

test("lanePid then a spawn error is never killed", { timeout: 90000 }, async (t) => {
  await killsTheControl(t);
  const r = await run(t, { ...live, messages: [{ lanePid: "$CHILD0", start: S }, { error: true }] });
  assert.deepEqual(r.kills(), []);
});
