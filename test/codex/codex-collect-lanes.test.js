// #639: collect runs the lanes of the job's own tree, and the job's new test files. Fake codex only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { put, read } = require("../helpers/lanes");
const { fixture, testCommand } = require("../helpers/codex");
const approval = require("../../scripts/lanes/approval");

const OLD = testCommand("test/old.test.js");
const lane = (command) => [{ name: "unit", command, files: ["test/**"] }];
/** Commits files on the job's base branch only: the main checkout stays as it was */
function onBranch(p, files) {
  for (const [file, text] of Object.entries(files)) put(p.main, file, text);
  p.git("add", "-A"); p.git("commit", "-qm", "branch only");
  p.git("branch", "-f", "feature/a-1-value", "HEAD");
  p.git("reset", "-q", "--hard", "HEAD~1");
}
const setLanes = (text, command) => JSON.stringify({ ...JSON.parse(text), lanes: lane(command) });
/** A done job whose base lane names only test/old.test.js, so the job's test/value.test.js is in no lane */
function newTestJob(t, { command = OLD, checkout = command } = {}) {
  const p = fixture(t, true, "dirty");
  const config = fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8");
  onBranch(p, { "test/old.test.js": "", "trickster.config.json": setLanes(config, command) });
  put(p.main, "trickster.config.json", setLanes(config, checkout));
  approval.record(p.trust, OLD);
  const ran = p.run(["run", "1"]); assert.equal(ran.status, 0, ran.stderr);
  p.job = () => read(path.join(p.store.dir, "codex/1.json"));
  p.collect = () => p.run(["collect", "1", "--yes"]);
  return p;
}
const untouched = (p) => assert.equal(gitIn(p.job().worktree, "rev-parse", "HEAD").trim(), p.job().base);

test("collect runs the job's own lane list when the checkout's lane names a test file the base lacks", { timeout: 180000 }, (t) => {
  const p = fixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  const file = path.join(p.main, "trickster.config.json");
  const newer = testCommand("test/value.test.js", "test/later.test.js");
  fs.writeFileSync(file, setLanes(fs.readFileSync(file, "utf8"), newer));
  approval.record(p.trust, testCommand("test/value.test.js")); // the head is approved: only the missing file refuses
  const collected = p.run(["collect", "1", "--yes"]);
  assert.equal(collected.status, 0, collected.stderr);
});

test("collect runs a new test file that is in no lane, sees it fail, and records the Tests first commit", { timeout: 180000 }, (t) => {
  const p = newTestJob(t);
  const collected = p.collect(); assert.equal(collected.status, 0, collected.stderr);
  const job = p.job();
  assert.equal(job.state, "collected"); assert.ok(job.failing > 0);
  const first = gitIn(job.worktree, "rev-parse", "HEAD~1").trim();
  assert.match(gitIn(job.worktree, "log", "-1", "--format=%s", first), /^Tests first:/);
  const facts = require("../../scripts/story/facts").readFacts(p.store.factsFile).facts;
  assert.equal(facts.filter((one) => one.kind === "tests-written").at(-1).data.commit, first);
});

test("collect refuses a new test that passes before the code, naming the file", { timeout: 180000 }, (t) => {
  const p = newTestJob(t);
  put(p.job().worktree, "test/value.test.js", "require('node:assert/strict').equal(1, 1);\n");
  const collected = p.collect();
  assert.equal(collected.status, 1, collected.stdout);
  assert.match(collected.stderr, /must fail.*test\/value\.test\.js/);
  untouched(p);
});

test("collect refuses a new test that still fails after the code", { timeout: 180000 }, (t) => {
  const p = newTestJob(t);
  put(p.job().worktree, "test/value.test.js", "require('node:assert/strict').equal(require('../value'), 7);\n");
  const collected = p.collect();
  assert.equal(collected.status, 1, collected.stdout);
  assert.match(collected.stderr, /Final tests failed/);
  untouched(p);
});

test("collect refuses unapproved flags in the job's config and runs nothing", { timeout: 180000 }, (t) => {
  const p = newTestJob(t, { command: OLD.replace("60000", "61000"), checkout: OLD });
  const seen = path.join(p.dir, "ran.txt");
  put(p.job().worktree, "test/value.test.js", `require('node:fs').writeFileSync(${JSON.stringify(seen)}, 'ran');\nthrow new Error('red');\n`);
  const collected = p.collect();
  assert.equal(collected.status, 1, collected.stdout);
  assert.match(collected.stderr, /unapproved/);
  assert.equal(fs.existsSync(seen), false);
  untouched(p);
});

test("collect refuses a job config it cannot parse, naming it", { timeout: 180000 }, (t) => {
  const p = newTestJob(t);
  const job = p.job();
  // the job's base itself holds the broken config
  put(job.worktree, "trickster.config.json", "{ broken");
  gitIn(job.worktree, "commit", "-qm", "broken config", "--", "trickster.config.json");
  const file = path.join(p.store.dir, "codex/1.json");
  p.git("fetch", "-q", job.worktree, "HEAD"); p.git("branch", "-f", job.branch, "FETCH_HEAD"); // the story's branch is at that base too (#1283)
  fs.writeFileSync(file, JSON.stringify({ ...job, base: gitIn(job.worktree, "rev-parse", "HEAD").trim(), gitPrint: require("../../scripts/codex/tree").gitPrint(job.worktree) }));
  const collected = p.collect();
  assert.equal(collected.status, 1, collected.stdout);
  assert.match(collected.stderr, /Job tree: trickster\.config\.json is not valid JSON/);
});

test("collect runs a new test file outside a testGlob lane's glob with that lane's runner", { timeout: 180000 }, (t) => {
  const glob = "test/old*.test.js";
  const p = fixture(t, true, "dirty");
  const config = JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8"));
  config.lanes = [{ name: "unit", command: testCommand().trim(), testGlob: glob, files: ["test/**"] }];
  put(p.main, "trickster.config.json", JSON.stringify(config));
  put(p.main, "test/old.test.js", "");
  p.git("add", "-A"); p.git("commit", "-qm", "glob lane"); p.git("branch", "-f", "feature/a-1-value", "HEAD");
  approval.record(p.trust, testCommand().trim(), [], glob);
  assert.equal(p.run(["run", "1"]).status, 0);
  const collected = p.run(["collect", "1", "--yes"]);
  assert.equal(collected.status, 0, collected.stderr);
});

/** Replaces the job's tests with one file and its two patches (a link: mode 120000 over a file holding its target) */
function patched(p, file, text, mode) {
  const { worktree, base } = p.job();
  fs.rmSync(path.join(worktree, "test/value.test.js"));
  put(worktree, file, text);
  put(worktree, "value.js", "module.exports = 42;\n"); // LF: the patch applies as eol=lf
  gitIn(worktree, "add", "-N", "new.bin", file);
  let tests = gitIn(worktree, "diff", "--binary", base, "--", file);
  if (mode) tests = tests.replace("new file mode 100644", `new file mode ${mode}`);
  put(worktree, ".trickster/implementation.patch", gitIn(worktree, "diff", "--binary", base, "--", "value.js", "new.bin", "obsolete.txt"));
  put(worktree, ".trickster/tests-first.patch", tests);
}

for (const [name, change, why] of [
  ["a test file outside test/", ["spec/value.test.js", "throw 1;\n"], /spec\/value\.test\.js: not a \.test\.js under test\//],
  ["a test file that is a link", ["test/link.test.js", "old.test.js", "120000"], /test\/link\.test\.js: link/],
  ["a tests-only patch without a *.test.js file", ["test/data.txt", "x\n"], /no \*\.test\.js file/],
]) {
  test(`collect refuses ${name}`, { timeout: 180000 }, (t) => {
    const p = newTestJob(t);
    patched(p, ...change);
    const collected = p.collect();
    assert.equal(collected.status, 1, collected.stdout);
    assert.match(collected.stderr, why);
    untouched(p);
  });
}

test("collection honors approvals covering env.pass; passed names stay out of the Codex job", { timeout: 180000 }, (t) => {
  const p = fixture(t, true, "dirty", { env: { pass: ["PHASE7_SECRET"] } });
  const hash = require("../../scripts/lanes/approval").commandHash(testCommand("test/value.test.js"), ["PHASE7_SECRET"]);
  put(p.trust, "approvals.json", JSON.stringify({ [hash]: true }));
  assert.equal(p.run(["run", "1"]).status, 0);
  const job = read(path.join(p.store.dir, "codex/1.json"));
  assert.equal(read(path.join(job.worktree, ".trickster/capture.json")).secret, undefined);
  const tests = fs.readFileSync(path.join(job.worktree, "test/value.test.js"), "utf8");
  put(job.worktree, "test/value.test.js", `${tests}require('node:assert/strict').equal(process.env.PHASE7_SECRET, 'hidden');\n`);
  const result = p.run(["collect", "1", "--yes"]); assert.equal(result.status, 0, result.stderr);
});

test("a red collect lane voids every saved green of its key and keeps other lanes", { timeout: 180000 }, async (t) => {
  const { fixture: laneFixture, seed } = require("../helpers/lanes");
  const Status = require("../../scripts/ship/status");
  const { loadConfig } = require("../../scripts/lib/config");
  const p = laneFixture(t);
  put(p.wt, "A.js", "if (require('node:fs').existsSync('.trickster-count-failA')) throw new Error('red');\n");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "conditional lane");
  seed(p);
  const config = loadConfig(p.wt), ctx = { root: p.wt, trust: p.trust, config };
  const parent = gitIn(p.wt, "rev-parse", "HEAD").trim();
  Status.save(ctx, parent, config.lanes);
  put(p.wt, "uncovered.txt", "another source with the same lane keys");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "unrelated");
  const head = gitIn(p.wt, "rev-parse", "HEAD").trim();
  Status.save(ctx, head, config.lanes);
  put(p.wt, ".trickster-count-failA", "fail");
  await assert.rejects(require("../../scripts/codex/collect").lanes(p.wt, null, { trust: p.trust }), /Final tests failed: A/);
  for (const sha of [parent, head])
    assert.deepEqual(Status.greenLanes(ctx, sha, config.lanes, { root: p.wt }).map((lane) => lane.name), ["B"]);
});
