// A story's lifecycle: the stepper (Inbox → … → Done, each reached step with the time it was reached, its date and how long
// it took on hover; an extension stage in its place; on hold: no current step). Pure; HTML escaped.
// Tests: test/phase6-dashboard.test.js.
const { STAGES } = require("../story/stages");
const { esc, took, day } = require("./html");
const { dayLabel } = require("./html");
const { stageGraph } = require("./ui");

const stepsOf = (stages) => stages.filter((stage) => stage.id !== "hold");

// the mock's short names: nine steps share a 540 px panel (the full label is in the step's title)
const SHORT = { todo: "Todo", look: "Look", merge: "Merge" };

/** The step a story is on: its stage's (or the extension stage it waits in); on hold, the last stage its log names */
function positionOf(story, steps, waiting) {
  if (waiting) return steps.findIndex((step) => step.id === waiting);
  const stage = story.stage === "hold" ? [...(story.history || [])].reverse().find((entry) => entry.stage !== "hold")?.stage : story.stage;
  return steps.findIndex((step) => step.id === stage);
}

const holdSince = (log) => { const at = [...log].reverse().find((entry) => entry.stage === "hold")?.at; return at ? dayLabel(at) : ""; };

/** The stepper; options: stages (the registry's, extensions in place), waiting (the extension stage's id it waits in) */
function stepper(story, { stages = STAGES, waiting = null } = {}) {
  const hold = story.stage === "hold";
  const log = story.history || [];
  const times = {};
  const steps = stepsOf(stages).map((step) => {
    const start = log.findIndex((entry) => entry.stage === step.id);
    const named = { ...step, label: SHORT[step.id] || step.label, title: step.label };
    if (start < 0) return named;
    const end = log.slice(start + 1).find((entry) => entry.stage !== step.id);
    times[step.id] = day(log[start].at).slice(-5);
    return { ...named, title: `${step.label} · ${day(log[start].at)}${end ? ` · took ${took(Date.parse(end.at) - Date.parse(log[start].at))}` : ""}` };
  });
  const at = steps[positionOf(story, steps, waiting)]?.id;
  return `${stageGraph({ look: "stepper", stages: steps, at, times, hold })}${hold ? `<p class="hold-mark">On hold${holdSince(log) ? ` · since ${esc(holdSince(log))}` : ""}</p>` : ""}`;
}

module.exports = { stepper };
