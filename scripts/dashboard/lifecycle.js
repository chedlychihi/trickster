// A story's lifecycle and the pipeline: the stepper (Inbox → … → Done, each passed stage with the time it took, the
// current one "now", an extension stage in its place; on hold: no current step), the pipeline (the open stories per
// stage, the Board's head), the story's chips and its steps grouped by the stage they happened in. Pure; HTML escaped.
// Tests: test/phase6-dashboard.test.js.
const { STAGES } = require("../story/stages");
const { esc, took, day } = require("./html");
const { clip } = require("../story/text");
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

/** The open stories per stage, the Board's head line; a story in an extension stage counts there (where: item → id) */
function pipeline(items, { stages = STAGES, where = (item) => item.stage } = {}) {
  const counts = new Map();
  for (const item of items) counts.set(where(item), (counts.get(where(item)) || 0) + 1);
  const shown = stages.filter((stage) => stage.id !== "done");
  return `<ol class="pipeline" data-pipeline aria-label="Pipeline">${shown.map((stage) => `<li data-pipe="${esc(stage.id)}" style="--c:${stageColour(stage.id)}"><span>${esc(stage.label)}</span> <b>${counts.get(stage.id) || 0}</b></li>`).join("")}</ol>`;
}

/** The story's chips: branch, PR, kind, size, tag, agent; an empty value is not drawn */
function chips(story) {
  const out = [`<span class="chip">${esc(story.kind)}</span>`];
  if (story.link?.branch) out.push(`<span class="chip"><code>${esc(story.link.branch)}</code></span>`);
  if (story.link?.pr) out.push(`<span class="chip">PR #${esc(story.link.pr)}${story.link.part ? " (a part)" : ""}</span>`);
  if (story.size) out.push(`<span class="chip">size ${esc(story.size)}</span>`);
  if (story.tag) out.push(`<span class="chip">tag ${esc(story.tag)}</span>`);
  if (story.agent) out.push(`<span class="chip agent">${esc(story.agent)} on it</span>`);
  if (story.release) out.push(`<span class="chip">release: ${esc(story.release)}</span>`);
  return `<div class="chips">${out.join("")}</div>`;
}

/** The steps by the stage they happened in, the current stage first and open, then the story's log */
function stepGroups(story, stages = STAGES) {
  const label = (id) => stages.find((stage) => stage.id === id)?.label || "Earlier";
  const groups = new Map();
  for (const step of [...story.steps].reverse()) {
    const key = step.stage || "earlier";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(step);
  }
  const log = story.log?.length ? `<details class="steps" data-log><summary>Log (${story.log.length})</summary><ul>${[...story.log].reverse().map((entry) => `<li><span class="faint">${esc(entry.kind)}</span> ${esc(entry.text)}${entry.at ? ` <span class="faint">${esc(day(entry.at))}</span>` : ""}</li>`).join("")}</ul></details>` : "";
  if (!groups.size) return log || '<p class="empty">No steps yet.</p>';
  const keys = [...groups.keys()].sort((a, b) => (b === story.stage) - (a === story.stage));
  return keys.map((key) => `<details class="steps"${key === story.stage || keys.length === 1 ? " open" : ""}><summary>${esc(label(key))} (${groups.get(key).length})</summary><ul>${groups.get(key).map((step) => `<li class="${step.done ? "done" : ""}"><span>${step.done ? "✓" : "○"}</span> ${esc(clip(step.text))}${step.at ? ` <span class="faint">${esc(day(step.at))}</span>` : ""}</li>`).join("")}</ul></details>`).join("") + log;
}

module.exports = { stepper, pipeline, chips, stepGroups };
