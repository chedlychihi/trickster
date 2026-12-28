// The old stage moves of the fixtures (a story put "in Building", "in Your look", "in Waiting merge") written the way the
// derived-stage model records the world (docs/specs/workflow-simplify-part2.md Fix 7): a branch ahead of the base and a PR
// row in <state>/view.json, a fact whose word the story shows (tests, building, checks, look). Spec is no stage any more:
// that move leaves a story in To do. inbox, todo, hold and done are flags and a resolution: the story CLI's own set.
const { setStory } = require("../../scripts/story/stories");
const { appendFact, stamp } = require("../../scripts/story/facts");
const { refOf } = require("../../scripts/story/clone");
const { readView, writeView } = require("../../scripts/story/view");

const FACT = { tests: "tests-written", building: "fixes", checks: "built", look: "look-asked" };
const FLAGS = ["inbox", "todo", "hold", "done"];

/** `store`'s story `id` moved to the old `stage`, with `fields` (agent, branch, pr, …) typed on it; returns the change's result */
function legacyMove(store, id, stage, fields = {}, { by = "claude", at = new Date() } = {}) {
  const typed = FLAGS.includes(stage);
  const result = store.change((list) => setStory(list, String(id), typed ? { stage, ...fields } : fields, { by, config: store.config, kinds: store.kinds, now: at.getTime() }));
  if (result.error) throw new Error(`fixture: ${result.error}`);
  if (typed || stage === "spec") return result;
  let item = store.read().items.find((one) => one.id === Number(id));
  if (stage === "look" && !item.link?.pr) {
    store.change((list) => setStory(list, String(id), { pr: 800 + Number(id) }, { by, config: store.config, kinds: store.kinds, now: at.getTime() })); // Your look is an open PR
    item = store.read().items.find((one) => one.id === Number(id));
  }
  if (!item.link?.branch && !item.link?.pr) {
    store.change((list) => setStory(list, String(id), { branch: `feature/legacy-${id}` }, { by, config: store.config, kinds: store.kinds, now: at.getTime() }));
    item = store.read().items.find((one) => one.id === Number(id));
  }
  const view = readView(store.dir);
  const next = { at: at.toISOString(), prs: { ...view.prs }, branches: { ...view.branches } };
  if (item.link?.branch && stage !== "merge" && stage !== "look") next.branches[item.link.branch] = { head: "a".repeat(40), ahead: 1 };
  if (item.link?.pr && (stage === "merge" || stage === "look")) next.prs[item.link.pr] = { state: "OPEN", branch: item.link.branch || null };
  writeView(store.dir, next);
  // in Building means work began: without a work fact such a branch is only prepared (#1415)
  const kinds = [...(stage === "building" ? ["tests-written"] : []), ...(FACT[stage] ? [FACT[stage]] : [])];
  for (const kind of kinds) appendFact(store.factsFile, stamp({ story: refOf(Number(id), store.clone()), kind, by: "hook", via: "hook", ts: at.toISOString(), data: kind === "look-asked" ? { pr: item.link?.pr } : {} }), at.getTime());
  return result;
}

module.exports = { legacyMove };
