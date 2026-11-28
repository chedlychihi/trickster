// The Board (spec "Screens": Board + Running now, story panel): the stories as cards in columns of the workflow's stages
// (Tests shares Spec's column, an extension stage gets its own right after its core stage's, Done shows the last week),
// what needs you on top, the pipeline and Running now strip. The story panel over it: panel.js.
// The rules here are pure; every story text is escaped. Tests: test/phase6-dashboard.test.js.
const { esc, part } = require("./html");
const { waitingIn } = require("./registry");

const { drawCard, cardContext } = require("./board-card");
const { mainCard, mainCards } = require("./linked");
const { queryOf, matches, order } = require("./filters");
const { headContent } = require("./board-head");
const { columnHeads, lanesBlock } = require("./lanes");
const { inboxBlock } = require("./inbox");
const { afterMerge } = require("./after-merge");
const { runningBlock } = require("./run-rows");
const LABELS = { todo: "Next", building: "Build", merge: "Merge" };
const COLUMN = { tests: "spec" };
const columnOf = (item, stages, kinds = new Map()) => waitingIn(item, stages, kinds.get(item.id))?.id || (item.stage === "hold" ? null : COLUMN[item.stage] || item.stage);

/** Needs text wins over look and merge; dependent stories give the unblock priority. */
function needsYou(items) {
  return items.filter((item) => item.level !== "main" && !["done", "inbox", "hold"].includes(item.stage) && (item.needs || ["look", "merge"].includes(item.stage)))
    .map((item) => ({ id: item.id, updatedAt: item.updatedAt, kind: item.needs ? (item.needs.startsWith("Blocker:") ? "blocker" : "question") : item.stage,
      unblocks: items.filter((one) => (one.after || []).some((entry) => entry.id === item.id) && one.stage !== "done").length,
      text: item.needs || (item.stage === "look" ? `Your look: ${item.title}${item.link?.pr ? ` (PR #${item.link.pr})` : ""}` : `Waiting merge: ${item.title}, PR #${item.link?.pr || "?"} green`) }))
    .sort((a, b) => b.unblocks - a.unblocks || a.id - b.id);
}
function card(item, context, options) {
  return part(`card-${item.id}`, drawCard(item, context, options));
}
// sweep: the Sweep row's html (dashboard/sweep.js), first; "" when the sweep has nothing
const needsBlock = (rows, query = {}, sweep = "") => part("needs-you", `<section class="needs-strip" data-needs-you><h2>Needs you · <a data-needs-filter href="${require("./filters").href(query, "needs", "1")}">${rows.length}</a></h2>${sweep}${rows.map((row) => `<div class="need" data-need="${row.id}" data-kind="${esc(row.kind)}" data-unblocks="${row.unblocks}" data-updated="${esc(row.updatedAt)}"><div class="row"><a class="id-pill" href="/story/${row.id}">#${row.id}</a><span class="ellipsis" title="${esc(row.text)}">${esc(row.text)}</span><span class="grow"></span>${row.unblocks ? `<span class="faint">unblocks ${row.unblocks}</span>` : ""}<a class="button" data-open-story href="/story/${row.id}">${row.kind === "look" ? "Look" : "Open"}</a>${["question", "blocker"].includes(row.kind) ? '<button data-answer>Answer</button>' : ""}</div>${["question", "blocker"].includes(row.kind) ? `<form class="inline-box" data-answer-form="${row.id}" data-expect="${esc(row.updatedAt)}" hidden><textarea name="text" placeholder="Your answer" maxlength="2000" required></textarea><button class="primary">Send <kbd>Ctrl Enter</kbd></button><button type="button" data-inline-cancel>Cancel</button></form>` : ""}</div>`).join("") || (sweep ? "" : '<p class="empty">Nothing waits on you</p>')}</section>`);
const columnsOf = (registry) => registry.stages.filter((stage) => !["inbox", "tests", "done", "hold"].includes(stage.id) && !(stage.extension && stage.after === "merge")).map((stage) => ({ ...stage, label: LABELS[stage.id] || stage.label }));
/** The head part; `bare` (the Checks page, #238) draws it without the filter row as its own part `head-bare` */
function boardHead(state, registry, query = {}, bare = false) {
  const columns = columnsOf(registry), needs = needsYou(state.list.items), id = bare ? "head-bare" : "head";
  return part(id, headContent(state, columns, query, (item) => columnOf(item, registry.stages, state.kinds), needs, !bare, registry)).replace(`data-part="${id}"`, `data-part="${id}" data-needs-n="${needs.length}"`);
}
/** Draw once per render. Membership signatures keep part 2's column events independent of card edits. */
function boardParts(state, registry, search = state.query) {
  const columns = columnsOf(registry), query = queryOf(search, state, columns);
  const needs = needsYou(state.list.items), needIds = new Set(needs.map((row) => row.id));
  const predicate = (item) => matches(item, state, query, needIds);
  const where = (item) => columnOf(item, registry.stages, state.kinds);
  const selected = state.list.items.filter((item) => item.level !== "main" && predicate(item)).sort(order);
  const active = selected.filter((item) => columns.some((stage) => where(item) === stage.id) && (!query.col || where(item) === query.col));
  const context = cardContext(state);
  const draw = (item, flat = query.group === "off") => card(item, context, { flat, needs: needIds.has(item.id) });
  // The parent chip shows wherever no lane names the main story (#222): Flat, On hold, After merge
  const inLane = (item) => query.group !== "off" && columns.some((stage) => where(item) === stage.id);
  const parts = Object.fromEntries(state.list.items.filter((item) => item.level !== "main").map((item) => [`card-${item.id}`, draw(item, !inLane(item))])), members = {};
  // Flat main cards (#222): drawn in Flat only, but always their own part and in their column's members
  const mains = mainCards(state.list.items, (child) => predicate(child) && (!query.col || where(child) === query.col)).filter((one) => !query.col || one.column === query.col);
  for (const { main, column } of mains) parts[`card-${main.id}`] = part(`card-${main.id}`, mainCard(main, column, context));
  for (const stage of columns) {
    const cards = active.filter((item) => where(item) === stage.id), heads = mains.filter((one) => one.column === stage.id).map((one) => one.main);
    parts[`col-${stage.id}`] = part(`col-${stage.id}`, `<section class="col" data-col="${esc(stage.id)}" data-column="${esc(stage.id)}">${query.group === "off" ? heads.map((main) => parts[`card-${main.id}`]).join("") : ""}${cards.map((item) => parts[`card-${item.id}`]).join("")}</section>`);
    members[`col-${stage.id}`] = [...heads, ...cards].map((item) => item.id);
  }
  // Extension columns keep their event membership even when drawn in After merge.
  for (const stage of registry.stages.filter((one) => one.extension)) {
    const cards = selected.filter((item) => where(item) === stage.id);
    members[`col-${stage.id}`] = cards.map((item) => item.id);
    parts[`col-${stage.id}`] ||= part(`col-${stage.id}`, cards.map((item) => draw(item, true)).join(""));
  }
  const hold = selected.filter((item) => item.stage === "hold");
  parts["col-hold"] = part("col-hold", `<details class="hold-line"${query.col === "hold" ? " open" : ""}><summary>On hold · <a href="${require("./filters").href(query, "col", "hold")}">${hold.length}</a></summary>${hold.map((item) => draw(item, true)).join("")}</details>`);
  members["col-hold"] = hold.map((item) => item.id);
  members["col-inbox"] = state.list.items.filter((item) => item.stage === "inbox").map((item) => item.id);
  parts["col-inbox"] = part("col-inbox", "");
  parts.head = boardHead(state, registry, query);
  parts["head-bare"] = boardHead(state, registry, {}, true);
  parts["needs-you"] = needsBlock(needs.filter((row) => predicate(state.list.items.find((item) => item.id === row.id))), query, require("./sweep").sweepRow(state));
  parts.running = part("running", runningBlock(state, registry));
  parts.inbox = inboxBlock(state, query);
  parts.colheads = columnHeads(state, query, columns, active, where);
  parts.lanes = lanesBlock(state, query, columns, active, where, draw, predicate);
  members.lanes = state.list.items.map((item) => item.level === "main" ? [item.id, item.title, item.order, item.stage] : [item.id, item.parent, where(item), item.resolution?.kind]);
  parts["after-merge"] = afterMerge(state, query, selected, registry.stages.filter((stage) => stage.extension && stage.after === "merge"), where, context, draw);
  return { parts, members, query, columns };
}
function boardPage(state, registry) {
  const { parts, query, columns } = boardParts(state, registry);
  return `<div class="board-page" style="--board-grid:${columns.map((stage) => parts[`col-${stage.id}`].includes('data-story=') ? 'minmax(170px,1fr)' : '34px').join(' ')}">${parts.head}${parts["needs-you"]}${parts.running}${parts.inbox}${parts.colheads}${query.group === "off" ? `<div class="board">${columns.map((stage) => parts[`col-${stage.id}`]).join("")}</div>` : parts.lanes}${parts["after-merge"]}${parts["col-hold"]}</div>`;
}

module.exports = { boardPage, boardParts, boardHead, needsYou, columnOf, card, needsBlock };
