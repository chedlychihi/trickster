// The Board's Flat columns (docs/specs/board-redesign.md "Columns", board-redesign-part2.md "Next", "Stage counts and empty
// columns"): one panel per stage with stories, its head "Next 57" with the amber "over limit" pill (dashboard.wip.<stage>; Next
// defaults to 20), Next drawn as compact 40 px rows, at most 30 from the server with "+N more in Next" (the column body scrolls; no
// script hides a card); with a goal Next draws the goal path first, the other stories in a closed fold; an empty stage is a
// slim strip in its own place; under 1100 px stage tabs (stage + count). Every text escaped. Tests: test/board-redesign.test.js,
// test/board-truth.test.js.
const { esc, part } = require("./html");
const { stageGlyph, stageColour } = require("./stages");
const { HINTS } = require("./lanes");

const NEXT_ROWS = 30;
const limitOf = (state, id) => state.config.dashboard.wip?.[id] ?? (id === "todo" ? 20 : null);

/** Next with a goal: its path first in batch order under "Goal path N", then the others in a closed fold ("N more · not on the goal") */
function goalRows(batch, shown, others, draw) {
  const rank = new Map(batch.ids.map((id, i) => [id, i]));
  const path = shown.filter((item) => rank.has(item.id)).sort((a, b) => rank.get(a.id) - rank.get(b.id)), rest = shown.filter((item) => !rank.has(item.id));
  const head = path.length ? `<p class="goal-path-head" data-goal-path>Goal path <span class="count">${path.length}</span></p>${path.map(draw).join("")}` : "";
  return `${head}${others ? `<details class="other-fold" data-other-fold><summary><b>${others} more</b><span>· not on the goal</span></summary>${rest.map(draw).join("")}</details>` : ""}`;
}

/** One column's section (its part `col-<id>`): head, cards, "+N more" */
function columnHtml(state, stage, cards, draw) {
  const n = cards.length, limit = limitOf(state, stage.id), batch = state.list.batch;
  const goal = stage.id === "todo" && batch?.ids?.length ? cards.filter((item) => batch.ids.includes(item.id)).concat(cards.filter((item) => !batch.ids.includes(item.id))) : cards;
  const shown = stage.id === "todo" ? goal.slice(0, NEXT_ROWS) : cards;
  const over = limit && n > limit ? `<span class="pill amber" data-over-limit title="Limit ${limit}: finish one before starting another">over limit</span>` : "";
  // every column has its line: "+N more" past the 30 drawn; the column body scrolls (board.css), no script hides a card
  const more = `<p class="col-more" data-more data-total="${n}"${n > shown.length ? "" : " hidden"}>${n > shown.length ? `+${n - shown.length} more in ${esc(stage.label)}` : ""}</p>`;
  const others = goal === cards ? 0 : cards.filter((item) => !batch.ids.includes(item.id)).length;
  const rows = goal === cards ? shown.map(draw).join("") : goalRows(batch, shown, others, draw);
  return part(`col-${stage.id}`, `<section class="col" data-col="${esc(stage.id)}" data-column="${esc(stage.id)}" style="--c:${stageColour(stage.id)}">`
    + `<header class="col-head" data-col-head="${esc(stage.id)}">${stageGlyph(stage.id)}<b>${esc(stage.label)}</b><span class="grow"></span>${over}<span class="count">${n}</span></header>`
    + `<div class="col-body" data-scroll>${rows}${more}</div></section>`);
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

module.exports = { flatBoard, stageTabs, columnHtml, NEXT_ROWS };
