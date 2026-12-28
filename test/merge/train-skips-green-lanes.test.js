// #399 (merge train reuses the lanes ship ran green), the journeys: `trickster ship` saves each green lane in the trust
// folder with the fingerprint of its command and its files' content (Status.save, as #375's per-lane reuse); the train
// reuses a lane only when the merged tree's fingerprint for it matches. The reuse rows are unit tests in
// test/merge/lane-skip.test.js. Here: ship green then train reuses every lane (one line says so), main moving on a lane's files
// runs that lane, the 2-PR group, and the checks that still apply when lanes are reused (risky approval at head,
// tests-first). One shared fixture (PRs 1 and 2 shipped for real: PR 1 changes lanes A and B, PR 2 lane A, PR 2 not
// approved) is built once and snapshotted; each journey restores it. p.ran() is every lane run (ship's and the train's).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { gitIn, copyTree } = require("../helpers/project");
const { put, read } = require("../helpers/ship");
const { train } = require("../helpers/merge-train");
const { reviewing, routeOf } = require("../helpers/review-hook");

const say = (run) => `${run.stdout}\n${run.stderr}`;
const reuseLines = (run) => run.stdout.split(/\r?\n/).filter((line) => /reus/i.test(line));

/** `trickster ship` of PR #n from its branch (its lanes run once each) */
function shipPr(p, n) {
  gitIn(p.wt, "checkout", "-q", `feature/pr${n}`);
  const run = p.run("ship", ["--title", `PR ${n} change`, "--body", p.body]);
  assert.equal(run.status, 0, say(run));
  gitIn(p.wt, "checkout", "-q", "feature/x");
}
const retry = (fn) => { for (let n = 0; ; n += 1) { try { return fn(); } catch (error) { if (n >= 10) throw error; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200); } } };
/** the fixture's folder as it was after the ships, put back before each journey (same paths, so every helper still fits) */
function snapshot(p, t) {
  const snap = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é snap "));
  t.after(() => { try { fs.rmSync(snap, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  copyTree(p.dir, snap);
  return () => {
    for (const name of fs.readdirSync(p.dir)) retry(() => fs.rmSync(path.join(p.dir, name), { recursive: true, force: true }));
    copyTree(snap, p.dir);
  };
}

const LINES = Array.from({ length: 10 }, (_, i) => `line ${i + 1}
`);
/** main gets A/shared.txt (10 lines); both PR branches merge it, PR 1 changes line 1 (a file main can change elsewhere later,
 *  a clean merge), and GitHub's view (heads, pull refs, statuses) follows, before anything is shipped */
function shareFile(p) {
  p.onBase("A/shared.txt", LINES.join(""));
  const heads = [1, 2].map((n) => {
    gitIn(p.wt, "checkout", "-q", `feature/pr${n}`);
    gitIn(p.wt, "merge", "-q", "--no-edit", "origin/main");
    if (n === 1) { put(p.wt, "A/shared.txt", ["line 1 by PR 1\n", ...LINES.slice(1)].join("")); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "PR 1 edits shared"); }
    gitIn(p.wt, "push", "-q", "origin", `HEAD:refs/heads/feature/pr${n}`);
    const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
    p.remoteGit("update-ref", `refs/pull/${n}/head`, sha);
    return sha;
  });
  gitIn(p.wt, "checkout", "-q", "feature/x");
  put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr, i) => ({ ...pr, headRefOid: heads[i] }))));
  put(p.dir, "github.json.statuses", JSON.stringify(Object.fromEntries(heads.map((sha) => [sha, [{ context: "local checks", state: "success" }]]))));
  p.heads = heads;
  p.fact(1, "approved", "reviewer", { sha: heads[0] }); // PR 1's head moved: its approval stands at the new head (#702)
  p.base = p.remoteGit("rev-parse", "refs/heads/main");
}

test("merge train reuses the lanes ship ran green (#399)", { timeout: 600000 }, async (t) => {
  const p = reviewing(train(t, [{ files: { "A/pr1.txt": "one\n", "B/pr1.txt": "one\n" } }, { story: { approved: false } }]));
  shareFile(p);
  shipPr(p, 1); shipPr(p, 2);
  const restore = snapshot(p, t), before = p.ran().length;
  const newRuns = () => p.ran().slice(before);
  const sub = (name, fn) => t.test(name, { timeout: 200000 }, async () => { restore(); await fn(); });

  await sub("ship green, then the train: every lane is reused, no lane runs, one line says so", () => {
    const run = p.train();
    assert.equal(run.status, 0, say(run));
    assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN" });
    assert.deepEqual(p.merges().map((one) => one.head), [p.heads[0]], "merged at its shipped head");
    assert.deepEqual(newRuns(), [], "the train re-ran a lane");
    assert.equal(reuseLines(run).length, 1, `one line says the lanes were reused from ship's green:\n${run.stdout}`);
    assert.deepEqual(p.left(), { worktrees: [], refs: [] });
  });
  await sub("main moved on a lane's files after ship: that lane runs, the other is reused", () => {
    p.onBase("A/base.txt", "main moved\n");
    const run = p.train();
    assert.equal(run.status, 0, say(run));
    assert.equal(p.states()[1], "MERGED", say(run));
    assert.deepEqual(newRuns(), ["A"], "lane A ran in the train, lane B was reused");
  });
  await sub("group: PR 2 changes lane A's files in the merged tree, so A runs once; PR 1's lane B is reused", () => {
    p.fact(2, "approved", "reviewer", { sha: p.heads[1] });
    const run = p.train();
    assert.equal(run.status, 0, say(run));
    assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" });
    assert.deepEqual(p.merges().map((one) => one.head), p.heads, "in order, each at its head");
    assert.deepEqual(newRuns(), ["A"], "A ran once on the merged tree; B was reused");
  });
  await sub("main changed a file PR 1 also changed (a clean merge): every lane of PR 1 runs, none reused", () => {
    p.onBase("A/shared.txt", [...LINES.slice(0, 9), "line 10 by main\n"].join(""));
    const run = p.train();
    assert.equal(run.status, 0, say(run));
    assert.equal(p.states()[1], "MERGED", say(run));
    assert.deepEqual([...new Set(newRuns())].sort(), ["A", "B"], "A and B ran: PR 1's lane B was not reused either");
  });
  await sub("group: main changed a file PR 1 also changed: every lane of PR 1 runs (A and B), PR 2 merges with it", () => {
    p.onBase("A/shared.txt", [...LINES.slice(0, 9), "line 10 by main\n"].join(""));
    p.fact(2, "approved", "reviewer", { sha: p.heads[1] });
    const run = p.train();
    assert.equal(run.status, 0, say(run));
    assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" });
    assert.deepEqual([...new Set(newRuns())].sort(), ["A", "B"], "PR 1's lane B ran, not reused");
  });
  await sub("lanes reused, risky route: no security-reviewer APPROVED at the head still keeps the PR out", () => {
    assert.equal(p.run("story", ["set", "1", "--kind", "chore"], { cwd: p.main }).status, 0); // a risky card on an "other" story would ask for a spec
    routeOf(p, 1, "risky");
    const run = p.train();
    assert.ok(say(run).includes("risky route needs the security-reviewer's APPROVED"), say(run));
    assert.deepEqual(p.states(), { 1: "OPEN", 2: "OPEN" });
    assert.deepEqual(newRuns(), [], "nothing ran in the train");
  });
  await sub("lanes reused, tests-first: a feature story without its test first is not merged", () => {
    const set = p.run("story", ["set", "1", "--kind", "feature"], { cwd: p.main });
    assert.equal(set.status, 0, say(set));
    const run = p.train();
    assert.ok(/before its first code commit/.test(say(run)), say(run));
    assert.deepEqual(p.states(), { 1: "OPEN", 2: "OPEN" });
  });
});
