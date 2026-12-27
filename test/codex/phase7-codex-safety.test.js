// Phase 7: only fake Codex runs. Collection uses throwaway full clones, never this repository's index.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, gitIn } = require("../helpers/project");
const { put, read } = require("../helpers/lanes");
const lib = (name) => require(`../../scripts/codex/${name}`);
const native = (file) => fs.realpathSync.native(file);
const { fixture } = require("../helpers/codex");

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
  require("../../scripts/lib/artifacts").copyTree(path.join(job.worktree, ".git"), elsewhere);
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
  const fetchAt = text.indexOf("follow(job, stage, made)"); // moved.js: fetch, update-ref, reset, restore (#1283)
  const lastCheck = text.lastIndexOf("checkGitSetup(job)", fetchAt);
  assert.ok(fetchAt > 0 && lastCheck > text.indexOf("lanes(stage, store, { trust, files })"), "a check after the lanes run, before fetch/update-ref/reset");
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
  const dashboard = require("../../scripts/dashboard/server").createDashboard({ root: p.main, port: 0, user: "test" });
  await dashboard.listen(); t.after(() => dashboard.close());
  const texts = [];
  for (const n of [0, 1, 2, 3, 4]) {
    const page = await fetch(`${dashboard.url}api/codex/1/diff?file=${n}`);
    if (page.status !== 200) break;
    texts.push((await page.json()).text);
  }
  assert.match(texts.join("\n"), /value\.js/);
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
  fs.writeFileSync(file, JSON.stringify({ ...second, state: "running", runnerPid: process.pid, runnerStart: undefined }));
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

// #229: collect holds codex.lock only around the job record, never during its lanes (a second job may start meanwhile)
test("collect: codex.lock is free while its lanes run, and the job is still collected", (t) => {
  const p = fixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  const lock = JSON.stringify(path.join(p.store.dir, "codex.lock")), seen = path.join(p.dir, "lock-seen.txt");
  put(job.worktree, "test/value.test.js", `const fs = require('node:fs');\nfs.appendFileSync(${JSON.stringify(seen)}, String(fs.existsSync(${lock})) + '\\n');\nrequire('node:assert/strict').equal(require('../value'), 42);\n`);
  const collected = p.run(["collect", "1", "--yes"]); assert.equal(collected.status, 0, collected.stderr);
  assert.deepEqual(fs.readFileSync(seen, "utf8").trim().split(/\r?\n/), ["false", "false"], "the tests-first and the final lane ran without the lock");
  assert.equal(read(path.join(p.store.dir, "codex/1.json")).state, "collected");
});

/** A done job whose test file rewrites the job record while collect's lane runs, then checks value.js against `expected` */
function rewrittenDuringLanes(t, expected) {
  const p = fixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  const file = path.join(p.store.dir, "codex/1.json"), job = read(file);
  put(job.worktree, "test/value.test.js", `const fs = require('node:fs'), file = ${JSON.stringify(file)};\nfs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), startedAt: 'rewritten' }));\nrequire('node:assert/strict').equal(require('../value'), ${expected});\n`);
  return { p, file };
}

test("collect: a job record rewritten while its lanes run is refused and kept as it is", (t) => {
  const { p, file } = rewrittenDuringLanes(t, 42);
  const collected = p.run(["collect", "1", "--yes"]);
  assert.equal(collected.status, 1, collected.stdout);
  assert.match(collected.stderr, /changed while its lanes ran/);
  assert.deepEqual([read(file).state, read(file).startedAt], ["done", "rewritten"], "the other writer's record is not overwritten");
});

test("collect: a red final lane does not save the job red over a record rewritten meanwhile", (t) => {
  const { p, file } = rewrittenDuringLanes(t, 7);
  const collected = p.run(["collect", "1", "--yes"]);
  assert.equal(collected.status, 1, collected.stdout);
  assert.match(collected.stderr, /Final tests failed/);
  assert.deepEqual([read(file).state, read(file).startedAt], ["done", "rewritten"], "no red save over the other writer's record");
});

test("a fresh clone that fails to set up is removed before any job is saved", (t) => {
  const p = fixture(t);
  const tree = lib("tree");
  const original = tree.clone;
  tree.clone = (...args) => { original(...args); throw new Error("setup broke"); };
  t.after(() => { tree.clone = original; });
  delete require.cache[require.resolve("../../scripts/codex/jobs")];
  const jobs = lib("jobs");
  return assert.rejects(jobs.run(p.main, "1", { env: p.env }), /setup broke/).then(() => {
    delete require.cache[require.resolve("../../scripts/codex/jobs")];
    assert.equal(fs.existsSync(path.join(p.store.dir, "codex", "1.json")), false);
    const root = path.join(p.dir, "jobs é");
    assert.deepEqual(fs.existsSync(root) ? fs.readdirSync(root) : [], [], "no clone left");
  });
});

// #633: the sweep spares its caller and the caller's ancestors, even when they sit under the swept folder
test("sweep: the caller and its parent under the swept folder survive, another process there dies", { timeout: 180000 }, async (t) => {
  const root = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "sweep é-"));
  const { spawn, spawnSync } = require("node:child_process");
  const other = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { cwd: root, stdio: "ignore", windowsHide: true });
  const gone = new Promise((done) => other.on("exit", done));
  t.after(async () => { other.kill(); await gone; try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* a leftover temp folder fails no test */ } });
  const caller = `require(${JSON.stringify(path.join(ROOT, "scripts", "codex", "sweep.js"))}).sweep(process.cwd()); process.stdout.write("caller alive, ");`;
  const parent = `const r = require("node:child_process").spawnSync(process.execPath, ["-e", ${JSON.stringify(caller)}], { encoding: "utf8", windowsHide: true }); process.stdout.write(r.stdout + "parent alive");`;
  const run = spawnSync(process.execPath, ["-e", parent], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(run.stdout, "caller alive, parent alive", run.stderr);
  await gone; // the unrelated process under the folder was killed
});

// #1185: looking a cmdlet up over PSModulePath costs seconds without the runner's module cache: the sweep imports by full path
test("sweep: takes no module from PSModulePath, still kills", { timeout: 180000, skip: process.platform !== "win32" && "PowerShell only" }, async (t) => {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "sweep é-")), mark = path.join(dir, "loaded.txt"), { spawn, spawnSync } = require("node:child_process");
  put(dir, "modules/Planted/Planted.psm1", "Set-Content -LiteralPath $env:PLANTED_MARK -Value loaded\nfunction Get-CimInstance { CimCmdlets\\Get-CimInstance @args }\n");
  const other = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { cwd: dir, stdio: "ignore", windowsHide: true }), gone = new Promise((done) => other.on("exit", done));
  t.after(async () => { other.kill(); await gone; try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== "psmodulepath"));
  const modules = `${path.join(dir, "modules")};${path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "Modules")}`; // the planted one first
  const run = spawnSync(process.execPath, ["-e", `require(${JSON.stringify(path.join(ROOT, "scripts", "codex", "sweep.js"))}).sweep(${JSON.stringify(dir)})`], { env: { ...env, PSModulePath: modules, PLANTED_MARK: mark }, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(run.status, 0, run.stderr); assert.equal(fs.existsSync(mark), false, "a module of PSModulePath was loaded"); await gone;
});
/** A job on a story branch with its own commits (main stays behind), "Tests first:" recorded; Codex then changes only value.js */
function branched(t, before, after) {
  const p = fixture(t, true, "dirty");
  put(p.bin, "codex", "#!/usr/bin/env node\nconst fs = require('node:fs');\nconst args = process.argv.slice(2);\nprocess.stdin.resume();\nprocess.stdin.on('end', () => { fs.writeFileSync('value.js', 'module.exports = 42;\\n'); fs.writeFileSync(args[args.indexOf('-o') + 1], 'DONE 1/1'); });\n");
  p.git("switch", "-q", "feature/a-1-value");
  const add = (file, text, subject) => { put(p.main, file, text); p.git("add", "-A"); p.git("commit", "-qm", subject); };
  if (before) add(...before);
  add("test/value.test.js", "require('node:assert/strict').equal(require('../value'), 42);\n", "Tests first: #1 Value");
  const tests = p.git("rev-parse", "HEAD").trim();
  if (after) add(...after);
  p.git("switch", "-q", "main");
  p.store.record({ story: 1, kind: "tests-written", data: { branch: "feature/a-1-value", commit: tests, failing: 1 } });
  const ran = p.run(["run", "1"]); assert.equal(ran.status, 0, ran.stderr);
  return p;
}

test("collect accepts a docs commit after the tests commit", { timeout: 180000 }, (t) => {
  const p = branched(t, null, ["docs/spec.md", "spec\n", "docs: spec"]);
  const done = p.run(["collect", "1", "--yes"]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(read(path.join(p.store.dir, "codex/1.json")).state, "collected");
});

test("collect refuses a Tests first commit that comes after a code commit of the branch", { timeout: 180000 }, (t) => {
  const p = branched(t, ["other.js", "module.exports = 1;\n", "wip: code first"]);
  const done = p.run(["collect", "1", "--yes"]);
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, /Tests first/);
});
