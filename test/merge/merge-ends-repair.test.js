// docs/specs/plan-upkeep.md part C (#1007, parent #1005), Behaviour 4 and Spec value 7: `trickster merge <pr>` ends with `story watch --once`
// for its PR, so the story is done in the same call, and a merge made on GitHub is repaired by the watcher as today.
// Fixture: test/helpers/merge-train.js (fake gh, bare remote, story #n per PR); the story is read from the store after the merge.
const test = require("node:test");
const assert = require("node:assert/strict");
const { train, say } = require("../helpers/merge-train");
const { templateSet } = require("../helpers/project");
const { openStore } = require("../../scripts/story/store");

const tpls = templateSet(); // the git fixture built once per file
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const stageOf = (p, id) => openStore(p.main).read().items.find((item) => item.id === id).stage;

test("merge: the story is Done when the merge call returns, with no `story watch --once` run by hand", { timeout: 300000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  const merged = p.run("merge", ["1"]);
  assert.equal(merged.status, 0, say(merged));
  assert.equal(p.states()[1], "MERGED", "the PR is merged");
  assert.equal(stageOf(p, 1), "done", "the merge's last step repaired the story");
  assert.ok(p.facts("merged").some((fact) => String(fact.story).replace(/^[a-z]-/, "") === "1"), "the repair recorded the merged fact");
});

test("merge: only the merged PR's story is repaired; the story of a PR still open stays as it was", { timeout: 300000 }, (t) => {
  const p = train(t, [{}, {}], { template: tpls });
  const before = stageOf(p, 2);
  const merged = p.run("merge", ["1"]);
  assert.equal(merged.status, 0, say(merged));
  assert.equal(stageOf(p, 1), "done");
  assert.equal(stageOf(p, 2), before, "PR 2 is open: its story is not moved");
});

// Decisions of 17-12 (the spec pass): the repair is scoped to the merged PR; a failed repair never fails the merge.
const { read, put } = require("../helpers/ship");
const { spawnSync } = require("node:child_process");
const { CLI } = require("../helpers/story-mgmt");
const mergedFacts = (p, id) => p.facts("merged").filter((fact) => String(fact.story).replace(/^[a-z]-/, "") === String(id));

test("merge: a story whose different PR was merged by hand is left alone by the merge of PR 1 (the drift line names it)", { timeout: 180000 }, (t) => {
  const p = train(t, [{}, {}], { template: tpls });
  const prs = read(p.file);
  prs.find((pr) => pr.number === 2).state = "MERGED";
  put(p.dir, "github.json", JSON.stringify(prs));
  const before = stageOf(p, 2);
  const merged = p.run("merge", ["1"]);
  assert.equal(merged.status, 0, say(merged));
  assert.equal(stageOf(p, 1), "done");
  assert.equal(stageOf(p, 2), before, "the repair reconciles only the merged PR's story");
  assert.equal(mergedFacts(p, 2).length, 0, "no merged fact for PR 2");
});

test("merge: a repair that fails leaves the merge at exit 0 with the PR merged, and names the watcher command", { timeout: 180000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  const merged = p.run("merge", ["1"], { env: { ...p.env, FAKE_GH_AFTER_MERGE: "listdown" } });
  assert.equal(merged.status, 0, say(merged));
  assert.equal(p.states()[1], "MERGED");
  assert.match(say(merged), /trickster story watch --once/, "the fix command is printed");
});

test("merge: a failed repair keeps the dev channel's steps after it (the tag is made)", { timeout: 240000 }, (t) => {
  const p = train(t, [{}], { dev: true, template: tpls });
  const merged = p.run("merge", ["1"], { env: { ...p.env, FAKE_GH_AFTER_MERGE: "listdown" } });
  assert.equal(merged.status, 0, say(merged));
  assert.match(say(merged), /Tagged v/, "the tag step ran after the failed repair");
  assert.match(say(merged), /trickster story watch --once/);
});

test("merge: a refused merge keeps its exit code and refusal and prints no repair line", { timeout: 180000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  const refused = p.run("merge", ["1"], { env: { ...p.env, FAKE_GH_MERGE_REFUSE: "1" } }); // GitHub says CONFLICTING
  assert.equal(refused.status, 1, say(refused));
  assert.equal(p.states()[1], "OPEN");
  assert.doesNotMatch(say(refused), /story watch --once/, "the repair runs only after the PR merged");
});

test("merge: a second repair of the same PR records no second merged fact", { timeout: 180000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  assert.equal(p.run("merge", ["1"]).status, 0);
  assert.equal(mergedFacts(p, 1).length, 1, "one fact from the merge's own repair");
  const again = spawnSync(process.execPath, [CLI, "story", "watch", "--once"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: p.env });
  assert.equal(again.status, 0, say(again));
  assert.equal(mergedFacts(p, 1).length, 1, "the watcher adds none");
});

test("merge: the part row moves and its builder slot is free in the same call", { timeout: 180000 }, (t) => {
  const p = train(t, [{}, {}], { template: tpls });
  const store = openStore(p.main);
  const changed = store.change((list) => ({ status: 200, list: { ...list, next: 4, items: [
    ...list.items.map((item) => ({ ...item, parent: 3, ...(item.id === 1 ? { agent: "builder" } : {}) })),
    { ...list.items[0], id: 3, title: "Parent", level: "main", link: null, agent: null, factsSeen: 0 },
  ] } }));
  assert.ok(!changed.error, changed.error);
  const T = require("../../scripts/story/tracks");
  assert.ok(!T.write(store, (plan, list) => T.VERBS.add({ words: ["Speed"], direction: "Ship", now: Date.now() }, plan, list)).error);
  assert.ok(!T.write(store, (plan, list) => T.VERBS.move({ words: ["3", "speed"] }, plan, list)).error); // the store filed #3 in General: move it
  assert.equal(require("../../scripts/story/one-list").inFlight(store.read()).length, 1);
  const merged = p.run("merge", ["1"]);
  assert.equal(merged.status, 0, say(merged));
  assert.equal(store.read().items.find((item) => item.id === 1).agent, null);
  assert.equal(require("../../scripts/story/one-list").inFlight(store.read()).length, 0, "the slot is free");
  const model = require("../../scripts/story/cli-status").build(store, { modelOnly: true }).model;
  assert.equal(model.tracks.flatMap((track) => track.rows).find((row) => row.id === 3).parts, "parts 1/2 merged");
});
