// The Board's Flat columns (docs/specs/board-redesign.md "Columns", board-redesign-part2.md "Next", "Stage counts and empty
// columns"): one panel per stage with stories, its head "Next 57" with the amber "over limit" pill (dashboard.wip.<stage>; Next
// defaults to 20), Next drawn as compact 40 px rows; every column draws all its cards and its body scrolls (#370: no cap, no "+N
// more", no script hides a card); with a goal Next draws the goal path first, then the other stories below it; an empty stage is a
// slim strip in its own place; under 1100 px stage tabs (stage + count). Every text escaped. Tests: test/board-redesign.test.js,
// test/board-truth.test.js.
const { esc, part } = require("./html");
const { stageGlyph, stageColour } = require("./stages");
const { HINTS } = require("./lanes");
const { pill } = require("./ui");

const limitOf = (state, id) => state.config.dashboard.wip?.[id] ?? (id === "todo" ? 20 : null);

/** Next with a goal: its path first in batch order under "Goal path N", then the others below it in the same body */
function goalRows(batch, cards, draw) {
  const rank = new Map(batch.ids.map((id, i) => [id, i]));
  const path = cards.filter((item) => rank.has(item.id)).sort((a, b) => rank.get(a.id) - rank.get(b.id)), rest = cards.filter((item) => !rank.has(item.id));
  const head = path.length ? `<p class="goal-path-head" data-goal-path>Goal path <span class="count">${path.length}</span></p>` : "";
  return `${head}${path.concat(rest).map(draw).join("")}`;
}

/** One column's section (its part `col-<id>`): head, every card */
function columnHtml(state, stage, cards, draw) {
  const n = cards.length, limit = limitOf(state, stage.id), batch = state.list.batch;
  const over = limit && n > limit ? `<span data-over-limit title="Limit ${limit}: finish one before starting another">${pill({ text: "over limit", status: "amber" })}</span>` : "";
  const rows = stage.id === "todo" && batch?.ids?.length ? goalRows(batch, cards, draw) : cards.map(draw).join("");
  return part(`col-${stage.id}`, `<section class="col" data-col="${esc(stage.id)}" data-column="${esc(stage.id)}" style="--c:${stageColour(stage.id)}">`
    + `<header class="col-head" data-col-head="${esc(stage.id)}">${stageGlyph(stage.id)}<b>${esc(stage.label)}</b><span class="grow"></span>${over}<span class="count">${n}</span></header>`
    + `<div class="col-body" data-scroll>${rows}</div></section>`);
}

/** An empty stage: a slim strip with its label and 0, its hint in title */
function emptyStrip(state, stage) {
  const hint = state.config.dashboard.stageHints?.[stage.id] || HINTS[stage.id] || stage.label;
  return `<a class="empty-strip" data-empty-strip="${esc(stage.id)}" href="?stage=${encodeURIComponent(stage.id)}" title="${esc(`${stage.label}: ${hint}`)}">${stageGlyph(stage.id)}<span>${esc(stage.label)}</span><b>0</b></a>`;
}

/** The stage tabs (shown under 1100 px by board.css): one per column with its count */
const stageTabs = (columns, counts, query) => `<nav class="stage-tabs" data-stage-tabs>${columns.map((stage, i) => `<button type="button" class="stage-tab" data-stage-tab="${esc(stage.id)}" aria-pressed="${query.stage ? query.stage === stage.id : i === 0}">${esc(stage.label)} <b>${counts.get(stage.id) || 0}</b></button>`).join("")}</nav>`;

/** The Flat board: the columns in order, a slim strip where a stage is empty (part `board-cols`, its members the non-empty stages) */
function flatBoard(state, columns, active, where, draw) {
  const parts = {}, members = [];
  for (const stage of columns) {
    const cards = active.filter((item) => where(item) === stage.id);
    parts[`col-${stage.id}`] = columnHtml(state, stage, cards, draw);
    if (cards.length) members.push(stage.id);
  }
  const widths = columns.map((stage) => (members.includes(stage.id) ? "minmax(0,1fr)" : "40px")).join(" ");
  const cells = columns.map((stage) => (members.includes(stage.id) ? parts[`col-${stage.id}`] : emptyStrip(state, stage))).join("");
  return { parts, members, html: part("board-cols", `<div class="board-cols" data-board-cols style="--colw:${widths || "minmax(0,1fr)"}">${cells}</div>`) };
}

module.exports = { flatBoard, stageTabs, columnHtml };
