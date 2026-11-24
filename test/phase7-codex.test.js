// Phase 7: only fake Codex runs. Collection uses throwaway full clones, never this repository's index.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, gitIn } = require("./helpers/project");
const { put, read, seed, command } = require("./helpers/lanes");
const lib = (name) => require(`../scripts/codex/${name}`);
const native = (file) => fs.realpathSync.native(file);
const CARD = require("../scripts/story/cards").SECTIONS.map((name) => `## ${name}\nJob <script>alert(1)</script>`).join("\n\n");

function fixture(t, enabled = true, mode = "patches", extra = {}) {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" }, codex: { enabled },
    lanes: [{ name: "unit", command: command("test/value.test.js"), files: ["test/**"] }], ...extra }) });
  p.config = { lanes: [{ command: command("test/value.test.js") }] };
  p.trust = path.join(p.main, ".git", "trickster");
  seed(p);
  put(p.main, "value.js", "module.exports = 0;\n");
  put(p.main, "obsolete.txt", "remove this file\n");
  put(p.main, ".gitattributes", "value.js text eol=lf\n");
  if (extra.state) put(p.main, ".gitignore", `.trickster/\n${extra.state.dir}/\n`);
  p.git("add", "-A"); p.git("commit", "-qm", "baseline");
  p.git("branch", "feature/a-1-value");
  p.store = require("../scripts/story/store").openStore(p.main);
  p.store.setClone("a");
  p.store.change((list) => require("../scripts/story/stories").addStory(list, { title: "Value <script>x</script>", kind: "feature" }));
  p.store.record({ story: 1, kind: "tests-written", data: { branch: "feature/a-1-value", commit: p.git("rev-parse", "HEAD").trim(), failing: 1 } });
  require("../scripts/story/cards").saveCard(p.store.dir, 1, CARD);
  const jobs = path.join(p.dir, "jobs é");
  const raw = JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json")));
  raw.codex.worktreeRoot = jobs;
  put(p.main, "trickster.config.json", JSON.stringify(raw));
  p.git("add", "-A"); p.git("commit", "-qm", "job configuration");
  p.git("branch", "-f", "feature/a-1-value", "HEAD");
  p.bin = path.join(p.dir, "fake bin");
  put(p.bin, "codex", `#!/usr/bin/env node\nconst fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const args = process.argv.slice(2);
let input = ''; process.stdin.setEncoding('utf8');
process.stdin.on('data', x => input += x);
process.stdin.on('end', () => {
 fs.writeFileSync('.trickster/capture.json', JSON.stringify({args, input, secret: process.env.PHASE7_SECRET, token: process.env.GITHUB_TOKEN}));
 if (${JSON.stringify(mode)} === 'red') { process.exitCode = 7; return; }
 fs.mkdirSync('test', {recursive:true});
 fs.writeFileSync('test/value.test.js', "require('node:assert/strict').equal(require('../value'), 42);\\n");
 const git = (...a) => execFileSync('git', ['-c','core.autocrlf=false', ...a], {encoding:'utf8'});
 if (${JSON.stringify(mode)} === 'patches') {
  git('add','-N','test/value.test.js');
  fs.writeFileSync('.trickster/tests-first.patch',git('diff','--binary','HEAD'));
 }
 fs.writeFileSync('value.js', ${JSON.stringify(mode)} === 'dirty' ? 'module.exports = 42;\\r\\n' : 'module.exports = 42;\\n');
 fs.writeFileSync('new.bin', Buffer.from([0,1,255,13,10]));
 fs.rmSync('obsolete.txt', {force:true});
 if (${JSON.stringify(mode)} === 'patches') fs.writeFileSync('.trickster/implementation.patch',git('diff','--binary','HEAD','--','value.js','obsolete.txt'));
 fs.writeFileSync(args[args.indexOf('-o')+1], 'DONE 1/1 <script>report</script>');
});\n`);
  // A node script on PATH, including on Windows; the resolver must use an argument array, never a shell.
  if (process.platform !== "win32") fs.chmodSync(path.join(p.bin, "codex"), 0o755);
  p.env = { ...process.env, PATH: `${p.bin}${path.delimiter}${process.env.PATH || process.env.Path}`, PHASE7_SECRET: "hidden", GITHUB_TOKEN: "hidden" };
  p.run = (args) => spawnSync(process.execPath, [path.join(ROOT, "bin/trickster.js"), "codex", ...args], {
    cwd: p.main, env: p.env, encoding: "utf8", windowsHide: true, shell: false, timeout: 25000,
  });
  return p;
}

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

test("collect: a story of an extension kind needs its tests first, also once the config no longer names that kind", (t) => {
  const p = fixture(t, true, "dirty", { extensions: [{ kind: "kind", name: "review", like: "feature" }] });
  p.store.change((list) => require("../scripts/story/stories").setStory(list, "1", { kind: "review" }, { kinds: p.store.kinds }));
  assert.equal(p.run(["run", "1"]).status, 0);
  fs.rmSync(path.join(read(path.join(p.store.dir, "codex/1.json")).worktree, "test", "value.test.js")); // a job with no tests
  assert.match(p.run(["collect", "1", "--yes"]).stderr, /No tests-first patch/);
  const raw = JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json"))); delete raw.extensions;
  put(p.main, "trickster.config.json", JSON.stringify(raw));
  assert.match(p.run(["collect", "1", "--yes"]).stderr, /No tests-first patch/);
});

test("collect supports an existing failing tests commit and nested state; final red keeps the job branch untouched", (t) => {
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
  put(job.worktree, "value.js", "module.exports = 42;\n");
  const collected = p.run(["collect", "1", "--yes"]); assert.equal(collected.status, 0, collected.stderr);
  assert.equal(gitIn(job.worktree, "rev-list", "--count", `${job.base}..HEAD`).trim(), "1");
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
  const p = fixture(t);
  const pidFile = path.join(p.dir, "codex-child.pid");
  // the fake starts a child of its own: the timeout must kill the whole tree, the child too
  put(p.bin, "codex", `#!/usr/bin/env node\nconst c = require('node:child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });\nrequire('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(c.pid));\nsetInterval(() => {}, 1000);\n`);
  fs.chmodSync(path.join(p.bin, "codex"), 0o755);
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };
  t.after(() => { const pid = Number(fs.existsSync(pidFile) && fs.readFileSync(pidFile, "utf8")); if (pid && alive(pid)) process.kill(pid); });
  const out = p.run(["run", "1", "--timeout-minutes", "0.01"]);
  assert.equal(out.status, 1); assert.match(out.stderr, /timeout/);
  const child = Number(fs.readFileSync(pidFile, "utf8"));
  assert.ok(child > 0);
  assert.equal(alive(child), false, `the Codex child ${child} still runs after the timeout`);
});

test("collect warns that it runs the job's code here and needs --yes (or a typed yes) before running anything", (t) => {
  const p = fixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  const refused = p.run(["collect", "1"]);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr + refused.stdout, /runs the job's (tests and )?code on this machine/i);
  assert.match(refused.stderr + refused.stdout, /Changes/);
  assert.match(refused.stderr, /--yes/);
  assert.equal(read(path.join(p.store.dir, "codex/1.json")).state, "done", "nothing ran");
  assert.equal(fs.existsSync(path.join(p.dir, "jobs é")) && fs.readdirSync(path.join(p.dir, "jobs é")).some((name) => name.startsWith("collect-")), false);
  const done = p.run(["collect", "1", "--yes"]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout + done.stderr, /on this machine/i);
  const skill = fs.readFileSync(path.join(ROOT, "skills", "codex", "SKILL.md"), "utf8");
  assert.ok(skill.indexOf("Changes") < skill.indexOf("trickster codex collect"), "the skill puts the diff review before collect");
  assert.match(skill, /on this machine/);
});

/** A job clone whose .git/config names a marker script as diff.external, fsmonitor, hooks and a clean filter */
function hostile(p, job) {
  const marker = path.join(p.dir, "ran-from-job-config.txt");
  const script = path.join(p.dir, "mark.js");
  put(p.dir, "mark.js", `require('node:fs').appendFileSync(${JSON.stringify(marker)}, process.argv.slice(2).join(' ') + '\\n');\nprocess.stdin.pipe(process.stdout);\n`);
  const run = `"${process.execPath.replace(/\\/g, "/")}" "${script.replace(/\\/g, "/")}"`;
  for (const [key, value] of [["diff.external", run], ["core.fsmonitor", run], ["core.hooksPath", path.join(p.dir, "job-hooks")],
    ["filter.mark.clean", run], ["filter.mark.smudge", run]]) gitIn(job.worktree, "config", key, value);
  for (const hook of ["post-checkout", "pre-commit", "reference-transaction", "post-index-change"]) put(path.join(p.dir, "job-hooks"), hook, `#!/bin/sh\n${run} hook\n`);
  put(job.worktree, ".gitattributes", "* filter=mark\nvalue.js text eol=lf filter=mark\n");
  return marker;
}
const said = (marker) => (fs.existsSync(marker) ? fs.readFileSync(marker, "utf8") : "");

test("a job that changed its own git config or info files: Changes and collect refuse it, nothing it names runs", (t) => {
  const p = fixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  const marker = hostile(p, job);
  assert.throws(() => lib("tree").changes(job), /changed its own git config/);
  const collected = p.run(["collect", "1", "--yes"]);
  assert.equal(collected.status, 1);
  assert.match(collected.stderr, /changed its own git config: review by hand/);
  assert.equal(read(path.join(p.store.dir, "codex/1.json")).state, "done");
  assert.equal(fs.existsSync(marker), false, said(marker));
  const q = fixture(t, true, "dirty");
  assert.equal(q.run(["run", "1"]).status, 0);
  const other = read(path.join(q.store.dir, "codex/1.json"));
  put(path.join(other.worktree, ".git", "info"), "attributes", "* filter=mark\n");
  assert.match(q.run(["collect", "1", "--yes"]).stderr, /changed its own git config/);
});

test("a .git/commondir (or gitdir) sending git's config elsewhere is refused while .git/config stays the same", (t) => {
  const p = fixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  const config = fs.readFileSync(path.join(job.worktree, ".git", "config"));
  const marker = path.join(p.dir, "ran-from-commondir.txt");
  put(p.dir, "evil.js", `require('node:fs').appendFileSync(${JSON.stringify(marker)}, 'ran\\n');\nprocess.stdin.pipe(process.stdout);\n`);
  const elsewhere = path.join(p.dir, "elsewhere-git");
  require("../scripts/lib/artifacts").copyTree(path.join(job.worktree, ".git"), elsewhere);
  gitIn(elsewhere, "config", "--file", path.join(elsewhere, "config"), "filter.evil.clean", `"${process.execPath.replace(/\\/g, "/")}" "${path.join(p.dir, "evil.js").replace(/\\/g, "/")}"`);
  put(path.join(job.worktree, ".git"), "commondir", `${elsewhere.replace(/\\/g, "/")}\n`);
  put(job.worktree, ".gitattributes", "* filter=evil\n");
  assert.ok(fs.readFileSync(path.join(job.worktree, ".git", "config")).equals(config), ".git/config byte for byte the same");
  assert.throws(() => lib("tree").changes(job), /changed its own git config|commondir/);
  const collected = p.run(["collect", "1", "--yes"]);
  assert.equal(collected.status, 1);
  assert.match(collected.stderr, /changed its own git config|commondir/);
  assert.equal(fs.existsSync(marker), false, said(marker));
  fs.rmSync(path.join(job.worktree, ".git", "commondir"));
  put(path.join(job.worktree, ".git"), "gitdir", `${elsewhere.replace(/\\/g, "/")}\n`);
  assert.throws(() => lib("tree").gitPrint(job.worktree), /gitdir/);
  fs.rmSync(path.join(job.worktree, ".git", "gitdir"));
  put(path.join(job.worktree, ".git"), "new-config-file", "[filter \"evil\"]\n");
  assert.notEqual(lib("tree").gitPrint(job.worktree), job.gitPrint, "any new file under .git changes the print");
});

test("collect checks the job clone's git setup again right before its git calls on the job clone", (t) => {
  const text = fs.readFileSync(path.join(ROOT, "scripts", "codex", "collect.js"), "utf8");
  const fetchAt = text.indexOf('git(job.worktree, ["fetch"');
  const lastCheck = text.lastIndexOf("checkGitSetup(job)", fetchAt);
  assert.ok(fetchAt > 0 && lastCheck > text.indexOf("lanes(stage, store, { trust })"), "a check after the lanes run, before fetch/update-ref/reset");
});

test("the Changes view runs no filter, hook or external diff of the job clone, also on the dashboard GET", async (t) => {
  const p = fixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  const file = path.join(p.store.dir, "codex/1.json");
  const job = read(file);
  const marker = hostile(p, job);
  // as if the job clone had this config from the start: the fingerprint accepts it, the view still runs none of it
  fs.writeFileSync(file, JSON.stringify({ ...job, gitPrint: lib("tree").gitPrint(job.worktree) }));
  const diff = lib("tree").changes(read(file));
  assert.match(diff, /value\.js/); assert.match(diff, /new\.bin/); assert.match(diff, /obsolete\.txt/);
  const dashboard = require("../scripts/dashboard/server").createDashboard({ root: p.main, port: 0, user: "test" });
  await dashboard.listen(); t.after(() => dashboard.close());
  const page = await fetch(`${dashboard.url}codex/1/changes`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /value\.js/);
  assert.equal(fs.existsSync(marker), false, said(marker));
});

test("run replaces a red job or one whose runner died, keeping the old clone and report; a live or done job is kept", (t) => {
  const p = fixture(t, true, "red");
  assert.equal(p.run(["run", "1"]).status, 1);
  const first = read(path.join(p.store.dir, "codex/1.json"));
  fs.writeFileSync(first.report, "old report");
  assert.equal(p.run(["run", "1"]).status, 1, "replaced, red again");
  const second = read(path.join(p.store.dir, "codex/1.json"));
  assert.notEqual(second.worktree, first.worktree, "a new clone");
  const kept = fs.readdirSync(path.dirname(first.worktree)).filter((name) => name.startsWith(`${path.basename(first.worktree)}-replaced-`));
  assert.equal(kept.length, 1, "the old clone kept under a suffix");
  const reports = fs.readdirSync(path.join(p.store.dir, "codex")).filter((name) => /^1-report-.+\.md$/.test(name));
  assert.equal(reports.length, 1);
  assert.equal(fs.readFileSync(path.join(p.store.dir, "codex", reports[0]), "utf8"), "old report");
  const file = path.join(p.store.dir, "codex/1.json");
  fs.writeFileSync(file, JSON.stringify({ ...second, state: "running", runnerPid: process.pid }));
  assert.match(p.run(["run", "1"]).stderr, /already has a Codex job|running/i, "a live runner's job is kept");
  fs.writeFileSync(file, JSON.stringify({ ...second, state: "running", runnerPid: 2 ** 22 + 4321 }));
  assert.equal(p.run(["run", "1"]).status, 1, "a dead runner's job is replaced (red again: the fake fails)");
  assert.equal(read(file).state, "red");
  assert.match(p.run(["collect", "1", "--yes"]).stderr, /run it again/i, "collect says how a red job is replaced");
});

test("run: the lock is released once the running job is saved; a relative worktreeRoot is the repository's", async (t) => {
  const p = fixture(t);
  put(p.bin, "codex", `#!/usr/bin/env node\nconst fs = require('node:fs');\nconst lock = ${JSON.stringify(path.join(p.store.dir, "codex.lock"))};\nfs.writeFileSync('.trickster/lock-seen.txt', String(fs.existsSync(lock)));\nfs.writeFileSync(process.argv[process.argv.indexOf('-o') + 1], 'x');\n`);
  fs.chmodSync(path.join(p.bin, "codex"), 0o755);
  assert.equal(p.run(["run", "1"]).status, 0);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  assert.equal(fs.readFileSync(path.join(job.worktree, ".trickster", "lock-seen.txt"), "utf8"), "false", "no lock held while Codex runs");
  const { outside } = lib("jobs");
  const elsewhere = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "trickster-cwd-"));
  t.after(() => fs.rmSync(elsewhere, { recursive: true, force: true }));
  const cwd = process.cwd();
  process.chdir(elsewhere);
  try { assert.equal(native(path.dirname(outside(p.main, "../rel jobs"))), native(p.dir)); } finally { process.chdir(cwd); }
});

test("a fresh clone that fails to set up is removed before any job is saved", (t) => {
  const p = fixture(t);
  const tree = lib("tree");
  const original = tree.clone;
  tree.clone = (...args) => { original(...args); throw new Error("setup broke"); };
  t.after(() => { tree.clone = original; });
  delete require.cache[require.resolve("../scripts/codex/jobs")];
  const jobs = lib("jobs");
  return assert.rejects(jobs.run(p.main, "1", { env: p.env }), /setup broke/).then(() => {
    delete require.cache[require.resolve("../scripts/codex/jobs")];
    assert.equal(fs.existsSync(path.join(p.store.dir, "codex", "1.json")), false);
    const root = path.join(p.dir, "jobs é");
    assert.deepEqual(fs.existsSync(root) ? fs.readdirSync(root) : [], [], "no clone left");
  });
});
