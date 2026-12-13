// The stageGraph component (#406 part 9). look `stepper`: the stages up to `at` are reached (`hold`: none is current), with
// `times[id]` under each. look `bar`: one cell per stage given, in its stage colour or its `tone`, and `count` ("2/5") after.
// An unknown stage is not drawn; every text is escaped.
const { esc } = require("../html");
const { stageGlyph, stageColour, drawable } = require("../stages");
const { dataAttrs } = require("./data-attrs");

const set = (names) => Object.freeze(Object.fromEntries(names.map((name) => [name, 1])));
const LOOKS = set(require("./kinds.json").stageGraph.looks); // the one list of kinds
const TONES = Object.freeze({ muted: 1, accent: 1, you: 1, dashed: 1 });
const OWN = /^data-(ui|look)$/;

function cell({ id, title, tone, data }) {
  const known = typeof tone === "string" && Object.hasOwn(TONES, tone) ? tone : "";
  return `<i data-stage="${esc(id)}"${known ? ` data-tone="${known}"` : ` style="background:${stageColour(id)}"`}${dataAttrs(data, true, /^data-(stage|tone)$/)} title="${esc(title ?? "")}"></i>`;
}

function stageGraph({ stages, at, times = {}, hold, count, look, data } = {}) {
  const list = (Array.isArray(stages) ? stages : []).filter(drawable);
  if (look === "bar") {
    return list.length ? `<span data-ui="stage-graph" data-look="bar"${dataAttrs(data, true, OWN)}>${list.map(cell).join("")}${count ? `<small>${esc(count)}</small>` : ""}</span>` : "";
  }
  const now = list.findIndex((stage) => stage.id === at);
  const steps = list.map((stage, index) => {
    const state = index < now || (hold && index === now) ? "done" : index === now ? "now" : "todo";
    const time = state !== "todo" && Object.hasOwn(times, stage.id) ? times[stage.id] : "";
    return `<li data-step="${esc(stage.id)}" data-state="${state}"${time ? " data-reached" : ""}${state === "now" ? ' aria-current="step"' : ""}${stage.title ? ` title="${esc(stage.title)}"` : ""}>`
      + `<span data-slot="mark">${stageGlyph(stage.id)}</span><b>${esc(stage.label ?? "")}</b><em>${esc(time)}</em></li>`;
  });
  return `<ol data-ui="stage-graph" data-look="stepper" data-stepper${hold ? " data-hold" : ""}${dataAttrs(data, true, OWN)} aria-label="Lifecycle">${steps.join("")}</ol>`;
}

module.exports = { stageGraph, LOOKS };
