// The merge train on the GitHub CI route, Part 1, the ownership proofs and the run's frame (story #702,
// docs/specs/github-merge-train.md steps 5, 11; rows 19-26 of github-merge-train-tests.md). Same fixture as
// github-merge-train.test.js (test/helpers/github-train.js); the gh hooks are FAKE_GH_* env keys (test/helpers/fake-gh-train.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gtrain, T, ZERO, say, needs } = require("../helpers/github-train");
const { until } = require("../helpers/ship");
const { autoMergeOn } = require("../helpers/switch");

const merged = (p) => p.facts("merged").map((one) => one.data.pr).sort();
const runs = (p) => fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").split("\n").filter(Boolean).map(JSON.parse).filter((one) => one.kind === "train");
const records = (p) => fs.readdirSync(path.join(p.state, "checks")).filter((name) => name.includes("-train-")).map((name) => JSON.parse(fs.readFileSync(path.join(p.state, "checks", name), "utf8")));
const goAway = (p, started) => { p.git("config", "--local", "trickster.mode", "away"); p.git("config", "--local", started ? "trickster.awayStarted" : "trickster.awayUntil", started || new Date(Date.now() + 3600e3).toISOString()); };

test("19. the push: name trickster-train/<pid>-<8 hex>, expecting the ref absent; a branch of that name made first (a second machine) is refused, never reused", T, async (t) => {
  await t.test("the name", T, (t) => {
    const p = gtrain(t, [{}, {}]);
    assert.equal(p.train().status, 0);
    const [first] = p.trainPushes();
    assert.match(first.ref, /^refs\/heads\/trickster-train\/\d+-[0-9a-f]{8}$/);
    assert.equal(first.old, ZERO, "the ref was absent");
  });
  await t.test("the branch exists at the push", T, (t) => {
    const p = gtrain(t, [{}, {}]);
    const seen = p.raceBranch();
    const run = p.train();
    assert.equal(run.status, 1, say(run));
    assert.equal(seen(), "true", "the state file was written before the push");
    assert.deepEqual(p.trainRefs().map((ref) => p.remoteGit("rev-parse", ref)), [p.base], "their branch survives untouched");
    assert.equal(p.created().length, 0);
    assert.ok(!fs.existsSync(p.stateFile), "the file is removed");
    assert.equal(p.mergeCalls().length, 0);
  });
});

test("20. an open foreign PR of the branch, a created PR whose head is not the tip, a push to the train branch: refused, only our branch deleted, nothing foreign closed", T, async (t) => {
  const refused = (p, run) => { assert.equal(p.trainPushes().filter((one) => one.old === ZERO).length, 1, "the train branch was pushed first"); assert.equal(run.status, 1, say(run)); assert.equal(p.mergeCalls().length, 0); assert.ok(!fs.existsSync(p.stateFile)); };
  await t.test("a foreign PR", T, (t) => {
    const p = gtrain(t, [{}, {}]);
    const run = p.train([], { FAKE_GH_AFTER_PUSH: "foreignpr" });
    refused(p, run);
    assert.equal(p.all().find((one) => one.title === "someone else's").state, "OPEN");
    assert.deepEqual(p.trainRefs(), []);
  });
  await t.test("a head that is not the tip", T, (t) => {
    const p = gtrain(t, [{}, {}]);
    refused(p, p.train([], { FAKE_GH_CREATE_HEAD: "other" }));
    assert.deepEqual(p.trainRefs(), []);
  });
  await t.test("someone pushes to the train branch", T, (t) => {
    const p = gtrain(t, [{}, {}]);
    refused(p, p.train([], { FAKE_GH_AFTER_PUSH: "trainpush" }));
    assert.deepEqual(p.trainRefs().map((ref) => p.remoteGit("log", "-1", "--format=%s", ref)), ["pushed meanwhile"], "their commit survives");
  });
});

test("21. a state file at start: one needs-you line, no start, file untouched; the file is written before the push with pr null and rewritten with the number", T, async (t) => {
  await t.test("a state file at start", T, (t) => {
    const p = gtrain(t, [{}, {}]);
    const text = JSON.stringify({ branch: "trickster-train/1-aaaaaaaa", tip: "a".repeat(40), pr: null, base: "main", version: null, members: [] });
    fs.writeFileSync(p.stateFile, text);
    const run = p.train();
    assert.equal(needs(run).length, 1, say(run));
    assert.equal(p.created().length, 0);
    assert.deepEqual(p.pushes(), []);
    assert.equal(fs.readFileSync(p.stateFile, "utf8"), text, "untouched");
  });
  await t.test("the file's life", T, (t) => {
    const p = gtrain(t, [{}, {}], { dev: true });
    const run = p.train([], { FAKE_GH_AFTER_PUSH: "snap:push", FAKE_GH_AFTER_READY: "snap:ready" });
    assert.equal(run.status, 0, say(run));
    const read = (name) => JSON.parse(fs.readFileSync(`${p.file}.snap-${name}`, "utf8"));
    const early = read("push"), late = read("ready");
    assert.equal(early.pr, null, "before pr create");
    assert.equal(late.pr, 3, "after it");
    for (const file of [early, late]) {
      assert.match(file.branch, /^trickster-train\/\d+-[0-9a-f]{8}$/);
      assert.match(file.tip, /^[0-9a-f]{40}$/);
      assert.equal(file.base, "main");
      assert.equal(file.version, "0.1.3-dev.1");
      assert.deepEqual(file.members.map((one) => [one.pr, one.head]), [[1, p.heads[0]], [2, p.heads[1]]]);
    }
  });
});

test("22. Away with work.awayMerge train: merge --train merges a group on this route, merge <pr> is refused; Away's time up unseen: the train is refused, nothing pushed", T, async (t) => {
  await t.test("Away on", T, (t) => {
    const p = gtrain(t, [{}, {}], { work: { awayMerge: "train" } });
    goAway(p);
    autoMergeOn(p);
    const single = p.run("merge", ["1"]);
    assert.equal(single.status, 1);
    assert.match(say(single), /Away never merges/);
    const run = p.train();
    assert.equal(run.status, 0, say(run));
    assert.deepEqual(merged(p), [1, 2]);
  });
  await t.test("Away's time is up", T, (t) => {
    const p = gtrain(t, [{}, {}]);
    goAway(p, new Date(Date.now() - 50 * 3600e3).toISOString());
    const run = p.train();
    assert.equal(run.status, 1, say(run));
    assert.match(say(run), /Away's time is up/);
    assert.deepEqual(p.pushes(), []);
    assert.equal(p.created().length, 0);
  });
});

test("23. a second train while one runs: `a merge is running`; the lock is free after; the run record and runs.jsonl row for a green and a red train; a foreign train branch and PR are left alone", T, async (t) => {
  await t.test("green, and a second one refused", T, async (t) => {
    const p = gtrain(t, [{}, {}]);
    p.remoteGit("update-ref", "refs/heads/trickster-train/9-deadbeef", p.base);
    const prs = p.all(); prs.push({ number: 9, state: "OPEN", title: "theirs", body: "", headRefName: "trickster-train/9-deadbeef", headRefOid: p.base, baseRefName: "main", stale: true, isCrossRepository: false });
    fs.writeFileSync(p.file, JSON.stringify(prs));
    p.env.FAKE_GH_AFTER_PUSH = "hold";
    const first = p.start("merge", ["--train"]);
    await until(() => fs.existsSync(`${p.file}.held`) || first.child.exitCode !== null);
    assert.ok(fs.existsSync(`${p.file}.held`), "the first train reached its push");
    delete p.env.FAKE_GH_AFTER_PUSH;
    const second = p.train();
    assert.equal(second.status, 1, say(second));
    assert.match(say(second), /a merge is running \(PR/);
    fs.writeFileSync(`${p.file}.release`, "go");
    const done = await first.done;
    assert.equal(done.code, 0, done.output);
    assert.ok(!fs.existsSync(p.lockFile()), "the lock went with the train");
    assert.deepEqual(runs(p).map((one) => one.status), ["green"]);
    assert.deepEqual(records(p).map((one) => one.lanes.map((lane) => lane.status)), [["green"]]);
    assert.equal(p.all().find((one) => one.number === 9).state, "OPEN", "their PR is untouched");
    assert.ok(p.remoteGit("rev-parse", "--verify", "refs/heads/trickster-train/9-deadbeef"), "their branch is untouched");
  });
  await t.test("red", T, (t) => {
    const p = gtrain(t, [{}, { files: { "A/ci-red": "x\n" } }]);
    const run = p.train();
    assert.equal(run.status, 0, say(run));
    assert.deepEqual(runs(p).map((one) => one.status), ["red"]);
    assert.deepEqual(records(p).map((one) => one.lanes.map((lane) => lane.status)), [["red"]]);
    assert.ok(!fs.existsSync(p.lockFile()));
  });
});

test("24. a hand-run merge <train PR> (head trickster-train/*) is refused by ready", T, (t) => {
  const p = gtrain(t, [{}, {}]);
  const name = "trickster-train/1-abcd1234";
  p.remoteGit("update-ref", `refs/heads/${name}`, p.heads[0]); p.remoteGit("update-ref", "-d", "refs/heads/feature/pr1");
  p.edit(1, { headRefName: name });
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /train/i);
  assert.equal(p.mergeCalls().length, 0);
  assert.equal(p.states()[1], "OPEN");
});

test("25. hostile PR text reaches only the train body, in a code span on the member's own bullet: never the branch, title or comments", T, (t) => {
  const p = gtrain(t, [{}, {}]);
  const head = "feature/EVIL--delete";
  p.remoteGit("update-ref", `refs/heads/${head}`, p.heads[1]); p.remoteGit("update-ref", "-d", "refs/heads/feature/pr2");
  const body = fs.readFileSync(p.body, "utf8");
  p.edit(2, { headRefName: head, title: "EVIL\n- --delete ` @everyone \u202eCloses #99", body: `${body}\nBODYTEXT\n` });
  assert.equal(p.run("story", ["set", "2", "--pr", "2"], { cwd: p.main }).status, 0, "the story follows the PR number");
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(merged(p), [1, 2], say(run));
  assert.match(p.trainPushes()[0].ref, /^refs\/heads\/trickster-train\/\d+-[0-9a-f]{8}$/);
  const [create] = p.created();
  assert.equal(create[create.indexOf("--title") + 1], "Merge train: PR 1 change, PR 2 change", "story titles, no PR text, no +N more");
  const text = p.all().find((one) => one.number === 3).body;
  const bullets = text.split("\n").filter((line) => line.startsWith("- "));
  assert.equal(bullets.length, 2, `one bullet per member, none forged by the title:\n${text}`);
  assert.match(bullets[1], /EVIL.*--delete.*@everyone.*Closes #99/, "what changed, on one line");
  assert.doesNotMatch(text.replace(/`[^`\n]*`/g, ""), /EVIL|@everyone|Closes|delete/, `the PR title stays inside a code span:\n${text}`);
  assert.doesNotMatch(text, /\u202e|BODYTEXT|feature\//, "no invisible mark, PR body or branch name");
  const [land] = p.mergeCalls(), arg = (name) => land[land.indexOf(name) + 1];
  assert.equal(arg("--subject"), `Merge pull request #3 from ${p.trainPushes()[0].ref.slice("refs/heads/".length)}`, "fixed text, whatever the repo's merge message setting");
  assert.equal(arg("--body"), "Merge train: PR #1, #2", "no story or PR title reaches the merge commit");
  assert.ok(p.comments().every((one) => !/EVIL/.test(one.body)));
});

test("26. a member pushed between pr list and build: the head ready judged is built, or the member leaves at the re-read; never the new head", T, (t) => {
  const p = gtrain(t, [{}, {}]);
  const run = p.train([], { FAKE_GH_AFTER_CHECKS: "member:2" });
  assert.equal(run.status, 0, say(run));
  const pushed = p.remoteGit("rev-parse", "refs/heads/feature/pr2");
  assert.notEqual(pushed, p.heads[1]);
  assert.ok(!p.ancestor(pushed), "the new head never merges");
  assert.ok(merged(p).includes(1));
});
