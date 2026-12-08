// The story panel (docs/specs/dashboard-part4.md "Panel, top to bottom"): head, title, chips, stepper, Next line, Answer
// box (panel-head.js), Done when, Steps, Sub-stories (linked.js, main stories), Details, Move log, Log (panel-log.js), PR + last check, Hand-off
// (panel-handoff.js), Pictures, Your note, Estimate and Technical details (folded), and the Edit dialog
// (edit-dialog.js), in the part `panel-<id>` over the Board. Pure; every text escaped. Tests: test/dashboard-part4.test.js.
const { esc, day, part, sinceAttrs } = require("./html");
const { waitingIn } = require("./registry");
const { fold, section } = require("./ui");
const { cardContext, pictureName } = require("./board-card");
const { storyEstimate } = require("../story/estimates");
const { noTick, openSteps, stepCount, MAX_OPEN, tooMany } = require("../story/steps");
const { clip } = require("../story/text");
const { panelTop } = require("./panel-head");
const { moveLog, logSection, linked, stamp } = require("./panel-log");
const { prCheck, handoffCard } = require("./panel-handoff");
const { editDialog } = require("./edit-dialog");
const { subsSection } = require("./linked");

const TRAIL = { moved: (r) => `moved to #${Number(r.to)}`, duplicate: (r) => `duplicate of #${Number(r.to)}`, "wont-do": () => "won't do", parked: (r) => `parked until ${esc(r.until)}` };

function doneWhen(item) {
  const lines = item.doneWhen || [];
  if (lines.length) return `<section class="psec" data-done-when><h3>Done when</h3><ul class="done-when">${lines.map((line) => `<li><span class="faint">□</span> ${esc(line)}</li>`).join("")}</ul></section>`;
  if (item.stage !== "todo") return "";
  return '<section class="psec" data-done-when><h3>Done when</h3><p class="amber">No Done when yet: it can\'t leave To do without one.</p><button type="button" data-done-when-add>Add</button></section>';
}

function stepRow(step) {
  const resolved = noTick(step);
  const trail = resolved ? `<span class="faint">${(TRAIL[step.resolution.kind] || (() => esc(step.resolution.kind)))(step.resolution)}</span>`
    : step.done ? `<span class="faint">done by ${esc(step.doneBy || "?")} · ${esc((day(step.doneAt) || "").slice(0, 5))}</span>` : `<span class="faint" ${sinceAttrs(step.addedAt || step.at, "floor")}>${Math.max(0, Math.floor((Date.now() - (Date.parse(step.addedAt || step.at) || Date.now())) / 60000))} min</span>`;
  return `<label class="step-row${step.done || resolved ? " done" : ""}" data-step="${step.id}">${resolved ? '<span class="step-box"></span>' : `<input type="checkbox" data-step-tick${step.done ? " checked" : ""}>`}`
    + `<span class="faint step-n">${step.id}.</span><span class="step-text" title="${esc(step.text)}">${esc(clip(step.text))}</span>${trail}`
    + `${step.details ? `<details class="step-more"><summary>more</summary>${linked(step.details)}</details>` : ""}</label>`;
}

function steps(item) {
  const list = [...(item.steps || [])].sort((a, b) => a.id - b.id);
  const { done, total } = stepCount(list);
  const full = openSteps(list) >= MAX_OPEN;
  const lines = item.doneWhen || [];
  return `<section class="psec" data-steps><h3>Steps · ${done}/${total}</h3>${list.map(stepRow).join("")}`
    + `<form class="row step-add"><select name="type"><option value="task">Task</option><option value="question">Question</option></select><select name="serves" aria-label="Serves Done-when line"><option value="">Done when</option>${lines.map((line, at) => `<option value="${at + 1}">${at + 1}. ${esc(line)}</option>`).join("")}</select><input name="text" placeholder="Add a step" maxlength="2000"${full ? ` disabled title="${esc(tooMany(item.id))}"` : ""}><button${full ? " disabled" : ""}>Add</button></form></section>`;
}

function pictures(item) {
  const list = item.pictures || [];
  const cells = list.map((one, index) => {
    const name = pictureName(one?.path), label = one?.label || (index ? "After" : "Before");
    const src = `/api/pictures/${encodeURIComponent(name)}`;
    return `<figure><figcaption>${esc(label)}</figcaption><button type="button" class="shot" data-picture-open="${esc(src)}" data-label="${esc(label)}"><img src="${esc(src)}" alt="${esc(label)}" loading="lazy"></button></figure>`;
  }).join("");
  return `<section class="psec" data-pictures><h3>Pictures · ${list.length}</h3>${cells ? `<div class="shots">${cells}</div>` : '<p class="empty">No pictures yet</p>'}`
    + '<div class="add-picture"><span class="muted">Add a picture</span><label class="button">Choose file<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-picture-input hidden></label><span class="faint">or paste</span></div></section>'
    + '<dialog class="picture-dialog" data-picture-dialog><form method="dialog" class="row"><b data-picture-title></b><span class="grow"></span><button>Close <kbd>Esc</kbd></button></form><img alt=""></dialog>';
}

function note(item) {
  const form = (text, hidden) => `<form class="note-form"${hidden ? " hidden" : ""}><textarea name="text" rows="3" placeholder="A note for the agent on this story" maxlength="2000">${esc(text)}</textarea><button class="primary">Save note</button></form>`;
  if (!item.note) return `<section class="psec" data-note><h3>Your note</h3>${form("", false)}</section>`;
  return `<section class="psec" data-note><h3>Your note · saved ${esc(stamp(item.note.at))}</h3><p class="note-text">${linked(item.note.text)}</p>`
    + `<div class="row"><button type="button" data-note-edit>Edit</button><button type="button" data-note-clear>Clear</button></div>${form(item.note.text, true)}</section>`;
}

function storyPanel(state, registry, id) {
  const item = state.list.items.find((one) => one.id === id);
  if (!item) return null;
  const context = cardContext(state);
  const estimate = storyEstimate(item, { facts: state.facts, clone: state.store.clone(), kindOf: (n) => state.list.items.find((one) => one.id === n)?.kind || null });
  context.estimates.set(item.id, estimate);
  const ctx = { state, registry, estimate, repo: context.repo, cardContext: context, waiting: waitingIn(item, registry.stages, state.kinds.get(item.id))?.id || null };
  const label = (stage) => registry.stages.find((one) => one.id === stage)?.label || stage;
  const chips = { repo: context.repo, prefixes: state.config.branches?.prefixes || [] };
  const technical = { link: item.link ?? null, touchedAt: item.touchedAt ?? null, resolution: item.resolution ?? null };
  const body = `<article class="panel" data-panel="${item.id}">${panelTop(item, ctx)}${doneWhen(item)}${steps(item)}${item.level === "main" ? subsSection(item, state, label) : ""}`
    + `${item.details ? section({ title: "Details", look: "rule", body: `<pre>${linked(item.details)}</pre>`, data: { "data-details": "" } }) : ""}`
    + `${moveLog(item, { label, stages: registry.stages })}${logSection(item, { label, chips })}${prCheck(item, state, context.repo)}${handoffCard(item, state)}${pictures(item)}${note(item)}`
    + fold({ summary: `Estimate · ${esc(estimate.total)} min`, data: { "data-estimate": "" }, body: `<p>${esc(estimate.total)} min (${esc(estimate.low)}-${esc(estimate.high)})${estimate.few ? ' <span class="faint">few runs: defaults</span>' : ""}</p>` })
    + fold({ summary: "Technical details", data: { "data-technical": "" }, body: `<pre>${esc(JSON.stringify(technical, null, 2))}</pre>` }) + `</article>`;
  return part(`panel-${id}`, `<aside class="story-panel" data-story-panel="${id}"${item.level === "main" ? ' data-level="main"' : ""} data-updated="${esc(item.updatedAt)}" aria-label="Story #${id}" tabindex="-1">${body}${editDialog(item, state)}</aside>`);
}

module.exports = { storyPanel, doneWhen, steps, pictures, note };
