// The story rules every writer obeys (a typed command, a fact, the watcher): checked on the story as it would be saved
// against how it was, so an old story that never met a rule is judged only when the fields the rule reads change.
// A typed change that breaks one is refused (store.js). The stage is derived, so there are no move rules: Done is a
// resolution or a merged PR, and a fact never moves a story. Tests: test/story/phase3-stories.test.js.
const { openSteps } = require("./management");

/** The first rule the story would break, as the refusal's text, or null */
function ruleFor(story, previous, list) {
  const changed = (key) => JSON.stringify(story[key] ?? null) !== JSON.stringify(previous?.[key] ?? null);
  const moved = !previous || changed("stage");
  if (story.parent && story.stage !== "done" && (!previous || changed("parent") || moved) && list.items.some((one) => one.id === story.parent && one.stage === "done")) {
    return "sub-story would be open under Done: reopen its main story first";
  }
  if (story.stage === "done" && (moved || changed("tasks") || changed("steps"))) {
    if (list.items.some((one) => one.parent === story.id && one.stage !== "done")) return "sub-story still open: finish its sub-stories before Done";
    if ((story.tasks || []).some((task) => !task.done)) return "sub-task still open: tick its sub-tasks before Done";
    const open = story.resolution?.merged || story.resolution?.kind === "put into" ? null : openSteps(story); // a merge asks about them; a put story keeps them (#1192)
    if (open) return open;
  }
  return null;
}

module.exports = { ruleFor };
