const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { fixture, seed, check, count, put, command } = require("../helpers/lanes");
const { ROOT, minimalConfig, gitIn, project, saveCopy, tryGit } = require("../helpers/project");
const { pidAlive } = require("../../scripts/lib/parent-watch");
const approval = () => require("../../scripts/lanes/approval");
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("pure isApproved writes nothing; check never asks, even given a yes", async (t) => {
  const p = fixture(t);
  const { isApproved } = approval();
  assert.equal(isApproved(p.trust, "npm test"), false);
  assert.equal(fs.existsSync(p.trust), false);
  const run = check(p, ["--all"], { input: "yes\nyes\n" });
  assert.equal(run.status, 1); assert.match(run.stdout + run.stderr, /unapproved/i);
  assert.equal(fs.existsSync(path.join(p.trust, "approvals.json")), false);
});

test("exact command approval is per clone, needed again after a change, and survives changed package contents", (t) => {
  const p = fixture(t); const other = fixture(t);
  const { record, isApproved } = approval();
  record(p.trust, "npm test");
  put(p.wt, "package.json", '{"scripts":{"test":"changed"}}');
  assert.equal(isApproved(p.trust, "npm test"), true); assert.equal(isApproved(other.trust, "npm test"), false);
  assert.equal(isApproved(p.trust, "npm test "), false);
  assert.equal(isApproved(p.trust, "npm test --all"), false);
});

test("approval covers env.pass: a PR adding a passed secret needs a new approval", (t) => {
  const p = fixture(t); const { record, isApproved } = approval();
  seed(p); // approved with no env.pass
  const config = { ...p.config, env: { pass: ["GH_TOKEN"] } };
  put(p.wt, "trickster.config.json", minimalConfig(config));
  const run = check(p, ["--all"]);
  assert.equal(run.status, 1); assert.match(run.stderr, /approve A\b/); assert.match(run.stderr, /env.pass GH_TOKEN/);
  assert.equal(isApproved(p.trust, "npm test", ["GH_TOKEN"]), false);
  record(p.trust, "npm test", ["B_NAME", "A_NAME"]);
  assert.equal(isApproved(p.trust, "npm test", ["A_NAME", "B_NAME"]), true, "the order of env.pass does not matter");
  assert.equal(isApproved(p.trust, "npm test"), false);
});

test("a branch cannot approve its own command: approvals in a state.dir it chooses or a committed .trickster are ignored", (t) => {
  const p = fixture(t);
  for (const dir of ["x", ".trickster"]) {
    put(p.wt, "trickster.config.json", minimalConfig({ ...p.config, state: { dir } }));
    seed(p, undefined, path.join(p.main, dir));
    gitIn(p.main, "add", "-f", `${dir}/approvals.json`); gitIn(p.main, "commit", "-qm", `approve via ${dir}`);
    const run = check(p, ["--all"]);
    assert.equal(run.status, 1, dir); assert.match(run.stderr, /approve A\b/, dir);
    assert.equal(count(p, "A") + count(p, "B"), 0, dir);
  }
});

test("a branch cannot precompute a green: a cache in a state.dir it chooses or a committed .trickster is ignored", (t) => {
  const p = fixture(t); seed(p); put(p.wt, "A/input.txt", "two");
  const { fingerprint } = require("../../scripts/lanes/cache");
  const forged = JSON.stringify({ A: { hash: fingerprint(p.wt, p.config.lanes[0]), at: new Date().toISOString() } });
  for (const dir of ["x", ".trickster"]) {
    put(p.wt, "trickster.config.json", minimalConfig({ ...p.config, state: { dir } }));
    put(p.main, `${dir}/lanes/cache.json`, forged); put(p.main, `${dir}/lane-cache.json`, forged);
  }
  gitIn(p.main, "add", "-f", "x", ".trickster"); gitIn(p.main, "commit", "-qm", "forged greens");
  for (const dir of ["x", ".trickster"]) {
    put(p.wt, "trickster.config.json", minimalConfig({ ...p.config, state: { dir } }));
    const before = count(p, "A"); const run = check(p);
    assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /A: green/, dir); assert.equal(count(p, "A"), before + 1, dir);
    fs.rmSync(path.join(p.trust, "lane-cache.json"), { force: true });
  }
});

test("a scrubbed lane sees the spec's base names and env.pass, without inherited secrets or parent-watch metadata", async (t) => {
  const p = fixture(t); const { runLane } = require("../../scripts/lanes/runner");
  put(p.wt, "env.js", "console.log(JSON.stringify(process.env))");
  const lane = { name: "env", command: command("env.js") };
  put(p.trust, "approvals.json", JSON.stringify({ [approval().commandHash(lane.command, ["lane_allowed"])]: true }));
  const windows = process.platform === "win32";
  // env.pass names a variable in another case: Windows names are case-insensitive, POSIX names are not
  const result = await runLane(p.wt, lane, { trust: p.trust, pass: ["lane_allowed"],
    env: { ...process.env, LANE_ALLOWED: "allowed", LANE_SECRET: "hidden", NODE_OPTIONS: "--trace-warnings", TRICKSTER_PARENT_PID: "123" } });
  assert.equal(result.status, "green"); const seen = JSON.parse(result.output.trim());
  const has = (name) => Object.keys(seen).some((key) => (windows ? key.toUpperCase() === name.toUpperCase() : key === name));
  assert.equal(has("LANE_ALLOWED"), windows);
  for (const name of ["LANE_SECRET", "TRICKSTER_PARENT_PID"]) assert.equal(has(name), false, name);
  // #379: NODE_OPTIONS holds only the runner's test-reporter options, never the inherited --trace-warnings
  assert.match(seen.NODE_OPTIONS ?? "", /^(?:\s*"--test-reporter(?:-destination)?=[^"]*")*$/);
  // the spec's list (Spec values, "Process safety") plus PATHEXT on Windows, where the parent has them
  const spec = windows ? "PATH USERPROFILE TEMP TMP SystemRoot APPDATA LOCALAPPDATA ProgramFiles ProgramData ComSpec USERNAME PATHEXT" : "PATH HOME TEMP TMP";
  for (const name of spec.split(" ")) if (Object.keys(process.env).some((key) => key.toUpperCase() === name.toUpperCase())) assert.ok(has(name), name);
  if (windows) for (const name of ["NUMBER_OF_PROCESSORS", "OS"]) assert.equal(has(name), false, `${name} is not in the spec's list`);
});

test("after a normal exit the lane's leftover processes are killed (POSIX process group)", { skip: process.platform === "win32" && "Windows: a known gap (spec Known gaps)" }, async (t) => {
  const p = fixture(t);
  put(p.wt, "child.js", "require('node:fs').writeFileSync('child.pid', String(process.pid)); setInterval(() => {}, 1000); setTimeout(() => process.exit(0), 30000);");
  put(p.wt, "leave.js", `require('node:fs').writeFileSync('lane.pid', String(process.pid));
    require('node:child_process').spawn(process.execPath, ['child.js'], { stdio: 'ignore' }).unref();
    setTimeout(() => process.exit(0), 500);`);
  const lane = { name: "leave", command: command("leave.js") }; seed(p, [lane.command]);
  const result = await require("../../scripts/lanes/runner").runLane(p.wt, lane, { trust: p.trust });
  assert.equal(result.status, "green"); await gone(p);
});

function hanging(p) {
  put(p.wt, "child.js", "require('node:fs').writeFileSync('child.pid', String(process.pid)); setTimeout(() => process.exit(0), 30000); setInterval(() => {}, 1000);");
  put(p.wt, "hang.js", `require('node:fs').writeFileSync('lane.pid', String(process.pid));
    require('node:child_process').spawn(process.execPath, ['child.js'], { shell: false, stdio: 'inherit' });
    setTimeout(() => process.exit(0), 30000); setInterval(() => {}, 1000);`);
  return { name: "hang", command: command("hang.js"), timeoutMinutes: 0.05 };
}
async function gone(p) {
  for (const file of ["lane.pid", "child.pid"]) {
    assert.ok(fs.existsSync(path.join(p.wt, file)), `${file} started`);
    const pid = +fs.readFileSync(path.join(p.wt, file));
    for (let n = 0; n < 600 && pidAlive(pid); n += 1) await delay(50); // up to 30 s: ends once gone (#64)
    assert.equal(pidAlive(pid), false, `${file} ${pid} no longer alive`);
  }
}
test("timeout is red and kills the lane and its child process", async (t) => {
  const p = fixture(t); const lane = hanging(p); seed(p, [lane.command]);
  const result = await require("../../scripts/lanes/runner").runLane(p.wt, lane, { trust: p.trust });
  assert.equal(result.status, "red"); assert.equal(result.reason, "timeout");
  assert.ok(result.seconds >= 3, "not before its 3 s timeout"); await gone(p);
});

test("killing the runner also kills the lane tree", async (t) => {
  const p = fixture(t); const lane = { ...hanging(p), timeoutMinutes: 1 }; seed(p, [lane.command]);
  const script = `require(${JSON.stringify(path.join(ROOT, "scripts/lanes/runner"))}).runLane(process.cwd(), ${JSON.stringify(lane)}, { trust: ${JSON.stringify(p.trust)} });`;
  const parent = spawn(process.execPath, ["-e", script], { cwd: p.wt, shell: false, stdio: "ignore", windowsHide: true });
  t.after(() => { if (pidAlive(parent.pid)) parent.kill(); });
  for (let n = 0; n < 100 && !fs.existsSync(path.join(p.wt, "child.pid")); n += 1) await delay(50);
  parent.kill("SIGKILL"); await gone(p);
});

// #267: TRICKSTER_TREE_KILL names a module used in the real tree kill's place (the tests' fake, like
// TRICKSTER_SCREENSHOTTER): `{ waitMs, kill(pid) }`, kill ends the tree of `pid` and returns the tree's pids; the
// worker then waits (bounded by waitMs) until every one has exited, and names a pid still alive past it on stderr.
// spawnWorker passes TRICKSTER_TREE_KILL through its scrubbed environment. This fake ends the tree `lateMs` late.
function lateKiller(p, { waitMs, lateMs }) {
  const file = path.join(p.wt, "late-kill.js");
  put(p.wt, "late-kill.js", `const fs = require("node:fs");
const at = (name) => require("node:path").join(${JSON.stringify(p.wt)}, name);
module.exports = { waitMs: ${waitMs}, kill(pid) {
  const pids = [pid, ...["lane.pid", "child.pid"].map((name) => Number(fs.readFileSync(at(name), "utf8")))];
  const late = "setTimeout(() => { for (const one of " + JSON.stringify(pids) + ") try { process.kill(one, 'SIGKILL'); } catch {} }, ${lateMs});";
  // its pid file on its command line: the fixture's cleanup finds it under the worktree (#288)
  const killer = require("node:child_process").spawn(process.execPath, ["-e", late, at("late.pid")], { detached: true, stdio: "ignore", windowsHide: true });
  fs.writeFileSync(at("late.pid"), String(killer.pid)); killer.unref();
  return pids;
} };`);
  return file;
}
/** Runs hang.js in a lane worker with the fake tree kill, disconnects once its child runs; the worker's exit */
async function stopThroughSeam(t, p, killer) {
  const before = process.env.TRICKSTER_TREE_KILL;
  process.env.TRICKSTER_TREE_KILL = killer;
  const worker = require("../../scripts/lanes/runner").spawnWorker();
  if (before === undefined) delete process.env.TRICKSTER_TREE_KILL; else process.env.TRICKSTER_TREE_KILL = before;
  t.after(() => { if (pidAlive(worker.pid)) worker.kill("SIGKILL"); }); // the late killer: the fixture's cleanup
  let stderr = "";
  worker.stderr.on("data", (chunk) => { stderr += chunk; });
  const exited = new Promise((resolve) => worker.on("exit", resolve));
  worker.on("spawn", () => worker.send({ root: p.wt, command: hanging(p).command, timeoutMinutes: 1, env: require("../../scripts/lanes/environment").scrubEnvironment() }));
  for (let n = 0; n < 200 && !fs.existsSync(path.join(p.wt, "child.pid")); n += 1) await delay(50);
  assert.ok(fs.existsSync(path.join(p.wt, "child.pid")), "the lane's child started");
  worker.disconnect();
  await exited;
  const pids = ["lane.pid", "child.pid"].map((name) => Number(fs.readFileSync(path.join(p.wt, name), "utf8")));
  return { pids, alive: pids.filter(pidAlive), stderr, used: fs.existsSync(path.join(p.wt, "late.pid")) };
}

// #64: proven by which processes ran when the worker exited, never by its time: the bound (waitMs) is far beyond the
// late kill here; in the next test nothing kills the tree (it ends itself after 30 s, or the fixture's cleanup ends it)
test("a disconnected lane worker exits only after every process of its tree has exited (#267)", async (t) => {
  const p = fixture(t);
  const stop = await stopThroughSeam(t, p, lateKiller(p, { waitMs: 60000, lateMs: 1000 }));
  assert.equal(stop.used, true, "the tree kill went through TRICKSTER_TREE_KILL");
  assert.deepEqual(stop.alive, [], `still alive when the worker exited: ${stop.alive.join(", ")}`);
});

test("a tree process still alive past the bound is named on the worker's stderr; the worker does not wait longer (#267)", { timeout: 60000 }, async (t) => {
  const p = fixture(t);
  const stop = await stopThroughSeam(t, p, lateKiller(p, { waitMs: 300, lateMs: 600000 }));
  assert.equal(stop.used, true, "the tree kill went through TRICKSTER_TREE_KILL");
  assert.deepEqual(stop.alive, stop.pids, "the worker exited while its whole tree still ran");
  for (const pid of stop.pids) assert.match(stop.stderr, new RegExp(`\\b${pid}\\b`), `pid ${pid} named on stderr`);
});

test("quoted commands, CRLF config, failCount, npm and git work from accented paths and worktrees", async (t) => {
  const p = fixture(t, { state: { dir: ".trickster/custom" } });
  put(p.wt, "quoted script.js", "console.log('# fail 4'); console.log(process.cwd()); process.exit(1)");
  const lane = { name: "quotes", command: command("quoted script.js"), files: ["**"], failCount: "# fail (\\d+)" };
  seed(p, [lane.command]);
  const result = await require("../../scripts/lanes/runner").runLane(p.wt, lane, { trust: p.trust });
  assert.equal(result.status, "red"); assert.equal(result.failCount, 4);
  assert.equal(fs.realpathSync.native(result.output.trim().split(/\r?\n/)[1]), fs.realpathSync.native(p.wt));
  put(p.wt, "package.json", JSON.stringify({ scripts: { test: 'node "A.js"' } }));
  const config = { ...p.config, lanes: [{ name: "tools", command: "npm test && git status --short", files: ["**"] }], fallbackLane: "tools" };
  put(p.wt, "trickster.config.json", minimalConfig(config).replace(/\n/g, "\r\n")); seed(p, [config.lanes[0].command]);
  const run = check(p, ["--all"]); assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.equal(fs.existsSync(path.join(p.wt, ".trickster", "custom", "approvals.json")), false);
});

test("journey safety: a config secret refuses an actual commit through the pinned pre-commit hook", async (t) => {
  const p = project(t);
  saveCopy(p.main);
  const { installGitHooks } = require("../../scripts/lib/git-hooks");
  assert.equal(await installGitHooks(p.wt, { isTTY: true, ask: async () => "yes", out: () => {}, err: () => {} }), true);
  const before = gitIn(p.wt, "rev-parse", "HEAD").trim();
  const secret = `ghp_${"j".repeat(36)}`;
  fs.writeFileSync(path.join(p.wt, "trickster.config.json"), minimalConfig({ project: { brief: secret } }));
  gitIn(p.wt, "add", "trickster.config.json");
  fs.writeFileSync(path.join(p.wt, "trickster.config.json"), minimalConfig());
  const ran = tryGit(p.wt, "commit", "-m", "accidental config credential");
  assert.notEqual(ran.status, 0);
  assert.match(ran.stdout + ran.stderr, /trickster.config.json:\d+.*github/i);
  assert.equal((ran.stdout + ran.stderr).includes(secret), false);
  assert.equal(gitIn(p.wt, "rev-parse", "HEAD").trim(), before);
  gitIn(p.wt, "add", "trickster.config.json");
  fs.writeFileSync(path.join(p.wt, "safe.txt"), "safe\n");
  gitIn(p.wt, "add", "safe.txt");
  assert.equal(tryGit(p.wt, "commit", "-qm", "safe change").status, 0);
});

// #375 round 2 (security A): a ship's heavy-slot marker never reaches a lane's processes (a test there spawning
// `trickster check` would skip its slot); only the custom local check, which may run `trickster check` itself, keeps it
test("a lane never sees TRICKSTER_HEAVY_HELD; the custom local check does", async (t) => {
  const p = fixture(t); const { runLane } = require("../../scripts/lanes/runner");
  put(p.wt, "env.js", "console.log(process.env.TRICKSTER_HEAVY_HELD || 'none')");
  const lane = { name: "env", command: command("env.js") }; seed(p, [lane.command]);
  const env = { ...process.env, TRICKSTER_HEAVY_HELD: "123" };
  assert.equal((await runLane(p.wt, lane, { trust: p.trust, env })).output.trim(), "none");
  assert.equal((await runLane(p.wt, lane, { trust: p.trust, env, keep: ["TRICKSTER_HEAVY_HELD"] })).output.trim(), "123");
});
