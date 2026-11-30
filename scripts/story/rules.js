// The story rules every writer obeys (a typed command, a fact, the watcher): checked on the story as it would be saved
// against how it was, so an old story that never met a rule is judged only when the fields the rule reads change.
// A typed change that breaks one is refused; a fact's is left unapplied and named on the story (store.js).
// Tests: test/phase3-stories.test.js.
const { openSteps } = require("./management");

/**
 * The first rule the story would break, as the refusal's text, or null. automatic: a fact's move (store.js), where Done
 * needs a merge or a reasoned resolution (a typed move to Done is its own resolution) and a saved job card (hasCard)
 * stands in for Building's branch (docs/specs/switch-part-b.md Spec values 4, rulings 30-11)
 */
function ruleFor(story, previous, list, { automatic = false, hasCard = () => false } = {}) {
  const changed = (key) => JSON.stringify(story[key] ?? null) !== JSON.stringify(previous?.[key] ?? null);
  const moved = !previous || changed("stage");
  // A plain main story moved by its sub-stories has no branch of its own
  const group = list.items.some((one) => one.parent === story.id);
  const reasoned = story.closedBy?.by === "merge" || story.resolution?.reason || (story.resolution && story.resolution.kind !== "done");
  if (automatic && moved && story.stage === "done" && !group && !reasoned && !["forced", "undo"].includes(story.stageLog?.at(-1)?.why)) {
    return "Done needs a merge or a resolution with its reason (story resolve <id> <kind> --reason …)";
  }
  if (story.parent && story.stage !== "done" && (!previous || changed("parent") || moved) && list.items.some((one) => one.id === story.parent && one.stage === "done")) {
    return "sub-story would be open under Done: reopen its main story first";
  }
  if (story.stage === "done" && (moved || changed("tasks") || changed("steps"))) {
    if (list.items.some((one) => one.parent === story.id && one.stage !== "done")) return "sub-story still open: finish its sub-stories before Done";
    if ((story.tasks || []).some((task) => !task.done)) return "sub-task still open: tick its sub-tasks before Done";
    const open = story.closedBy?.by === "merge" ? null : openSteps(story); // a merge's open steps get a question, never a refusal
    if (open) return open;
  }
  if (story.stage === "building" && !group && (moved || changed("link")) && !story.link?.branch && !(automatic && hasCard(story.id))) {
    return "Building needs a branch: link its branch (--branch) or let the builder's agent-started fact name it";
  }
  return null;
}

module.exports = { ruleFor };
