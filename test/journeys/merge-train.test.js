// The merge train's journeys (#291, docs/specs/merge-train.md, Test plan 1, 3-8): `trickster merge --train` on a project
// with N open PRs (test/helpers/merge-train.js: fake gh making real merge commits on a bare remote, gate-lane.js lanes;
// PRs change A/ so one gate run is one run of lane A). Effects are checked: PR states, the remote's merge commits, tags,
// facts, gate runs, comments, what is left behind; wording only where the spec fixes it.
// Here: ready, build, green, red. Races: test/merge/merge-train-races.test.js; lock, Away, tag: test/merge/merge-train-lock.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { train, say, baseHas } = require("../helpers/merge-train");

const TIMEOUT = { timeout: 300000 };

test("ready: a PR without its approved fact, Look OK, green local status or tests-written is not picked", TIMEOUT, (t) => {
  const p = train(t, [
    { story: { look: true } },
    { story: { look: true, approved: false } },
    { story: { look: true }, status: false },
    { story: { look: true, kind: "feature" } }, // a feature story with no tests-written fact
    {}, // no Look OK
  ], { ui: { lookStep: true } });
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN", 3: "OPEN", 4: "OPEN", 5: "OPEN" });
  assert.deepEqual(p.merges().map((one) => one.head), [p.heads[0]]);
});

test("ready: with ui.files set, only the PR that touches a screen file waits for a Look OK (#797)", TIMEOUT, (t) => {
  const p = train(t, [{}, { files: { "web/page.css": "a {}\n" } }], { ui: { lookStep: true, files: ["web/**"] } });
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN" });
});

test("build: a PR conflicting with an earlier one leaves with red naming it; the rest merge; no checkout touched", TIMEOUT, (t) => {
  const p = train(t, [{ files: { "A/input.txt": "one from PR 1\n" } }, {}, { files: { "A/input.txt": "one from PR 3\n" } }]);
  const before = { main: p.git("rev-parse", "HEAD"), mainStatus: p.git("status", "--porcelain"), wt: gitIn(p.wt, "rev-parse", "HEAD"), wtStatus: gitIn(p.wt, "status", "--porcelain") };
  const run = p.train();
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED", 3: "OPEN" }, say(run));
  assert.deepEqual(p.merges().map((one) => one.head), [p.heads[0], p.heads[1]]);
  const red = p.facts("red").filter((one) => String(one.story) === "3");
  assert.equal(red.length, 1, JSON.stringify(p.facts("red")));
  assert.equal(red[0].data.pr, 3);
  assert.equal(red[0].data.reason, "conflicts with PR #1");
  const runs = fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").split("\n").filter(Boolean).map(JSON.parse).filter((one) => one.kind === "train");
  assert.deepEqual(runs.map((one) => one.status), ["red"], "a PR left for conflicts makes the run red (#312)");
  assert.equal(p.gates(), 1, "PR 3 left before the gate: one run for 1 and 2");
  assert.deepEqual({ main: p.git("rev-parse", "HEAD"), mainStatus: p.git("status", "--porcelain"), wt: gitIn(p.wt, "rev-parse", "HEAD"), wtStatus: gitIn(p.wt, "status", "--porcelain") }, before, "the tip is built without a checkout");
  assert.deepEqual(p.left().refs, []);
});

test("green: 3 PRs, one gate run, 3 merge commits in order, the Version commit on the last PR only, one tag, 3 merged facts", TIMEOUT, (t) => {
  const p = train(t, [{}, {}, {}], { dev: true });
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.equal(p.gates(), 1, `one gate run for the whole train: ${JSON.stringify(p.ran())}`);
  const merges = p.merges();
  assert.equal(merges.length, 3);
  assert.deepEqual(merges.slice(0, 2).map((one) => one.head), p.heads.slice(0, 2), "PR 1 and 2 merge at their own heads");
  assert.equal(p.remoteGit("log", "-1", "--format=%s", merges[2].head), "Version 0.1.3-dev.1", "the last PR merges with the Version commit");
  assert.equal(p.remoteGit("rev-parse", `${merges[2].head}^`), p.heads[2], "on the last PR's own head");
  assert.equal(p.remoteGit("rev-parse", "refs/heads/feature/pr1"), p.heads[0], "no Version commit on PR 1");
  assert.equal(p.remoteGit("rev-parse", "refs/heads/feature/pr2"), p.heads[1], "no Version commit on PR 2");
  const tags = p.remoteGit("for-each-ref", "--format=%(refname)", "refs/tags").split("\n").filter(Boolean);
  assert.deepEqual(tags.sort(), ["refs/tags/v0.1.2", "refs/tags/v0.1.2-dev.1", "refs/tags/v0.1.3-dev.1"], "one tag for the group");
  assert.equal(p.remoteGit("rev-parse", "refs/tags/v0.1.3-dev.1^{commit}"), merges[2].sha, "the tag on the last merge");
  const merged = p.facts("merged");
  assert.deepEqual(merged.map((one) => [String(one.story), one.data.pr, one.data.train]).sort(), [["1", 1, 3], ["2", 2, 3], ["3", 3, 3]]);
  assert.match(run.stdout, /Train: PR #1, #2, #3: green, merged as v0\.1\.3-dev\.1/);
  // #342 (docs/specs/board-redesign.md, In flight band): the train's record carries its steps for the band's graph
  const records = fs.readdirSync(path.join(p.state, "checks")).filter((name) => name.includes("-train-")).map((name) => JSON.parse(fs.readFileSync(path.join(p.state, "checks", name), "utf8")));
  assert.deepEqual(records.map((one) => (one.steps || []).map((step) => [step.name, step.status])),
    [[["sync", "green"], ["merge gate", "green"], ["merge", "green"], ["tag", "green"]]], "sync, merge gate, merge, tag, each done");
  assert.deepEqual(records.map((one) => one.prs), [[1, 2, 3]], "the record names the PRs it holds (the board drops them from needs you, #363)");
  assert.deepEqual(p.left(), { worktrees: [], refs: [] }, "refs and worktrees gone after green");
});

test("red: PR 2 of 4 breaks a lane: halves rebuilt, 1, 3 and 4 merge, PR 2 gets red, a needs-you line and a comment", TIMEOUT, (t) => {
  const p = train(t, [{}, { files: { "A/pr2.txt": "BROKEN\n" } }, {}, {}]);
  const run = p.train();
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN", 3: "MERGED", 4: "MERGED" }, say(run));
  assert.deepEqual(p.merges().map((one) => one.head), [p.heads[0], p.heads[2], p.heads[3]], "in order, each on the base after the half before");
  assert.ok(!baseHas(p, "A/pr2.txt"), "the red PR's change never reaches the base");
  const red = p.facts("red").filter((one) => String(one.story) === "2");
  assert.equal(red.length, 1, JSON.stringify(p.facts("red")));
  assert.equal(red[0].data.pr, 2);
  assert.equal(red[0].data.lane, "A");
  assert.ok("tests" in red[0].data, "the failing tests are recorded");
  assert.ok(p.facts("red").every((one) => String(one.story) === "2"), "no other PR is red");
  const comments = p.comments();
  assert.equal(comments.length, 1, JSON.stringify(comments));
  assert.equal(comments[0].pr, 2);
  assert.match(comments[0].body, /\bA\b/, "the comment names the lane");
  assert.ok(say(run).split(/\r?\n/).some((line) => /needs you/i.test(line) && /#2\b/.test(line)), `a needs-you line for PR #2:\n${say(run)}`);
  assert.ok(p.gates() <= 5, `gate runs ${p.gates()} (at most 5)`);
  assert.deepEqual(p.left(), { worktrees: [], refs: [] }, "refs and worktrees gone after red");
});

// #671 (docs/specs/merge-base-holes.md): the train's base comes from origin's config, never the checkout it runs in
test("base: a train run from a checkout naming another base merges the configured base's PR and leaves the other", TIMEOUT, (t) => {
  const p = train(t, [{}, {}]);
  const forged = (dir) => {
    const file = path.join(dir, "trickster.config.json");
    const config = JSON.parse(fs.readFileSync(file, "utf8"));
    fs.writeFileSync(file, JSON.stringify({ ...config, branches: { base: "other", live: "other" } }));
  };
  p.git("switch", "-q", "-c", "other"); forged(p.main); p.git("commit", "-qam", "other's own config"); p.git("push", "-q", "origin", "other"); p.git("switch", "-q", "main");
  const prs = JSON.parse(fs.readFileSync(p.file, "utf8"));
  prs[1].baseRefName = "other";
  fs.writeFileSync(p.file, JSON.stringify(prs));
  const other = p.remoteGit("rev-parse", "refs/heads/other");
  forged(p.wt);
  const run = p.train();
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN" }, say(run));
  assert.equal(p.remoteGit("rev-parse", "refs/heads/other"), other, "the other branch did not move");
});
