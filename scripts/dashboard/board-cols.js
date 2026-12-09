// The Board's one stage row (docs/specs/dashboard-plan.md "Board (part 2)"): one panel per stage with stories, its head
// "Todo 57" with the amber "over limit" pill (dashboard.wip.<stage>; Todo defaults to 20); every column draws all its cards
// and only the board scrolls; with a goal Todo draws the goal path first, then the other stories below it; an empty stage
// is a slim box in its own place. #406 part 9: every stage is a ui `column`, the Inbox first (its stale and snoozed counts on its head)
// and Done last as a slim box with its count; the widths are ui `gridOf`. Every text escaped.
// Tests: test/board-redesign.test.js, test/board-truth.test.js, test/dashboard/board-columns.test.js.
const { esc, part } = require("./html");
const { pill, column, gridOf } = require("./ui");

const HINTS = { todo: "Waiting for its spec, in your order.", spec: "Its spec is being written and agreed.", tests: "Spec agreed; its failing tests are being written.",
  building: "Code being written against the tests.", checks: "Built; under review and its checks.", look: "Waiting for you to look at what changed.", merge: "Approved; waiting for its merge." };
const limitOf = (state, id) => state.config.dashboard.wip?.[id] ?? (id === "todo" ? 20 : null);

/** Todo with a goal: its path first in batch order under "Goal path N", then the others below it in the same body */
function goalRows(batch, cards, draw) {
  const rank = new Map(batch.ids.map((id, i) => [id, i]));
  const path = cards.filter((item) => rank.has(item.id)).sort((a, b) => rank.get(a.id) - rank.get(b.id)), rest = cards.filter((item) => !rank.has(item.id));
  const head = path.length ? `<p class="goal-path-head" data-goal-path>Goal path <span class="count">${path.length}</span></p>` : "";
  return `${head}${path.concat(rest).map(draw).join("")}`;
}

/** One stage's column (its part `col-<id>`): its cards under the head, or the slim box with `count` */
function columnHtml(state, stage, cards, draw, { count = cards.length, actions = "", note = "" } = {}) {
  const limit = limitOf(state, stage.id), batch = state.list.batch;
  const over = limit && count > limit ? `<span data-over-limit title="Limit ${limit}: finish one before starting another">${pill({ text: "over limit", status: "amber" })}</span>` : "";
  const rows = stage.id === "todo" && batch?.ids?.length && cards.length ? goalRows(batch, cards, draw) : cards.map(draw).join("");
  const hint = state.config.dashboard.stageHints?.[stage.id] || HINTS[stage.id] || stage.label;
  const empty = stage.id === "done" ? { title: "Done: listed under the board" } : { href: `?stage=${encodeURIComponent(stage.id)}`, title: `${stage.label}: ${hint}${note ? ` · ${note}` : ""}` };
  return part(`col-${stage.id}`, column({ stage, count, cards: rows, empty, actions: over + actions, data: count ? {} : { "data-empty-strip": stage.id } }));
}

/** The stage tabs (shown under 1100 px by board.css): one per column with its count */
const stageTabs = (columns, counts, query) => `<nav class="stage-tabs" data-stage-tabs>${columns.map((stage, i) => `<button type="button" class="stage-tab" data-stage-tab="${esc(stage.id)}" aria-pressed="${query.stage ? query.stage === stage.id : i === 0}">${esc(stage.label)} <b>${counts.get(stage.id) || 0}</b></button>`).join("")}</nav>`;

/** The stage row: Inbox, the columns in order, Done (part `board-cols`, its members the stages drawing cards) */
function flatBoard(state, columns, active, where, draw, { inbox, done }) {
  const parts = {}, members = [], filled = [];
  const add = (stage, cards, extra) => {
    parts[`col-${stage.id}`] = columnHtml(state, stage, cards, draw, extra);
    filled.push(cards.length > 0);
    if (cards.length) members.push(stage.id);
  };
  const snoozed = inbox.snoozed ? `${inbox.snoozed} snoozed` : "";
  add(inbox.stage, inbox.cards, { note: snoozed, actions: (inbox.stale ? `<span data-stale-count>${pill({ text: `${inbox.stale} stale`, status: "amber" })}</span>` : "")
    + (snoozed ? `<span class="faint" data-snoozed>${snoozed}</span>` : "") });
  // the Inbox column is the target of /#inbox (header, sidebar, counts strip, key i)
  parts[`col-${inbox.stage.id}`] = parts[`col-${inbox.stage.id}`].replace("data-part=", 'id="inbox" data-part=');
  for (const stage of columns) add(stage, active.filter((item) => where(item) === stage.id));
  add(done.stage, [], { count: done.count });
  return { parts, members, html: part("board-cols", `<div class="board-cols" data-board-cols style="--colw:${gridOf(filled)}">${Object.values(parts).join("")}</div>`) };
}

module.exports = { flatBoard, stageTabs, columnHtml, HINTS };
