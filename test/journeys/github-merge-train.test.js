// The merge train on the GitHub CI route, Part 1, the run (story #702, docs/specs/github-merge-train.md; rows 1-9 of
// github-merge-train-tests.md). Fake gh (test/helpers/fake-gh-train.js hooks), a bare remote, `prGate.ci: "github"`
// (test/helpers/github-train.js). Effects are checked: refs on the remote, PR states, facts, tags, gh calls, exit codes.
// Rows 10-18 (tip diff, races, the open window): github-merge-train-refusals.test.js; 19-26: github-merge-train-frame.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { gtrain, T, NAMES, say, needs } = require("../helpers/github-train");
const { minimalConfig } = require("../helpers/project");

const merged = (p) => p.facts("merged").map((one) => one.data.pr).sort();
// a branch that holds a member's own head is the member's (a PR from a trickster-train/* head): the train never deletes it
const gone = (p) => { assert.deepEqual(p.trainRefs().filter((ref) => !p.heads.includes(p.remoteGit("rev-parse", ref))), [], "no train branch of ours left"); assert.ok(!fs.existsSync(p.stateFile), "the state file is gone"); };
const trainNumber = (members) => String(members + 1);

test("1. three ready PRs, green: one draft train PR made ready, merged once at the tip; 3 facts; no member branch and not the base pushed", T, (t) => {
  const p = gtrain(t, [{}, {}, {}]);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.equal(p.created().length, 1, "one train PR, one CI wait");
  assert.equal(p.merges().length, 1, "one merge commit on the base");
  const [merge] = p.merges(), number = trainNumber(3);
  const calls = p.calls().map((args) => args.join(" "));
  const readyAt = calls.findIndex((line) => line.startsWith(`pr ready ${number}`)), mergeAt = calls.findIndex((line) => line.startsWith(`pr merge ${number}`));
  assert.ok(readyAt >= 0 && readyAt < mergeAt, `made ready, then merged:\n${calls.join("\n")}`);
  assert.equal(p.mergeCalls().length, 1);
  const call = p.mergeCalls()[0];
  assert.equal(call[call.indexOf("--match-head-commit") + 1], merge.head, "pinned to the tip");
  assert.deepEqual(p.facts("merged").map((one) => [one.data.pr, one.data.train, one.data.via, one.data.sha, one.data.base]).sort(),
    [1, 2, 3].map((pr) => [pr, 3, "github-train", merge.sha, "main"]));
  assert.ok(p.pushes().length >= 1 && p.pushes().every((one) => one.ref.startsWith("refs/heads/trickster-train/")), `only the train branch was pushed: ${JSON.stringify(p.pushes())}`);
  assert.equal(p.trainPrs()[0].state, "MERGED");
  gone(p);
});

test("2. dev channel: one Version commit on the tip touching exactly the two version files; one tag on the train PR's merge commit; none on a member branch", T, (t) => {
  const p = gtrain(t, [{}, {}, {}], { dev: true });
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  const [merge] = p.merges();
  assert.equal(p.remoteGit("log", "-1", "--format=%s", merge.head), "Version 0.1.3-dev.1");
  assert.deepEqual(p.remoteGit("diff-tree", "--no-commit-id", "--name-only", "-r", merge.head).split("\n").sort(), [".claude-plugin/plugin.json", "package.json"]);
  assert.deepEqual(p.tags().sort(), ["v0.1.2", "v0.1.3-dev.1"], "one tag");
  assert.equal(p.remoteGit("rev-parse", "refs/tags/v0.1.3-dev.1^{commit}"), merge.sha);
  p.heads.forEach((head, at) => assert.equal(p.remoteGit("rev-parse", `refs/heads/feature/pr${at + 1}`), head, `no Version commit on PR ${at + 1}`));
  assert.match(run.stdout, /Train: PR #1, #2, #3: green, merged as v0\.1\.3-dev\.1 \([0-9a-f]{7}\)/);
});

test("3. no ready PR: `Train: no PR is ready`, exit 0, nothing pushed", T, (t) => {
  const p = gtrain(t, [{ story: { approved: false } }]);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.match(run.stdout, /Train: no PR is ready/);
  assert.deepEqual(p.pushes(), []);
  assert.equal(p.created().length, 0);
});

test("3. --max 2 takes 2 of 3; a left-out draft takes no --max slot (4 PRs, one a draft, --max 2: 2 merge)", T, async (t) => {
  await t.test("2 of 3", T, (t) => {
    const p = gtrain(t, [{}, {}, {}]);
    const run = p.train(["--max", "2"]);
    assert.equal(run.status, 0, say(run));
    assert.deepEqual(merged(p), [1, 2]);
    assert.equal(p.states()[3], "OPEN");
  });
  await t.test("a draft takes no slot", T, (t) => {
    const p = gtrain(t, [{}, {}, {}, {}]);
    p.edit(1, { isDraft: true });
    const run = p.train(["--max", "2"]);
    assert.equal(run.status, 0, say(run));
    assert.deepEqual(merged(p), [2, 3], say(run));
    assert.equal(p.states()[4], "OPEN");
  });
});

test("4. left out, each its own case: one line `PR #2 left the train: <why>`, no fact for it, the others merge", T, async (t) => {
  const A = "a".repeat(40);
  const cases = {
    ".github/**": { prs: [{}, { files: { ".github/note.md": "x\n" } }, {}] },
    "trickster.config.json": { prs: [{}, { files: { "trickster.config.json": `${minimalConfig()}\n` } }, {}] },
    "a fork": { prs: [{}, {}, {}], after: (p) => p.edit(2, { isCrossRepository: true, fork: true }) },
    "a protected head": { prs: [{}, {}, {}], opts: { branches: { base: "main", protected: ["feature/pr2"] } } },
    "a draft": { prs: [{}, {}, {}], after: (p) => p.edit(2, { isDraft: true }) },
    "no approved fact": { prs: [{}, { story: { approved: false } }, {}] },
    "approved at another head": { prs: [{}, { story: { approved: false } }, {}], after: (p) => p.fact(2, "approved", "reviewer", { sha: A }) },
    "a head trickster-train/x": { prs: [{}, {}, {}], after: (p) => rename(p, "trickster-train/x") },
    "a head Trickster-Train/x": { prs: [{}, {}, {}], after: (p) => rename(p, "Trickster-Train/x") },
    "CONFLICTING on GitHub": { prs: [{}, {}, {}], env: { FAKE_GH_MERGE_REFUSE: "2" } },
    "head moved": { prs: [{}, {}, {}], after: (p) => p.edit(2, { headRefOid: "b".repeat(40), stale: true }) },
  };
  const rename = (p, name) => { p.remoteGit("update-ref", `refs/heads/${name}`, p.heads[1]); p.remoteGit("update-ref", "-d", "refs/heads/feature/pr2"); p.edit(2, { headRefName: name }); };
  for (const [name, { prs, opts, after, env }] of Object.entries(cases)) await t.test(name, T, (t) => {
    const p = gtrain(t, prs, opts);
    if (after) after(p);
    const run = p.train([], env);
    assert.equal(run.status, 0, say(run));
    assert.equal(say(run).split(/\r?\n/).filter((line) => /PR #2 left the train: \S/.test(line)).length, 1, say(run));
    assert.deepEqual(p.facts().filter((one) => String(one.story) === "2" && ["merged", "red"].includes(one.kind)), [], "no fact for the PR left out");
    assert.deepEqual(merged(p), [1, 3], say(run));
    assert.ok(p.facts("merged").every((one) => one.data.train === 2));
    gone(p);
  });
});

test("5. build finds a PR conflicting with an earlier member, or one that changes nothing: redPr (red fact, needs-you line), each takes a --max slot; the rest merge", T, async (t) => {
  await t.test("a conflict", T, (t) => {
    const p = gtrain(t, [{ files: { "A/same.txt": "one\n" } }, { files: { "A/same.txt": "two\n" } }, {}, {}]);
    const run = p.train(["--max", "3"]);
    assert.equal(run.status, 0, say(run));
    assert.deepEqual(merged(p), [1, 3]);
    assert.deepEqual(p.facts("red").map((one) => [String(one.story), one.data.pr]), [["2", 2]]);
    assert.ok(needs(run).some((line) => /#2\b/.test(line)), say(run));
    assert.equal(p.states()[4], "OPEN", "PR 4 had no slot");
  });
  await t.test("no change", T, (t) => {
    const p = gtrain(t, [{}, {}, {}, {}]);
    p.remoteGit("update-ref", "refs/heads/main", p.heads[0]); // PR 1 already is the base
    const run = p.train(["--max", "2"]);
    assert.equal(run.status, 0, say(run));
    assert.deepEqual(p.facts("red").map((one) => [String(one.story), /changes no file/.test(one.data.reason)]), [["1", true]]);
    assert.deepEqual(merged(p), [2]);
    assert.equal(p.states()[3], "OPEN", "PR 1 took a slot");
  });
});

test("6. a red check on the train PR: halves each their own branch and PR; the red PR gets the red fact, a needs-you line and a comment naming the check; the green halves merge", T, async (t) => {
  for (const marker of ["red", "cancel"]) await t.test(marker, T, (t) => {
    const p = gtrain(t, [{}, { files: { [`A/ci-${marker}`]: "x\n" } }, {}, {}], { dev: true });
    const run = p.train();
    assert.equal(run.status, 0, say(run));
    assert.deepEqual(merged(p), [1, 3, 4]);
    assert.deepEqual(p.facts("merged").map((one) => one.data.train).sort(), [1, 2, 2]);
    assert.equal(p.states()[2], "OPEN");
    const red = p.facts("red");
    assert.deepEqual(red.map((one) => String(one.story)), ["2"]);
    assert.ok(NAMES.includes(red[0].data.lane), `lane is a check name: ${red[0].data.lane}`);
    assert.ok(p.comments().some((one) => one.pr === 2 && NAMES.some((name) => one.body.includes(name))), JSON.stringify(p.comments()));
    assert.ok(needs(run).some((line) => /#2\b/.test(line)), say(run));
    assert.match(say(run), /red: split #1, #2 \| #3, #4/);
    assert.ok(p.created().length >= 3 && p.created().length <= 7, `train PRs ${p.created().length} (at most 2N-1)`);
    assert.ok(p.trainPrs().every((one) => ["MERGED", "CLOSED"].includes(one.state)), "no train PR left open");
    assert.equal(p.merges().length, 2, "one merge per green half");
    assert.deepEqual(p.tags().sort(), ["v0.1.2", "v0.1.3-dev.1", "v0.1.3-dev.2"], "one Version commit and tag per merged half");
    gone(p);
  });
});

test("7. the tip audit red: split before any push, the red tip never reaches the remote", T, (t) => {
  const p = gtrain(t, [{}, { files: { "test/slow.test.js": "setTimeout(() => {}, 500);\n" } }]);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.equal(p.created().length, 1, "only the half without PR 2 is ever pushed");
  assert.match(p.created()[0].join(" "), /#1\b/);
  assert.doesNotMatch(p.created()[0].join(" "), /#2\b/);
  assert.deepEqual(merged(p), [1]);
  assert.deepEqual(p.facts("red").map((one) => String(one.story)), ["2"]);
});

test("8. every other waitChecks throw: no split, no pr merge, the train PR closed, branch deleted, file removed, exit 1, none reported red", T, async (t) => {
  const moveHead = (n, tools) => { // runs in the CLI process (test/helpers/ci-clock.js): the train PR's head moves while CI waits
    const prs = JSON.parse(fs.readFileSync(file, "utf8")), pr = prs.filter((one) => one.headRefName.startsWith("trickster-train/")).at(-1);
    pr.headRefOid = "b".repeat(40); pr.stale = true; fs.writeFileSync(file, JSON.stringify(prs));
  };
  const cases = {
    "pending until the timeout": [{ files: { "A/ci-pending": "x\n" } }, {}, /CI still running after 3 min/],
    "no run": [{ files: { "A/ci-none": "x\n" } }, {}, /no CI run started/],
    "a run of another workflow": [{ files: { "A/ci-otherflow": "x\n" } }, {}],
    "a run of another repository": [{ files: { "A/ci-otherrepo": "x\n" } }, {}],
    "the head moved after the check": [{ files: { "A/ci-pending": "x\n" } }, { on: moveHead }, /head moved/i],
    "CONFLICTING": [{}, { env: { FAKE_GH_MERGE_REFUSE: "3" } }, /conflict/i],
  };
  for (const [name, [member, { on, env }, line]] of Object.entries(cases)) await t.test(name, T, (t) => {
    const p = gtrain(t, [{}, member], { on });
    const run = p.train([], env);
    assert.equal(run.status, 1, say(run));
    if (line) assert.match(say(run), line);
    assert.equal(p.created().length, 1, "no split: one train PR");
    assert.equal(p.mergeCalls().length, 0);
    assert.equal(p.trainPrs()[0].state, "CLOSED");
    assert.deepEqual(p.facts().filter((one) => ["red", "merged"].includes(one.kind)), []);
    assert.doesNotMatch(say(run), /split/);
    gone(p);
  });
});

test("9. the run's headSha is not the tip (gh run view): refused as in 8", T, (t) => {
  const p = gtrain(t, [{}, { files: { "A/ci-badsha": "x\n" } }]);
  const run = p.train();
  assert.equal(run.status, 1, say(run));
  assert.ok(p.calledGh("run", "view").length >= 1, "the run was asked for its head sha");
  assert.equal(p.created().length, 1);
  assert.equal(p.mergeCalls().length, 0);
  assert.equal(p.trainPrs()[0].state, "CLOSED");
  gone(p);
});
