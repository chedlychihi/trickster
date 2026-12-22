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
