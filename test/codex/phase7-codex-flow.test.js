// Phase 7: only fake Codex runs. Collection uses throwaway full clones, never this repository's index.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, killIfOurs } = require("../helpers/project");
const { put, read } = require("../helpers/lanes");
const lib = (name) => require(`../../scripts/codex/${name}`);
const native = (file) => fs.realpathSync.native(file);
const { fixture } = require("../helpers/codex");
const { until } = require("../helpers/dashboard-live");


test("collect supports an existing failing tests commit and nested state; a red final lane marks the job red, branch untouched", (t) => {
  const p = fixture(t, true, "dirty", { state: { dir: "local/workflow" } });
  put(p.main, "test/value.test.js", "require('node:assert/strict').equal(require('../value'), 42);\n");
  p.git("add", "-A"); p.git("commit", "-qm", "Tests first: value");
  p.git("branch", "-f", "feature/a-1-value", "HEAD");
  p.store.record({ story: 1, kind: "tests-written", data: { branch: "feature/a-1-value", commit: p.git("rev-parse", "HEAD").trim(), failing: 1 } });
  assert.equal(p.run(["run", "1"]).status, 0);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  put(job.worktree, "value.js", "module.exports = 10;\n");
  assert.match(p.run(["collect", "1", "--yes"]).stderr, /Final tests failed/);
  assert.equal(gitIn(job.worktree, "rev-parse", "HEAD").trim(), job.base);
  assert.equal(read(path.join(p.store.dir, "codex/1.json")).state, "red");
});

test("a red lane at collect saves the job red naming the lane; the next run replaces it and keeps the old one", (t) => {
  const p = fixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  put(job.worktree, "value.js", "module.exports = 10;\n"); // the final unit lane goes red
  assert.notEqual(p.run(["collect", "1", "--yes"]).status, 0);
  const red = read(path.join(p.store.dir, "codex/1.json"));
  assert.equal(red.state, "red"); assert.match(red.reason, /unit/);
  const again = p.run(["run", "1"]); assert.equal(again.status, 0, again.stderr);
  assert.equal(read(path.join(p.store.dir, "codex/1.json")).state, "done");
  const kept = fs.readdirSync(path.join(p.store.dir, "codex")).filter((x) => /^1-replaced-.*\.json$/.test(x));
  assert.equal(kept.length, 1); assert.equal(read(path.join(p.store.dir, "codex", kept[0])).state, "red");
  assert.ok(fs.readdirSync(path.dirname(job.worktree)).some((x) => x.includes("-replaced-")));
});

test("a moved job HEAD is refused and the job stays done", (t) => {
  const p = fixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  gitIn(job.worktree, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "--allow-empty", "-qm", "moved");
  assert.match(p.run(["collect", "1", "--yes"]).stderr, /moved|git config/);
  assert.equal(read(path.join(p.store.dir, "codex/1.json")).state, "done");
});

test("shell-free Windows npm shim resolution uses the Node entry, never shell text", (t) => {
  const p = fixture(t);
  put(p.bin, "codex.cmd", "@echo off\n");
  put(p.bin, "node_modules/@openai/codex/bin/codex.js", "process.exitCode = 0;\n");
  const resolved = lib("settings").executable(path.join(p.bin, "codex.cmd"));
  assert.equal(native(resolved.executable), native(process.execPath));
  assert.equal(native(resolved.prefix[0]), native(path.join(p.bin, "node_modules/@openai/codex/bin/codex.js")));
});

test("timeout kills the Codex process tree", { skip: process.env.TRICKSTER_TEST_NO_TASKKILL === "1" && "sandbox denies taskkill: run on an unrestricted Windows host" }, async (t) => {
  let p;
  // before fixture(): t.after runs in order, so the project folder is still there for the sweep
  t.after(() => { if (p) killIfOurs([Number(fs.existsSync(pidFile) && fs.readFileSync(pidFile, "utf8"))], p.dir); });
  p = fixture(t);
  const pidFile = path.join(p.dir, "codex-child.pid");
  // the fake starts a child of its own: the timeout must kill the whole tree, the child too
  put(p.bin, "codex", `#!/usr/bin/env node\nconst c = require('node:child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });\nrequire('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(c.pid));\nsetInterval(() => {}, 1000);\n`);
  fs.chmodSync(path.join(p.bin, "codex"), 0o755);
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };
  const out = p.run(["run", "1", "--timeout-minutes", "0.1"]);
  assert.equal(out.status, 1); assert.match(out.stderr, /timeout/);
  const child = Number(fs.readFileSync(pidFile, "utf8"));
  assert.ok(child > 0);
  // a stopped process may still be ending under load: poll with a deadline, never check at once (#64)
  await until(() => !alive(child), 30000).catch(() => {});
  assert.equal(alive(child), false, `the Codex child ${child} still runs after the timeout`);
});

// #229: config codex.timeoutMinutes replaces the hard-coded 15; its range is the --timeout-minutes flag's (> 0, <= 1440)
test("run without --timeout-minutes stops the job at the config's codex.timeoutMinutes", { skip: process.env.TRICKSTER_TEST_NO_TASKKILL === "1" && "sandbox denies taskkill: run on an unrestricted Windows host" }, (t) => {
  let p;
  t.after(() => { if (p) killIfOurs([Number(fs.existsSync(pidFile) && fs.readFileSync(pidFile, "utf8"))], p.dir); });
  p = fixture(t, true, "patches", { codex: { enabled: true, timeoutMinutes: 0.05 } });
  const pidFile = path.join(p.dir, "codex.pid");
  put(p.bin, "codex", `#!/usr/bin/env node\nrequire('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));\nsetInterval(() => {}, 1000);\n`);
  fs.chmodSync(path.join(p.bin, "codex"), 0o755);
  assert.equal(p.run(["run", "1"], 90000).status, 1);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  assert.equal(job.state, "red"); assert.match(job.reason, /timeout/);
});

test("config codex.timeoutMinutes: minutes > 0 and <= 1440, anything else refused naming the key", () => {
  const { validateConfig } = require("../../scripts/lib/config");
  for (const timeoutMinutes of [0.5, 45, 1440]) assert.deepEqual(validateConfig({ version: 1, codex: { timeoutMinutes } }).filter((one) => /codex/.test(one)), []);
  for (const timeoutMinutes of [0, -1, 1441, "15"]) assert.match(validateConfig({ version: 1, codex: { timeoutMinutes } }).join("\n"), /codex\.timeoutMinutes/);
});

// #422: the default with no --timeout-minutes flag and no codex.timeoutMinutes key is 45 minutes (was 15)
test("codex timeout: no flag and no config key runs the job with 45 minutes; an explicit config value wins", () => {
  assert.equal(lib("settings").settings({ codex: { enabled: true } }, { PATH: "" }).timeoutMinutes, 45);
  assert.equal(lib("settings").settings({ codex: { enabled: true, timeoutMinutes: 20 } }, { PATH: "" }).timeoutMinutes, 20);
});

test("a collected job is replaceable: the next run starts from the branch head and keeps the old job as collected", (t) => {
  const p = fixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  assert.equal(p.run(["collect", "1", "--yes"]).status, 0);
  const old = read(path.join(p.store.dir, "codex/1.json"));
  assert.equal(old.state, "collected");
  p.git("fetch", "-q", old.worktree, `${old.branch}:${old.branch}`); // the collected commits reach the story branch
  const head = p.git("rev-parse", old.branch).trim();
  assert.notEqual(head, old.base);
  const again = p.run(["run", "1"]); assert.equal(again.status, 0, again.stderr);
  const fresh = read(path.join(p.store.dir, "codex/1.json"));
  assert.equal(fresh.base, head); assert.equal(fresh.state, "done");
  const kept = fs.readdirSync(path.join(p.store.dir, "codex")).filter((x) => /^1-replaced-.*\.json$/.test(x));
  assert.equal(kept.length, 1); assert.equal(read(path.join(p.store.dir, "codex", kept[0])).state, "collected");
  assert.ok(fs.readdirSync(path.dirname(old.worktree)).some((x) => x.includes("-replaced-")));
});

test("a done job that is not collected still blocks the next run", (t) => {
  const p = fixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  const again = p.run(["run", "1"]);
  assert.equal(again.status, 1); assert.match(again.stderr, /already has a Codex job/);
  assert.equal(read(path.join(p.store.dir, "codex/1.json")).state, "done");
});
