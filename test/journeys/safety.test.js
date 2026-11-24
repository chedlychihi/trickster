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

test("non-TTY approval refuses even a yes answer; pure isApproved writes nothing", async (t) => {
  const p = fixture(t); let asked = 0;
  const { approve, isApproved } = approval();
  assert.equal(isApproved(p.trust, "npm test"), false);
  assert.equal(fs.existsSync(p.trust), false);
  assert.equal(await approve(p.trust, "npm test", { isTTY: false, ask: () => { asked += 1; return "yes"; }, err: () => {} }), false);
  assert.equal(asked, 0); assert.equal(fs.existsSync(p.trust), false);
  const run = check(p, ["--all"], { input: "yes\nyes\n" });
  assert.equal(run.status, 1); assert.match(run.stdout + run.stderr, /unapproved|interactive terminal/i);
  assert.equal(fs.existsSync(path.join(p.trust, "approvals.json")), false);
});

test("exact command approval is per clone, prompts again after a change, and survives changed package contents", async (t) => {
  const p = fixture(t); const other = fixture(t); const questions = [];
  const { approve, isApproved } = approval();
  const options = { isTTY: true, ask: async (question) => { questions.push(question); return "yes"; } };
  assert.equal(await approve(p.trust, "npm test", options), true);
  assert.equal(await approve(p.trust, "npm test", options), true); assert.equal(questions.length, 1);
  assert.ok(questions[0].includes(JSON.stringify("npm test")), questions[0]);
  put(p.wt, "package.json", '{"scripts":{"test":"changed"}}');
  assert.equal(isApproved(p.trust, "npm test"), true); assert.equal(isApproved(other.trust, "npm test"), false);
  assert.equal(isApproved(p.trust, "npm test "), false);
  assert.equal(await approve(p.trust, "npm test --all", options), true); assert.equal(questions.length, 2);
  assert.equal(await approve(p.trust, "no", { ...options, ask: async () => "no" }), false);
  assert.equal(isApproved(p.trust, "no"), false);
});

test("a command with control characters is refused unasked; the prompt shows the command quoted", async (t) => {
  const p = fixture(t); const { approve, isApproved } = approval(); let asked = 0; const said = [];
  const options = { isTTY: true, ask: async () => { asked += 1; return "yes"; }, err: (line) => said.push(line) };
  for (const bad of ["npm test\x1b[2K\rrm -rf x", "npm test\r", "npm\ttest", "npm test‮"]) {
    assert.equal(await approve(p.trust, bad, options), false, JSON.stringify(bad));
    assert.equal(isApproved(p.trust, bad), false);
  }
  assert.equal(asked, 0); assert.equal(fs.existsSync(p.trust), false);
  assert.ok(said.every((line) => /control character/.test(line) && !line.includes("\x1b")), JSON.stringify(said));
});

test("approval covers env.pass: a PR adding a passed secret asks again", async (t) => {
  const p = fixture(t); const { approve, isApproved } = approval(); const questions = [];
  const options = { isTTY: true, ask: async (question) => { questions.push(question); return "yes"; } };
  seed(p); // approved with no env.pass
  const config = { ...p.config, env: { pass: ["GH_TOKEN"] } };
  put(p.wt, "trickster.config.json", minimalConfig(config));
  const run = check(p, ["--all"]);
  assert.equal(run.status, 1); assert.match(run.stdout, /A: red unapproved/);
  assert.equal(isApproved(p.trust, "npm test", ["GH_TOKEN"]), false);
  assert.equal(await approve(p.trust, "npm test", { ...options, pass: ["B_NAME", "A_NAME"] }), true);
  assert.match(questions[0], /A_NAME/);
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
    assert.equal(run.status, 1, dir); assert.match(run.stdout, /A: red unapproved/, dir);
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
  for (const name of ["LANE_SECRET", "NODE_OPTIONS", "TRICKSTER_PARENT_PID"]) assert.equal(has(name), false, name);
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
    for (let n = 0; n < 50 && pidAlive(pid); n += 1) await delay(50);
    assert.equal(pidAlive(pid), false, `${file} ${pid} no longer alive`);
  }
}
test("timeout is red and kills the lane and its child process", async (t) => {
  const p = fixture(t); const lane = hanging(p); seed(p, [lane.command]);
  const result = await require("../../scripts/lanes/runner").runLane(p.wt, lane, { trust: p.trust });
  assert.equal(result.status, "red"); assert.equal(result.reason, "timeout");
  assert.ok(result.seconds >= 3 && result.seconds < 15); await gone(p);
});

test("killing the runner also kills the lane tree", async (t) => {
  const p = fixture(t); const lane = { ...hanging(p), timeoutMinutes: 1 }; seed(p, [lane.command]);
  const script = `require(${JSON.stringify(path.join(ROOT, "scripts/lanes/runner"))}).runLane(process.cwd(), ${JSON.stringify(lane)}, { trust: ${JSON.stringify(p.trust)} });`;
  const parent = spawn(process.execPath, ["-e", script], { cwd: p.wt, shell: false, stdio: "ignore", windowsHide: true });
  t.after(() => { if (pidAlive(parent.pid)) parent.kill(); });
  for (let n = 0; n < 100 && !fs.existsSync(path.join(p.wt, "child.pid")); n += 1) await delay(50);
  parent.kill("SIGKILL"); await gone(p);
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
