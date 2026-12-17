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
