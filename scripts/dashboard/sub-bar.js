// The sub-stories bar and its count, shared by the Board's card (board-card.js) and the panel (linked.js, which re-exports them).
const { esc } = require("./html");
const { stageColour } = require("./stages");

const HIDDEN = ["moved", "duplicate", "wont-do"];
/** The children a bar, a count and a column read: not queued in the Inbox, not resolved moved, duplicate or wont-do */
const shownOf = (children) => children.filter((child) => child.stage !== "inbox" && !HIDDEN.includes(child.resolution?.kind));
const isDone = (child) => child.stage === "done" || child.resolution?.kind === "done";

const barOf = (children) => shownOf(children).map((child) => `<i class="stage-${esc(child.stage)}" style="background:${stageColour(child.stage)}" title="${esc(`#${child.id} ${child.title} · ${child.stage}`)}"></i>`).join("");
function progressOf(children) {
  const shown = shownOf(children);
  return { done: shown.filter(isDone).length, total: shown.length };
}

module.exports = { shownOf, isDone, barOf, progressOf };
