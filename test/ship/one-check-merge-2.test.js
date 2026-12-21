// #953 (docs/specs/one-check-per-merge.md, Test plan 5 to 10): the last read at the version commit, a head that moves, a merge run again,
// the review gate, the fallback route and the security approval. Fixture: test/helpers/one-check.js; plan 1 to 4: one-check-merge.test.js.
// Lasting (owner rule #869): every test here.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { templateSet } = require("../helpers/project");
const { run, NAMES, both } = require("../helpers/ci-clock");
const { read } = require("../helpers/ship");
const { hosted } = require("../helpers/ci-hosted");
const { secured } = require("../helpers/secured");
const [LINUX, WINDOWS] = NAMES;
const { BRANCH, TIP, GREEN_TIP, clean, lines, MAIN_IN, dev: devWith, moveMain, carriedLine, refusedAt, merged, noPush, stopped } = require("../helpers/one-check");
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const dev = (t, options) => devWith(t, tpls, options);

// --- 5: the last read ----------------------------------------------------------------------------------------------
test("the last read at the version commit: a red or cancelled check of any name refuses; a required one not listed yet is waited for", { timeout: 240000 }, async (t) => {
  const pending = (name) => run(name, "pending");
  const cases = {
    "a required check red": [[run(LINUX, "fail"), pending(WINDOWS)], /PR checks red: check \(ubuntu-latest\) fail/],
    "a required check cancelled": [[pending(LINUX), run(WINDOWS, "cancel")], /check \(windows-latest\) cancelled: run it again/],
    "another name red": [[...both("pending"), run("lint", "fail", { workflow: "other" })], /lint fail/],
  };
  for (const [name, [list, line]] of Object.entries(cases)) await t.test(name, { timeout: 240000 }, (t) => {
    const p = dev(t);
    fs.writeFileSync(`${p.file}.vlist`, JSON.stringify(list));
    refusedAt(p, p.go(), line);
  });
  await t.test("not listed yet", { timeout: 240000 }, (t) => {
    const p = dev(t, { steps: { 1: `fs.writeFileSync(file + ".vlist", ${JSON.stringify(JSON.stringify(both("pending")))});` } });
    fs.writeFileSync(`${p.file}.vlist`, JSON.stringify([pending(LINUX)]));
    merged(p, p.go());
    assert.equal(p.waits(), 1, "waited until the second name was listed, then carried its pending state");
  });
});

// --- 6: the head moves ---------------------------------------------------------------------------------------------
test("the PR's head moves between the wait and the push, or another clone pushes first: refused, nothing merged", { timeout: 240000 }, async (t) => {
  const other = `inRemote("update-ref", "${BRANCH}", inRemote("commit-tree", ${TIP} + "^{tree}", "-p", ${TIP}, "-m", "other clone"));`;
  await t.test("the head moves", { timeout: 240000 }, (t) => {
    const p = dev(t, { prPending: true, steps: { 1: "tools.moveHead();" } });
    refusedAt(p, p.go(), /PR head moved/);
    noPush(p);
  });
  await t.test("another clone pushes first", { timeout: 240000 }, (t) => {
    const p = dev(t, { prPending: true, steps: { 1: other } });
    refusedAt(p, p.go(), /head moved|could not push/);
    assert.equal(p.remoteGit("log", "-1", "--format=%s", p.tip()), "other clone", "our version commit was never pushed over it");
    assert.deepEqual(p.parents(p.tip()), [p.heads[0]]);
  });
});

// --- 7: a merge run again after its push ---------------------------------------------------------------------------
test("a merge run again after its push: the checks of the version commit decide, then it merges that commit", { timeout: 240000 }, (t) => {
  const p = dev(t, { steps: { 2: GREEN_TIP } }), version = stopped(p);
  merged(p, p.go());
  assert.equal(p.waits(), 2);
  assert.equal(p.merges()[0].head, version, "the pushed version commit merged, no new one");
});

test("a merge run again with its number taken meanwhile: a second version commit waits for the first's green, then carries it", { timeout: 240000 }, (t) => {
  const p = dev(t, { steps: { 2: GREEN_TIP } }), first = stopped(p);
  p.remoteGit("update-ref", `refs/tags/v${p.remoteGit("log", "-1", "--format=%s", first).replace(/^Version /, "")}`, p.remoteGit("rev-parse", "refs/heads/main"));
  const result = p.go();
  merged(p, result);
  const head = p.merges()[0].head;
  assert.deepEqual(p.parents(head), [first], "the second version commit goes on top of the first");
  assert.deepEqual(p.tips(), [first, first], "nothing was pushed until the first one was green");
  assert.equal(p.waits(), 2, "one wait, on the first version commit");
  carriedLine(p, result, head, first);
});

// --- 8: the review gate and the train never carry ------------------------------------------------------------------
test("decideChecks carries nothing by default: a pending required check is not green", { timeout: 240000 }, (t) => {
  const p = hosted(t, { checks: both("pending") }), previous = { ...process.env };
  Object.assign(process.env, p.env);
  t.after(() => { for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous); });
  const { context, baseGate } = require("../../scripts/ship/context");
  const got = require("../../scripts/ship/ci-merge").decideChecks(context(p.wt), baseGate(p.wt, "main"), p.repo, read(p.file)[0]);
  assert.match(got.why, /PR checks not done: .*pending/);
});

// --- 9: a workflow edit takes the fallback route ------------------------------------------------------------------
test("a PR that edits the workflow: no wait on the old head, the local gate runs first, the new head waits for its own checks", { timeout: 240000 }, (t) => {
  const OTHER = "name: other\non: pull_request\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    steps: []\n";
  const p = dev(t, { prPending: true, prFiles: { ".github/workflows/x.yml": OTHER, "A/pr1.txt": "change 1\n" }, steps: { 2: GREEN_TIP } });
  secured(p, { branch: "feature/pr1", sha: p.heads[0], add: false });
  const result = p.go();
  merged(p, result);
  assert.ok(p.ran().length > 0, "the local gate ran");
  assert.notEqual(p.tips()[0], p.heads[0], "pushed before the first wait");
  assert.doesNotMatch(result.stdout, /checks carried from/);
});

// --- 10: the security approval over a merge-in ---------------------------------------------------------------------
test("a security approval at the PR's head, case b: the merge passes, and so does a run again after its push", { timeout: 240000 }, async (t) => {
  const files = { "scripts/hooks/x.js": "module.exports = 1;\n" };
  await t.test("the merge", { timeout: 240000 }, (t) => {
    const p = dev(t, { behind: true, merge: clean, prFiles: files });
    secured(p, { branch: "feature/pr1", sha: p.heads[0], add: false });
    const result = p.go();
    merged(p, result);
    carriedLine(p, result, p.merges()[0].head, p.heads[0], MAIN_IN);
  });
  await t.test("a run again", { timeout: 240000 }, (t) => {
    const p = dev(t, { behind: true, merge: clean, prFiles: files, steps: { 2: GREEN_TIP } });
    secured(p, { branch: "feature/pr1", sha: p.heads[0], add: false });
    const version = stopped(p);
    merged(p, p.go());
    assert.equal(p.merges()[0].head, version);
  });
});
