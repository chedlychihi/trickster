// #953 (docs/specs/one-check-per-merge.md, Test plan 1, 2, 4): on the GitHub route of the dev channel the Version commit carries the PR
// head's green when only the version number changed (case a), or when main was merged in first (case b, merge.behindOk); the one wait is
// on the PR's own head, before the push. Fixture: test/helpers/one-check.js. Next: one-check-merge-2.test.js (5 to 10).
// Lasting (owner rule #869): every test here.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet } = require("../helpers/project");
const { run, NAMES } = require("../helpers/ci-clock");
const { read, put } = require("../helpers/ship");
const Marks = require("../../scripts/story/behind-marks");
const [LINUX, WINDOWS] = NAMES;
const { BRANCH, TIP, GREEN_TIP, clean, lines, MAIN_IN, dev: devWith, moveMain, carriedLine, refusedAt, merged, noPush, stopped } = require("../helpers/one-check");
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const dev = (t, options) => devWith(t, tpls, options);

// --- 1: a green PR ------------------------------------------------------------------------------------------------
test("a green PR: the version commit is pushed, its checks stay pending, no second wait, merged pinned to it", { timeout: 240000 }, (t) => {
  const p = dev(t), result = p.go();
  merged(p, result);
  const head = p.merges()[0].head;
  assert.equal(p.waits(), 0, "no wait at all");
  assert.match(p.remoteGit("log", "-1", "--format=%s", head), /^Version /);
  assert.deepEqual(p.parents(head), [p.heads[0]], "the Version commit sits on the PR's own head");
  const call = p.calls().find((args) => args[1] === "merge");
  assert.equal(call[call.indexOf("--match-head-commit") + 1], head);
  carriedLine(p, result, head, p.heads[0]);
});

// --- 2: the one wait is before the push -----------------------------------------------------------------------------
test("a pending PR: nothing is pushed while it is not green; then as a green one", { timeout: 240000 }, (t) => {
  const p = dev(t, { prPending: true, steps: { 2: GREEN_TIP } }), result = p.go();
  merged(p, result);
  assert.equal(p.waits(), 2, "the wait on the PR's own head, no other");
  assert.deepEqual(p.tips(), [p.heads[0], p.heads[0]], "the branch still held the PR's head at each wait");
  carriedLine(p, result, p.merges()[0].head, p.heads[0]);
});

test("a red PR is refused and nothing is pushed; --no-wait refuses a pending one at once", { timeout: 240000 }, async (t) => {
  await t.test("red", { timeout: 240000 }, (t) => {
    const p = dev(t, { prPending: true });
    fs.writeFileSync(`${p.file}.plist`, JSON.stringify([run(LINUX, "fail"), run(WINDOWS)]));
    refusedAt(p, p.go(), /check \(ubuntu-latest\) fail/);
    noPush(p);
  });
  await t.test("--no-wait", { timeout: 240000 }, (t) => {
    const p = dev(t, { prPending: true });
    refusedAt(p, p.run("merge", ["1", "--no-wait"]), /PR checks not done: check \(ubuntu-latest\) pending/);
    noPush(p);
    assert.equal(p.waits(), 0);
  });
});

// --- 4: case b, main merged in first ------------------------------------------------------------------------------
test("case b: main bumped the version and changed other files: merged in, the green carries, the mark of a PR behind main is left", { timeout: 240000 }, (t) => {
  const p = dev(t, { behind: true, merge: clean }), main = p.remoteGit("rev-parse", "refs/heads/main"), result = p.go();
  merged(p, result);
  const head = p.merges()[0].head;
  assert.equal(p.waits(), 0);
  assert.deepEqual(p.parents(head).length, 1);
  assert.deepEqual(p.parents(p.parents(head)[0]), [p.heads[0], main], "the Version commit sits on the merge of the PR's head and main");
  carriedLine(p, result, head, p.heads[0], MAIN_IN);
  const mark = Marks.all(p.state)[1];
  assert.ok(mark, "the merge wrote the mark: the limit of merges without a green main run counts it");
  assert.equal(mark.sha, read(p.file)[0].mergeCommit.oid, "the mark holds the merge commit");
});

// no case b: the merge-in of the dev route is refused before any wait or push, as today (the fallback route, test 9, merges it in itself)
test("no case b (a file both changed, or merge.behindOk off): a PR behind main is refused as today: no wait on the old head, nothing pushed", { timeout: 240000 }, async (t) => {
  const cases = {
    "a file both changed": [{ merge: clean, base: { "A/shared.txt": lines("line") }, prFiles: { "A/shared.txt": lines("line").replace("line 1\n", "line 1 by the PR\n") } },
      (p) => moveMain(p, { "A/shared.txt": lines("line").replace("line 20\n", "line 20 by main\n") })],
    "merge.behindOk off": [{}, () => {}],
  };
  for (const [name, [options, change]] of Object.entries(cases)) await t.test(name, { timeout: 240000 }, (t) => {
    const p = dev(t, { behind: true, prPending: true, ...options });
    change(p);
    // smoother-work.md value 9: behindOk off gives no reason, so the line ends as before
    refusedAt(p, p.go(), name === "merge.behindOk off" ? /behind main: merge it in, CI runs again\r?$/m : /behind main: merge it in, CI runs again/);
    noPush(p);
    assert.equal(p.waits(), 0);
  });
});

test("case b: main moves during the wait: judged again before the push; the green already read counts", { timeout: 240000 }, (t) => {
  const moved = `fs.writeFileSync(file + ".moved", inRemote("rev-parse", "refs/heads/main"));`;
  const p = dev(t, { behind: true, merge: clean, prPending: true, steps: { 1: `tools.moveBase(); ${moved}`, 2: GREEN_TIP } });
  const result = p.go();
  merged(p, result);
  const head = p.merges()[0].head, now = fs.readFileSync(`${p.file}.moved`, "utf8").trim();
  assert.deepEqual(p.tips(), [p.heads[0], p.heads[0]], "nothing pushed during the wait");
  assert.deepEqual(p.parents(p.parents(head)[0]), [p.heads[0], now], "the merge-in uses main as it stood after the wait");
  carriedLine(p, result, head, p.heads[0], MAIN_IN);
});

// the security review of 14-12: main's change was merged in and carried, though acceptBehind had refused it
test("main gains a file that no PR may be behind on, during the wait: nothing is carried, the new head waits for its own checks", { timeout: 240000 }, (t) => {
  const moved = `inRemote("update-ref", "refs/heads/main", inRemote("rev-parse", "refs/heads/later"));`;
  const p = dev(t, { behind: true, merge: clean, prPending: true, steps: { 1: moved, 2: GREEN_TIP, 4: GREEN_TIP } });
  put(p.main, ".github/probe.yml", "name: probe\n");
  p.git("add", "-A"); p.git("commit", "-qm", "main: a workflow file"); p.git("push", "-q", "origin", "HEAD:refs/heads/later");
  const result = p.go();
  merged(p, result);
  const head = p.merges()[0].head;
  assert.doesNotMatch(result.stdout, /checks carried/);
  assert.deepEqual(p.tips(), [p.heads[0], p.heads[0], head, head], "two waits on the PR's head, then the new head's own checks");
});

test("case b: a mark that cannot be written refuses the merge, nothing pushed", { timeout: 240000 }, (t) => {
  const p = dev(t, { behind: true, merge: clean });
  const preload = path.join(p.dir, "no mark é.js"); // the rename that writes behind-prs.json fails (the same on every system)
  fs.writeFileSync(preload, `const fs = require("node:fs"), rename = fs.renameSync;
fs.renameSync = (from, to, ...rest) => { if (/behind-prs\\.json$/.test(String(to))) throw Object.assign(new Error("EIO: no write"), { code: "EIO" }); return rename(from, to, ...rest); };
`);
  p.env.NODE_OPTIONS = `${p.env.NODE_OPTIONS} --require ${JSON.stringify(preload.replace(/\\/g, "/"))}`;
  refusedAt(p, p.go(), /mark/i);
  noPush(p);
});
