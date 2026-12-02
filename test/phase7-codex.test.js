// Phase 7: only fake Codex runs. Collection uses throwaway full clones, never this repository's index.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, killIfOurs } = require("./helpers/project");
const { put, read, seed, command } = require("./helpers/lanes");
const lib = (name) => require(`../scripts/codex/${name}`);
const native = (file) => fs.realpathSync.native(file);
const { fixture, CARD } = require("./helpers/codex");
const { until } = require("./helpers/dashboard-live");

test("auto uses init's PATH detection; explicit off and missing auto do nothing for every command", (t) => {
  const p = fixture(t, false);
  for (const cmd of ["run", "collect", "unknown"]) {
    const out = p.run([cmd, "missing"]);
    assert.equal(out.status, 0, out.stderr); assert.match(out.stdout, /Codex is off/i);
  }
  assert.equal(fs.existsSync(path.join(p.store.dir, "codex")), false);
  assert.equal(lib("settings").settings(p.store.config, { PATH: "" }).enabled, false);
  const auto = { codex: { enabled: "auto" } };
  assert.equal(lib("settings").settings(auto, { PATH: "" }).enabled, false);
  assert.equal(lib("settings").settings(auto, p.env).enabled, true);
  assert.equal(require("../scripts/install/analyse").analyse(p.main, { env: p.env, home: p.dir }).codex, true);
});

test("run sends the card and neutral rules over stdin, exact sandbox argv, scrubbed env, full clone and report", (t) => {
  const p = fixture(t, true, "dirty");
  const ran = p.run(["run", "a-1"]); assert.equal(ran.status, 0, ran.stderr);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  assert.equal(job.state, "done");
  assert.ok(fs.statSync(path.join(job.worktree, ".git")).isDirectory());
  assert.equal(native(gitIn(job.worktree, "rev-parse", "--show-toplevel").trim()), native(job.worktree));
  assert.notEqual(native(job.worktree), native(p.main));
  const capture = read(path.join(job.worktree, ".trickster/capture.json"));
  assert.deepEqual(capture.args, ["exec", "-C", job.worktree, "-s", "workspace-write", "-c", 'approval_policy="never"',
    "-c", "sandbox_workspace_write.network_access=false", "-c", "sandbox_workspace_write.exclude_tmpdir_env_var=true",
    "-c", "sandbox_workspace_write.exclude_slash_tmp=true", "-c", "features.memories=false", "-o", job.report, "-"]);
  assert.ok(capture.input.startsWith(CARD)); assert.match(capture.input, /do not commit/i);
  assert.match(capture.input, /tests-first.patch/); assert.equal(capture.secret, undefined); assert.equal(capture.token, undefined);
  assert.match(fs.readFileSync(job.report, "utf8"), /DONE/);
  const facts = require("../scripts/story/facts").readFacts(p.store.factsFile).facts;
  assert.deepEqual(facts.filter(x => x.kind.startsWith("codex-")).map(x => x.kind), ["codex-started", "codex-done"]);
  assert.equal(p.run(["run", "1"]).status, 1, "never overwrite an uncollected job");
});

test("run refuses a missing tests fact, builder-only or incomplete card, and worktree roots inside the repo", (t) => {
  const p = fixture(t);
  require("../scripts/story/cards").saveCard(p.store.dir, 1, CARD, { for: "builder" });
  assert.match(p.run(["run", "1"]).stderr, /card/i);
  require("../scripts/story/cards").saveCard(p.store.dir, 1, "bad");
  assert.match(p.run(["run", "1"]).stderr, /card/i);
  require("../scripts/story/cards").saveCard(p.store.dir, 1, CARD);
  const file = p.store.factsFile, original = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, original.split("\n").filter(x => !x.includes('"tests-written"')).join("\n"));
  assert.match(p.run(["run", "1"]).stderr, /tests-written/);
  fs.writeFileSync(file, original);
  const config = JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json")));
  config.codex.worktreeRoot = path.join(p.main, "jobs"); put(p.main, "trickster.config.json", JSON.stringify(config));
  assert.match(p.run(["run", "1"]).stderr, /outside/i);
});

test("failed executable records red and collect refuses it", (t) => {
  const p = fixture(t, true, "red");
  assert.equal(p.run(["run", "1"]).status, 1);
  assert.equal(read(path.join(p.store.dir, "codex/1.json")).state, "red");
  assert.match(p.run(["collect", "1", "--yes"]).stderr, /red/i);
  assert.ok(require("../scripts/story/facts").readFacts(p.store.factsFile).facts.some(x => x.kind === "codex-red"));
});

test("collect uncommitted work: tests fail first, binary bytes survive, two commits, source untouched, repeat no-op", (t) => {
  const p = fixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  const before = p.git("rev-parse", "HEAD");
  const collected = p.run(["collect", "1", "--yes"]); assert.equal(collected.status, 0, collected.stderr);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  assert.equal(job.state, "collected"); assert.ok(job.failing > 0);
  const subjects = gitIn(job.worktree, "log", "--reverse", "--format=%s", `${job.base}..HEAD`).trim().split("\n");
  assert.equal(subjects.length, 2); assert.match(subjects[0], /^Tests first:/); assert.match(subjects[1], /^Codex:/);
  assert.deepEqual(fs.readFileSync(path.join(job.worktree, "new.bin")), Buffer.from([0,1,255,13,10]));
  assert.equal(fs.readFileSync(path.join(job.worktree, "value.js"), "utf8"), "module.exports = 42;\r\n");
  assert.equal(fs.existsSync(path.join(job.worktree, "obsolete.txt")), false);
  assert.equal(gitIn(job.worktree, "status", "--porcelain").trim(), "");
  assert.equal(p.git("rev-parse", "HEAD"), before); assert.equal(p.run(["collect", "1", "--yes"]).status, 0);
});

test("collect records tests-written and built with via tool (#313 part 3)", (t) => {
  const p = fixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  const before = require("../scripts/story/facts").readFacts(p.store.factsFile).facts.length;
  const collected = p.run(["collect", "1", "--yes"]); assert.equal(collected.status, 0, collected.stderr);
  const added = require("../scripts/story/facts").readFacts(p.store.factsFile).facts.slice(before);
  for (const kind of ["tests-written", "built"]) assert.equal(added.find(x => x.kind === kind)?.via, "tool", kind);
});

test("collect rejects incomplete patches byte for byte, then accepts a complete implementation patch", (t) => {
  const p = fixture(t);
  assert.equal(p.run(["run", "1"]).status, 0);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  assert.match(p.run(["collect", "1", "--yes"]).stderr, /working tree|byte/i);
  assert.equal(gitIn(job.worktree, "rev-parse", "HEAD").trim(), job.base);
  gitIn(job.worktree, "add", "-N", "new.bin");
  const diff = gitIn(job.worktree, "diff", "--binary", job.base, "--", "value.js", "new.bin", "obsolete.txt");
  put(job.worktree, ".trickster/implementation.patch", diff);
  const collected = p.run(["collect", "1", "--yes"]); assert.equal(collected.status, 0, collected.stderr);
});

test("collect refuses green tests-first, mixed tests patch and unapproved commands without changing job HEAD", (t) => {
  const p = fixture(t);
  assert.equal(p.run(["run", "1"]).status, 0);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  put(job.worktree, ".trickster/tests-first.patch", gitIn(job.worktree, "diff", "--binary", job.base));
  assert.match(p.run(["collect", "1", "--yes"]).stderr, /tests.only/i);
  put(job.worktree, ".trickster/tests-first.patch", gitIn(job.worktree, "diff", "--binary", job.base, "--", "test/value.test.js"));
  fs.rmSync(path.join(p.trust, "approvals.json"));
  assert.match(p.run(["collect", "1", "--yes"]).stderr, /unapproved/i);
  seed(p);
  put(job.worktree, "test/value.test.js", "require('node:assert/strict').equal(1, 1);\n");
  put(job.worktree, ".trickster/tests-first.patch", gitIn(job.worktree, "diff", "--binary", job.base, "--", "test/value.test.js"));
  assert.match(p.run(["collect", "1", "--yes"]).stderr, /fail/i);
  assert.equal(gitIn(job.worktree, "rev-parse", "HEAD").trim(), job.base);
});

test("Codex inbox and changes expose states and actual job diff; every text is escaped; off hides navigation", async (t) => {
  const p = fixture(t, true, "dirty"); assert.equal(p.run(["run", "1"]).status, 0);
  const dashboard = require("../scripts/dashboard/server").createDashboard({ root: p.main, port: 0, user: "test" });
  await dashboard.listen(); t.after(() => dashboard.close());
  const inbox = await (await fetch(`${dashboard.url}codex`)).text();
  assert.match(inbox, /Codex inbox/); assert.match(inbox, /data-codex-state="done"/);
  assert.ok(inbox.includes("&lt;script&gt;")); assert.ok(!inbox.includes("<script>x"));
  const changes = await fetch(`${dashboard.url}codex/1/changes`); assert.equal(changes.status, 200);
  const body = await changes.text(); assert.match(body, /value.js/); assert.match(body, /new.bin/);
  assert.equal((await fetch(`${dashboard.url}codex/999/changes`)).status, 404);
  const config = JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json"))); config.codex.enabled = false;
  put(p.main, "trickster.config.json", JSON.stringify(config));
  assert.ok(!(await (await fetch(dashboard.url)).text()).includes('href="/codex"'));
  assert.match(await (await fetch(`${dashboard.url}codex`)).text(), /Codex is off/);
});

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

test("collection honors approvals covering env.pass; passed names stay out of the Codex job", (t) => {
  const p = fixture(t, true, "dirty", { env: { pass: ["PHASE7_SECRET"] } });
  const hash = require("../scripts/lanes/approval").commandHash(command("test/value.test.js"), ["PHASE7_SECRET"]);
  put(p.trust, "approvals.json", JSON.stringify({ [hash]: true }));
  assert.equal(p.run(["run", "1"]).status, 0);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  assert.equal(read(path.join(job.worktree, ".trickster/capture.json")).secret, undefined);
  const tests = fs.readFileSync(path.join(job.worktree, "test/value.test.js"), "utf8");
  put(job.worktree, "test/value.test.js", `${tests}require('node:assert/strict').equal(process.env.PHASE7_SECRET, 'hidden');\n`);
  const result = p.run(["collect", "1", "--yes"]); assert.equal(result.status, 0, result.stderr);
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
  const { validateConfig } = require("../scripts/lib/config");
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
