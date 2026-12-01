// A story's lifecycle: the stepper (Inbox → … → Done, each passed stage with the time it took, the current one "now",
// an extension stage in its place; on hold: no current step). Pure; HTML escaped.
// Tests: test/phase6-dashboard.test.js.
const { STAGES } = require("../story/stages");
const { esc, took, day } = require("./html");
const { stageColour } = require("./stages");
const { dayLabel } = require("./after-merge");

const stepsOf = (stages) => stages.filter((stage) => !["todo", "hold"].includes(stage.id));
const placeOf = (stage) => (stage === "todo" ? "inbox" : stage);

/** The step a story is on: its stage's (or the extension stage it waits in); on hold, the last stage its log names */
function positionOf(story, steps, waiting) {
  if (waiting) return steps.findIndex((step) => step.id === waiting);
  const stage = story.stage === "hold" ? [...(story.stageLog || [])].reverse().find((entry) => entry.stage !== "hold")?.stage : story.stage;
  return steps.findIndex((step) => step.id === placeOf(stage));
}

const holdSince = (log) => { const at = [...log].reverse().find((entry) => entry.stage === "hold")?.at; return at ? dayLabel(at) : ""; };

/** The stepper; options: stages (the registry's, extensions in place), waiting (the extension stage's id it waits in) */
function stepper(story, { stages = STAGES, waiting = null } = {}) {
  const steps = stepsOf(stages);
  const hold = story.stage === "hold";
  const at = positionOf(story, steps, waiting);
  const log = story.stageLog || [];
  const cells = steps.map((step, index) => {
    const state = index < at || (hold && index === at) ? "done" : index === at ? "now" : "todo";
    const start = log.findIndex((entry) => placeOf(entry.stage) === step.id);
    const end = start >= 0 ? log.slice(start + 1).find((entry) => placeOf(entry.stage) !== step.id) : null;
    const time = state === "now" ? "now" : state === "done" && end ? took(Date.parse(end.at) - Date.parse(log[start].at)) : "";
    const title = `${step.label}${start >= 0 ? ` · ${day(log[start].at)}` : ""}`;
    return `<li class="st ${state}" data-step="${esc(step.id)}" data-state="${state}" title="${esc(title)}" style="--c:${stageColour(step.id)}"><i aria-hidden="true">${state === "done" ? "✓" : state === "now" ? "●" : ""}</i><span>${esc(step.label)}</span>${time ? `<small>${esc(time)}</small>` : ""}</li>`;
  });
  return `<ol class="stepper" data-stepper${hold ? " data-hold" : ""} aria-label="Lifecycle">${cells.join("")}</ol>${hold ? `<p class="hold-mark">On hold${holdSince(log) ? ` · since ${esc(holdSince(log))}` : ""}</p>` : ""}`;
}

module.exports = { stepper };
