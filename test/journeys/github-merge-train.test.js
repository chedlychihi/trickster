// The merge train on the GitHub CI route, Part 1, the run (story #702, docs/specs/github-merge-train.md; rows 1-9 of
// github-merge-train-tests.md). Fake gh (test/helpers/fake-gh-train.js hooks), a bare remote, `prGate.ci: "github"`
// (test/helpers/github-train.js). Effects are checked: refs on the remote, PR states, facts, tags, gh calls, exit codes.
// Here: rows 1-3 and 5. Row 4: test/merge/github-merge-train-left-out.test.js; 6-9: test/merge/github-merge-train-red.test.js.
// Rows 10-18 (tip diff, races, the open window): github-merge-train-refusals.test.js; 19-26: github-merge-train-frame.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gtrain, T, say, needs, merged, gone } = require("../helpers/github-train");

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
  assert.deepEqual(p.tags().sort(), ["v0.1.2", "v0.1.2-dev.1", "v0.1.3-dev.1"], "one tag");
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

/** members whose story title and PR title differ → { run, title, body } of the one train PR */
function titled(t, stories, changes) {
  const p = gtrain(t, stories.map(() => ({})));
  stories.forEach((title, at) => {
    assert.equal(p.run("story", ["set", String(at + 1), "--title", title], { cwd: p.main }).status, 0);
    p.edit(at + 1, { title: changes[at] });
  });
  const run = p.train(["--max", String(stories.length)]);
  assert.equal(run.status, 0, say(run));
  assert.equal(p.created().length, 1, say(run));
  const [create] = p.created();
  return { run, title: create[create.indexOf("--title") + 1], body: p.all().find((one) => one.number === stories.length + 1).body };
}

test("25a. the train PR is named after its first 2 members plus `+N more`, with one bullet per member: story, title, what changed, PR", T, (t) => {
  const stories = ["Alpha login", "Beta export", "Gamma search", "Delta theme"];
  const changes = ["Add the sign-in form", "Write the CSV file", "Index the notes", "Add dark colours"];
  const { title, body } = titled(t, stories, changes);
  assert.equal(title, "Merge train: Alpha login, Beta export +2 more");
  const bullets = body.split("\n").filter((line) => line.startsWith("- "));
  assert.equal(bullets.length, 4, body);
  bullets.forEach((line, at) => {
    assert.ok(line.startsWith(`- story ${at + 1} `), `bullet ${at + 1} starts with its story: ${line}`);
    for (const part of [stories[at], changes[at], `PR #${at + 1}`])assert.ok(line.includes(part), `bullet ${at + 1} names ${part}: ${line}`);
  });
});

test("25b. story titles of 120 characters (the longest allowed) are cut: the train PR's title stays within GitHub's 256", T, (t) => {
  const stories = ["Alpha", "Beta", "Gamma"].map((word) => `${word} ${"long ".repeat(30)}`.slice(0, 119).padEnd(120, "x"));
  const { title } = titled(t, stories, ["one", "two", "three"]);
  assert.ok(title.length <= 256, `${title.length}: ${title}`);
  assert.match(title, /^Merge train: Alpha .*Beta .*\+1 more$/);
});
