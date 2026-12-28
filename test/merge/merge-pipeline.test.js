// #756 parts 1 and 2 (docs/specs/agent-mark.md, Spec values 3-7; Test plan "Journey merge-pipeline"): a ready PR goes through one
// `trickster merge` run, queued or behind main, and a stale verdict is named before merge refuses it. The fake gh, a temp origin
// (bare remote) and the merge gate's fixtures (test/helpers/merge-train.js for the local route and the dev channel,
// test/helpers/ci-hosted.js for the github route); temp folders with spaces and non-ASCII letters; every child is stopped.
// Choices of these tests (the spec leaves them):
// - value 3: the second `merge` of a held lock exits 0 and prints `queued behind PR 1`; the running merge merges the queue
//   (both PRs MERGED) before it returns; the lock is held by a real `merge 1` kept in its gate by the lane file `hold`.
// - value 4: on the github route, a story's PR that shares a file with main: the merge brings main in, pushes the PR branch and merges the new head
//   (the `--match-head-commit` of gh is not the old head, and holds main's commit); a conflict names the files and pushes nothing.
// - value 5: tests plus docs files (no code, no `Tests first:` commit, no tests-written fact) pass the tests-first gate of a feature story.
// - value 6: the dev channel's Version commit moves the head by the merge's own hand: `--auto` merges; a head moved by someone else refuses.
// - value 7: `next <story>` reads the story branch's head from the local git (no gh) and prints the line for a verdict at an older sha.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet, gitIn } = require("../helpers/project");
const { train, say } = require("../helpers/merge-train");
const { hosted, refused, merged } = require("../helpers/ci-hosted");
const { both } = require("../helpers/ci-clock");
const { until } = require("../helpers/ship");
const { seedState, entry } = require("../helpers/switch");
const { trustDir } = require("../../scripts/lib/main-checkout");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const FOLLOW = { FAKE_GH_FOLLOW: "1" }; // as on GitHub: a push to the PR branch moves the PR head
const remoteOf = (p, ...args) => gitIn(p.dir, "--git-dir", p.remote, ...args).trim();
const lines = (text) => Array.from({ length: 20 }, (_, at) => `${text} ${at + 1}`).join("\n") + "\n";
const autoOn = (p) => seedState(trustDir(p.main), { autoMerge: entry("on") });

test("3. a merge on a held lock queues the PR and returns; the running merge merges it after its own PR, in order", { timeout: 240000 }, async (t) => {
  const p = train(t, [{ files: { "A/pr1.txt": "one\n", hold: "1\n" } }, {}], { template: tpls });
  const common = path.join(p.main, ".git");
  const first = p.start("merge", ["1"]);
  await until(() => fs.existsSync(path.join(common, "lane-held")));
  const queued = p.run("merge", ["2"]);
  fs.writeFileSync(path.join(common, "lane-release"), "");
  const ended = await first.done;
  assert.equal(queued.status, 0, say(queued));
  assert.match(queued.stdout, /queued behind PR 1\b/);
  assert.equal(ended.code, 0, ended.output);
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" });
  const order = p.calls().filter((args) => args[0] === "pr" && args[1] === "merge").map((args) => args[2]);
  assert.deepEqual(order, ["1", "2"], "the queue goes in order, after the running PR");
});

test("4. a story's PR behind main that shares a file is brought up to main by the merge itself, pushed, and merged at the new head", { timeout: 240000 }, (t) => {
  const p = hosted(t, { config: { template: tpls }, base: { "A/shared.txt": lines("line") }, files: { "A/shared.txt": lines("line").replace("line 1\n", "line 1 by the PR\n") } });
  const added = p.run("story", ["add", "Cart", "--kind", "other", "--branch", "feature/x"], { env: p.env });
  assert.equal(added.status, 0, say(added));
  p.onBase("A/shared.txt", lines("line").replace("line 20\n", "line 20 by main\n"));
  const base = remoteOf(p, "rev-parse", "refs/heads/main");
  const run = p.merge(FOLLOW);
  merged(p, run);
  const call = p.calls().find((args) => args[1] === "merge");
  const head = call[call.indexOf("--match-head-commit") + 1];
  assert.notEqual(head, p.sha, "the merge pins the new head, not the old one");
  assert.doesNotThrow(() => remoteOf(p, "merge-base", "--is-ancestor", base, head), "main's commit is in the merged head");
  assert.doesNotThrow(() => remoteOf(p, "merge-base", "--is-ancestor", p.sha, head), "the PR's own commit is in it too");
});

test("4. a PR behind main with a conflict stops naming the files and the pr-shipper, and pushes nothing", { timeout: 240000 }, (t) => {
  const p = hosted(t, { config: { template: tpls }, base: { "A/shared.txt": lines("line") }, files: { "A/shared.txt": lines("line").replace("line 1\n", "line 1 by the PR\n") } });
  p.onBase("A/shared.txt", lines("line").replace("line 1\n", "line 1 by main\n"));
  refused(p, p.merge(FOLLOW), /behind main with a conflict in A[\\/]shared\.txt: the pr-shipper resolves it/);
  assert.equal(remoteOf(p, "rev-parse", "refs/heads/feature/x"), p.sha, "the PR branch is as it was");
});

test("5. a branch of tests and docs files passes the tests-first gate with no Tests first commit and no hand fact", { timeout: 240000 }, (t) => {
  const p = hosted(t, { config: { template: tpls }, files: { "test/cart.test.js": "// a test\n", "docs/cart.md": "# Cart\n" } });
  const added = p.run("story", ["add", "Cart é", "--kind", "feature", "--branch", "feature/x"], { env: p.env });
  assert.equal(added.status, 0, say(added));
  merged(p, p.merge());
});

test("5. a branch with a code file still needs its Tests first commit", { timeout: 240000 }, (t) => {
  const p = hosted(t, { config: { template: tpls }, files: { "test/cart.test.js": "// a test\n", "src/cart.js": "module.exports = 1;\n" } });
  const added = p.run("story", ["add", "Cart é", "--kind", "feature", "--branch", "feature/x"], { env: p.env });
  assert.equal(added.status, 0, say(added));
  refused(p, p.merge(), /tests-written|Tests first/);
});

test("6. `merge --auto` merges when the merge's own Version commit moved the head; the head it certified is what merges", { timeout: 240000 }, (t) => {
  const p = train(t, [{}], { dev: true, template: tpls });
  autoOn(p);
  const run = p.run("merge", ["1", "--auto"]);
  assert.equal(run.status, 0, say(run));
  assert.doesNotMatch(say(run), /head moved/);
  assert.equal(p.states()[1], "MERGED");
});

test("6. `merge --auto` refuses a head someone else moved during the wait", { timeout: 240000 }, (t) => {
  const p = hosted(t, { config: { template: tpls }, checks: both("pending"), on: (n, tools) => { if (n === 1) tools.moveHead(); } });
  autoOn(p);
  assert.equal(p.run("story", ["add", "Cart é", "--kind", "chore", "--branch", "feature/x"]).status, 0);
  fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: 1, kind: "approved", by: "reviewer", data: { sha: p.sha } })}\n`);
  fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: 1, kind: "verdict", by: "security-reviewer", data: { role: "security-reviewer", verdict: "APPROVED", sha: p.sha } })}\n`);
  refused(p, p.run("merge", ["1", "--auto"], { env: { ...p.env } }), /PR head moved during the wait; run merge again/);
});

test("7. `next` names a stale verdict: the role, the sha it approved, the head, and re-review", { timeout: 240000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  const head = p.heads[0];
  p.fact(1, "verdict", "security-reviewer", { role: "security-reviewer", verdict: "APPROVED", sha: p.base });
  const run = p.run("next", ["1"]);
  assert.equal(run.status, 0, say(run));
  assert.match(run.stdout, new RegExp(`security(?:-reviewer)? approved at ${p.base.slice(0, 7)}[0-9a-f]*, head ${head.slice(0, 7)}[0-9a-f]*: re-review \\(`), run.stdout);
});

test("7. `next` says nothing of re-review when the verdict is at the head", { timeout: 240000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  p.fact(1, "verdict", "security-reviewer", { role: "security-reviewer", verdict: "APPROVED", sha: p.heads[0] });
  const run = p.run("next", ["1"]);
  assert.equal(run.status, 0, say(run));
  assert.doesNotMatch(run.stdout, /re-review/);
});

// Fix round (security review of #756): a queued merge is judged as the caller that queued it; bring-in never pushes to a branch it must not.
test("3. a queued merge keeps its caller: the queued run is an agent's, never the main conversation's, and the mark is restored", { timeout: 240000 }, async (t) => {
  const p = train(t, [{}], { template: tpls });
  const Queue = require("../../scripts/ship/merge-queue");
  Queue.add(p.main, ["7"], "builder");
  Queue.add(p.main, ["8"]);
  Queue.add(p.main, ["7"], "other"); // a PR already queued is not added twice
  const seen = [];
  const before = process.env.TRICKSTER_AGENT;
  const code = await Queue.around(["1"], p.main, {}, async () => 0, async (args) => { seen.push([args[0], process.env.TRICKSTER_AGENT]); return 0; });
  assert.equal(code, 0);
  assert.deepEqual(seen, [["7", "builder"], ["8", undefined]]);
  assert.equal(process.env.TRICKSTER_AGENT, before);
});

test("3. a queued merge that queues itself again ends the loop and stays queued", { timeout: 240000 }, async (t) => {
  const p = train(t, [{}], { template: tpls });
  const Queue = require("../../scripts/ship/merge-queue");
  Queue.add(p.main, ["5"]);
  let runs = 0;
  await Queue.around(["1"], p.main, {}, async () => 0, async (args) => { runs += 1; Queue.add(p.main, args); return 0; });
  assert.equal(runs, 1);
  assert.deepEqual(Queue.take(p.main).args, ["5"], "it stays queued for the next run");
  assert.equal(Queue.take(p.main), null);
});

test("4. a protected branch of the PR is never pushed to: the old behind-main refusal stands, nothing is pushed", { timeout: 240000 }, (t) => {
  const p = hosted(t, { config: { template: tpls, branches: { base: "main", live: "main", protected: ["feature/x"] } }, base: { "A/shared.txt": lines("line") }, files: { "A/shared.txt": lines("line").replace("line 1\n", "line 1 by the PR\n") } });
  p.onBase("A/shared.txt", lines("line").replace("line 20\n", "line 20 by main\n"));
  refused(p, p.merge(FOLLOW), /behind main: merge it in, CI runs again/);
  assert.equal(remoteOf(p, "rev-parse", "refs/heads/feature/x"), p.sha, "the PR branch is as it was");
});

test("7. plain `next` (no story) names the stale verdict of every story in flight too", { timeout: 240000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  const head = p.heads[0];
  p.fact(1, "verdict", "security-reviewer", { role: "security-reviewer", verdict: "APPROVED", sha: p.base });
  const run = p.run("next", []);
  assert.equal(run.status, 0, say(run));
  assert.match(run.stdout, new RegExp(`security(?:-reviewer)? approved at ${p.base.slice(0, 7)}[0-9a-f]*, head ${head.slice(0, 7)}[0-9a-f]*: re-review \\(`), run.stdout);
});

test("3. adding to the queue leaves no half-written entry: a take sees whole entries only, and no temp file stays", { timeout: 240000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  const Queue = require("../../scripts/ship/merge-queue");
  Queue.add(p.main, ["7", "--auto"], "agent-x");
  const dir = path.join(path.resolve(p.main, gitIn(p.main, "rev-parse", "--git-common-dir").trim()), "trickster", "merge-queue");
  assert.deepEqual(fs.readdirSync(dir).filter((name) => !/^\d+-7\.json$/.test(name)), [], "only the finished entry is in the folder");
  fs.writeFileSync(path.join(dir, "new.1.2.tmp"), "{");
  assert.deepEqual(Queue.take(p.main), { args: ["7", "--auto"], by: "agent-x" });
  assert.equal(Queue.take(p.main), null, "a stray temp file is never taken");
});

// #1256 S3: --auto asks whether it may merge before it brings the branch up to main
test("4. --auto on a PR behind main that waits for the owner is refused with nothing pushed", { timeout: 240000 }, (t) => {
  const p = hosted(t, { config: { template: tpls }, files: { "A/input.txt": "two", ".github/workflows/extra.yml": "on: push\n" } });
  const added = p.run("story", ["add", "Cart", "--kind", "other", "--branch", "feature/x"], { env: p.env });
  assert.equal(added.status, 0, say(added));
  fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: 1, kind: "approved", by: "reviewer", data: { sha: p.sha } })}\n`);
  fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: 1, kind: "verdict", by: "security-reviewer", data: { role: "security-reviewer", verdict: "APPROVED", sha: p.sha } })}\n`);
  p.onBase("B/base.txt", "moved");
  autoOn(p);
  const { logCall, storyText } = require("../../scripts/story/call-log");
  logCall(p.state, { agent: null, cwd: p.main, cmd: storyText("trickster merge 1 --auto") });
  refused(p, p.run("merge", ["1", "--auto"], { env: { ...p.env, ...FOLLOW } }), /never merges a config or workflow change/);
  assert.equal(remoteOf(p, "rev-parse", "refs/heads/feature/x"), p.sha, "nothing was pushed");
});
