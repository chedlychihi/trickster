// The Board's Flat columns (docs/specs/board-redesign.md "Columns", target final-board-1440x900.png): one panel per
// stage with stories, its head "Next 57" with the amber "over limit" pill (dashboard.wip.<stage>; Next defaults to 20),
// Next drawn as compact 40 px rows, at most 30 from the server with "+N more in Next" (the client hides the rows that do
// not fit and recounts); empty stages fold into one end rail with their counts; under 1100 px stage tabs (stage +
// count). Every text escaped. Tests: test/board-redesign.test.js.
const { esc, part } = require("./html");
const { stageGlyph, stageColour } = require("./stages");
const { HINTS } = require("./lanes");

const NEXT_ROWS = 30;
const limitOf = (state, id) => state.config.dashboard.wip?.[id] ?? (id === "todo" ? 20 : null);

/** One column's section (its part `col-<id>`): head, cards, "+N more" */
function columnHtml(state, stage, cards, draw) {
  const n = cards.length, limit = limitOf(state, stage.id);
  const shown = stage.id === "todo" ? cards.slice(0, NEXT_ROWS) : cards;
  const over = limit && n > limit ? `<span class="pill amber" data-over-limit title="Limit ${limit}: finish one before starting another">over limit</span>` : "";
  // every column has its line: the client (board-keys.js fitCols) fills it when cards do not fit
  const more = `<p class="col-more" data-more data-total="${n}"${n > shown.length ? "" : " hidden"}>${n > shown.length ? `+${n - shown.length} more in ${esc(stage.label)}` : ""}</p>`;
  return part(`col-${stage.id}`, `<section class="col" data-col="${esc(stage.id)}" data-column="${esc(stage.id)}" style="--c:${stageColour(stage.id)}">`
    + `<header class="col-head" data-col-head="${esc(stage.id)}">${stageGlyph(stage.id)}<b>${esc(stage.label)}</b><span class="grow"></span>${over}<span class="count">${n}</span></header>`
    + `<div class="col-body">${shown.map(draw).join("")}${more}</div></section>`);
}

/** The end rail: each empty stage with its count, its hint in title */
function endRail(state, empty) {
  if (!empty.length) return "";
  return `<aside class="end-rail" data-end-rail>${empty.map((stage) => {
    const hint = state.config.dashboard.stageHints?.[stage.id] || HINTS[stage.id] || stage.label;
    return `<a class="end-stage" data-end-stage="${esc(stage.id)}" href="?stage=${encodeURIComponent(stage.id)}" title="${esc(`${stage.label}: ${hint}`)}"><span>${stageGlyph(stage.id)}${esc(stage.label)} 0</span></a>`;
  }).join("")}</aside>`;
}

/** The stage tabs (shown under 1100 px by board.css): one per column with its count */
const stageTabs = (columns, counts, query) => `<nav class="stage-tabs" data-stage-tabs>${columns.map((stage, i) => `<button type="button" class="stage-tab" data-stage-tab="${esc(stage.id)}" aria-pressed="${query.stage ? query.stage === stage.id : i === 0}">${esc(stage.label)} <b>${counts.get(stage.id) || 0}</b></button>`).join("")}</nav>`;

/** The Flat board: the columns with stories (part `board-cols`, its members the non-empty stages), the end rail */
function flatBoard(state, columns, active, where, draw) {
  const parts = {}, members = [];
  for (const stage of columns) {
    const cards = active.filter((item) => where(item) === stage.id);
    parts[`col-${stage.id}`] = columnHtml(state, stage, cards, draw);
    if (cards.length) members.push(stage.id);
  }
  const shown = columns.filter((stage) => members.includes(stage.id));
  const empty = columns.filter((stage) => !members.includes(stage.id));
  const html = part("board-cols", `<div class="board-cols" data-board-cols style="--colw:${shown.map((stage) => (stage.id === "todo" ? "minmax(0,1.7fr)" : "minmax(0,1fr)")).join(" ") || "minmax(0,1fr)"}${empty.length ? " 34px" : ""}">${shown.map((stage) => parts[`col-${stage.id}`]).join("")}${endRail(state, empty)}</div>`);
  return { parts, members, html };
}

module.exports = { flatBoard, stageTabs, columnHtml, NEXT_ROWS };
