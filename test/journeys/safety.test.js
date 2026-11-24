const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { fixture, seed, check, put, command } = require("../helpers/lanes");
const { ROOT, minimalConfig } = require("../helpers/project");
const { pidAlive } = require("../../scripts/lib/parent-watch");
const approval = () => require("../../scripts/lanes/approval");
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("non-TTY approval refuses even a yes answer; pure isApproved writes nothing", async (t) => {
  const p = fixture(t); let asked = 0;
  const { approve, isApproved } = approval();
  assert.equal(isApproved(p.state, "npm test"), false);
  assert.equal(fs.existsSync(p.state), false);
  assert.equal(await approve(p.state, "npm test", { isTTY: false, ask: () => { asked += 1; return "yes"; }, err: () => {} }), false);
  assert.equal(asked, 0); assert.equal(fs.existsSync(p.state), false);
  const run = check(p, ["--all"], { input: "yes\nyes\n" });
  assert.equal(run.status, 1); assert.match(run.stdout + run.stderr, /unapproved|interactive terminal/i);
  assert.equal(fs.existsSync(path.join(p.state, "approvals.json")), false);
});

test("exact command approval is per clone, prompts again after a change, and survives changed package contents", async (t) => {
  const p = fixture(t); const other = fixture(t); const questions = [];
  const { approve, isApproved } = approval();
  const options = { isTTY: true, ask: async (question) => { questions.push(question); return "yes"; } };
  assert.equal(await approve(p.state, "npm test", options), true);
  assert.equal(await approve(p.state, "npm test", options), true); assert.equal(questions.length, 1);
  assert.match(questions[0], /npm test/);
  put(p.wt, "package.json", '{"scripts":{"test":"changed"}}');
  assert.equal(isApproved(p.state, "npm test"), true); assert.equal(isApproved(other.state, "npm test"), false);
  assert.equal(isApproved(p.state, "npm test "), false);
  assert.equal(await approve(p.state, "npm test --all", options), true); assert.equal(questions.length, 2);
  assert.equal(await approve(p.state, "no", { ...options, ask: async () => "no" }), false);
  assert.equal(isApproved(p.state, "no"), false);
});

test("a scrubbed lane sees the OS base and env.pass, without inherited secrets or parent-watch metadata", async (t) => {
  const p = fixture(t); const { runLane } = require("../../scripts/lanes/runner");
  put(p.wt, "env.js", "console.log(JSON.stringify(process.env))");
  const lane = { name: "env", command: command("env.js") }; seed(p, [lane.command]);
  const result = await runLane(p.wt, lane, { state: p.state, pass: ["LANE_ALLOWED"],
    env: { ...process.env, LANE_ALLOWED: "allowed", LANE_SECRET: "hidden", NODE_OPTIONS: "--trace-warnings", TRICKSTER_PARENT_PID: "123" } });
  assert.equal(result.status, "green"); const seen = JSON.parse(result.output.trim());
  assert.equal(seen.LANE_ALLOWED, "allowed");
  const base = process.platform === "win32"
    ? "SystemRoot ComSpec PATH PATHEXT TEMP TMP USERPROFILE APPDATA LOCALAPPDATA HOMEDRIVE HOMEPATH ProgramData ProgramFiles NUMBER_OF_PROCESSORS OS windir USERNAME SYSTEMDRIVE USERDOMAIN LOGONSERVER PROMPT"
    : "PATH HOME TMPDIR TEMP TMP LANG SHELL USER PWD SHLVL _";
  const allowed = new Set(`${base} LANE_ALLOWED`.toLowerCase().split(" "));
  assert.ok(Object.keys(seen).every((name) => allowed.has(name.toLowerCase())), JSON.stringify(seen));
  assert.ok(Object.keys(seen).some((name) => name.toLowerCase() === "path"));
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
  const result = await require("../../scripts/lanes/runner").runLane(p.wt, lane, { state: p.state });
  assert.equal(result.status, "red"); assert.equal(result.reason, "timeout");
  assert.ok(result.seconds >= 3 && result.seconds < 15); await gone(p);
});

test("killing the runner also kills the lane tree", async (t) => {
  const p = fixture(t); const lane = { ...hanging(p), timeoutMinutes: 1 }; seed(p, [lane.command]);
  const script = `require(${JSON.stringify(path.join(ROOT, "scripts/lanes/runner"))}).runLane(process.cwd(), ${JSON.stringify(lane)}, { state: ${JSON.stringify(p.state)} });`;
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
  const result = await require("../../scripts/lanes/runner").runLane(p.wt, lane, { state: p.state });
  assert.equal(result.status, "red"); assert.equal(result.failCount, 4);
  assert.equal(fs.realpathSync.native(result.output.trim().split(/\r?\n/)[1]), fs.realpathSync.native(p.wt));
  put(p.wt, "package.json", JSON.stringify({ scripts: { test: 'node "A.js"' } }));
  const config = { ...p.config, lanes: [{ name: "tools", command: "npm test && git status --short", files: ["**"] }], fallbackLane: "tools" };
  put(p.wt, "trickster.config.json", minimalConfig(config).replace(/\n/g, "\r\n")); seed(p, [config.lanes[0].command]);
  const run = check(p, ["--all"]); assert.equal(run.status, 0, run.stderr + run.stdout);
  assert.equal(fs.existsSync(path.join(p.wt, ".trickster", "custom", "approvals.json")), false);
});
