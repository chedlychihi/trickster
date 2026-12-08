// The Board (docs/specs/board-redesign.md "Board", board-redesign-part2.md; targets: the story pictures on #342): the head part (stage
// cells, filters, Display), the In flight band (runs and agents), then the board over the full width (Flat by default: a column per stage, slim
// boxes for empty ones; By main story with ?group=main: the lanes with their label column), Waiting first use (only with a story),
// Done, On hold, After merge and the Inbox drawer. The goal rail (the sidebar of the Board, goal.js) is drawn by shell.js.
// The header (three zones, the needs-you popover) is the shell's (topbar.js). Every story text is escaped.
// Tests: test/board-redesign*.test.js, test/phase6-dashboard.test.js.
const { esc, part } = require("./html");
const { idPill } = require("./ui");
const { waitingIn } = require("./registry");
const { mergedByPr } = require("./board-truth");
const { heldByTrain } = require("./run-rows");
const { drawCard, cardContext } = require("./board-card");
const { queryOf, matches, order, href } = require("./filters");
const { headContent, filterRow } = require("./board-head");
const { columnHeads, lanesBlock } = require("./lanes");
const { inboxBlock, inboxStub, inboxOf } = require("./inbox");
const { afterMerge } = require("./after-merge");
const { bandPart } = require("./band");
const { flatBoard, stageTabs } = require("./board-cols");
const { firstUsePanel, doneFold } = require("./rail");
const { goalBlock } = require("./goal");
const LABELS = { todo: "Next", building: "Build", merge: "Merge" };
const COLUMN = { tests: "spec" };
// prs: the open-PR read; a story in Spec, Build or Checks whose PR is open is drawn in Merge (board-truth.js)
const columnOf = (item, stages, kinds = new Map(), prs = null) => waitingIn(item, stages, kinds.get(item.id))?.id || (item.stage === "hold" ? null : mergedByPr(item, prs) ? "merge" : COLUMN[item.stage] || item.stage);

/** Needs text wins over look and merge (a story in Merge by its open PR is a merge row); dependent stories give the unblock priority. */
function needsYou(items, prs = null, state = null) {
  // a story whose PR a running merge train holds does not wait on the owner (#363)
  return items.filter((item) => item.level !== "main" && !(state && heldByTrain(item, state)) && !["done", "inbox", "hold"].includes(item.stage) && (item.needs || ["look", "merge"].includes(item.stage) || mergedByPr(item, prs)))
    .map((item) => ({ id: item.id, updatedAt: item.updatedAt, kind: item.needs ? (item.needs.startsWith("Blocker:") ? "blocker" : "question") : item.stage === "look" ? "look" : "merge",
      unblocks: items.filter((one) => (one.after || []).some((entry) => entry.id === item.id) && one.stage !== "done").length,
      text: item.needs || (item.stage === "look" ? `Your look: ${item.title}${item.link?.pr ? ` (PR #${item.link.pr})` : ""}` : `Waiting merge: ${item.title}, PR #${item.link?.pr || "?"} green`) }))
    .sort((a, b) => b.unblocks - a.unblocks || a.id - b.id);
}
// sweep: the Sweep row's html (dashboard/sweep.js), first; "" when the sweep has nothing
const needsBlock = (rows, query = {}, sweep = "") => part("needs-you", `<section class="needs-strip" data-needs-you><h2>Needs you · <a data-needs-filter href="${href(query, "needs", "1")}">${rows.length}</a></h2>${sweep}${rows.map((row) => `<div class="need" data-need="${row.id}" data-kind="${esc(row.kind)}" data-unblocks="${row.unblocks}" data-updated="${esc(row.updatedAt)}"><div class="row">${idPill({ id: row.id, href: `/story/${row.id}`, shape: "tag" })}<span class="ellipsis" title="${esc(row.text)}">${esc(row.text)}</span><span class="grow"></span>${row.unblocks ? `<span class="faint">unblocks ${row.unblocks}</span>` : ""}<a class="button" data-open-story href="/story/${row.id}">${row.kind === "look" ? "Look" : "Open"}</a>${["question", "blocker"].includes(row.kind) ? '<button data-answer>Answer</button>' : ""}</div>${["question", "blocker"].includes(row.kind) ? `<form class="inline-box" data-answer-form="${row.id}" data-expect="${esc(row.updatedAt)}" hidden><textarea name="text" placeholder="Your answer" maxlength="2000" required></textarea><button class="primary">Send <kbd>Ctrl Enter</kbd></button><button type="button" data-inline-cancel>Cancel</button></form>` : ""}</div>`).join("") || (sweep ? "" : '<p class="empty">Nothing waits on you</p>')}</section>`);
const card = (item, context, options) => part(`card-${item.id}`, drawCard(item, context, options));
const columnsOf = (registry) => registry.stages.filter((stage) => !["inbox", "tests", "done", "hold"].includes(stage.id) && !(stage.extension && stage.after === "merge")).map((stage) => ({ ...stage, label: LABELS[stage.id] || stage.label }));
/** The head part; `bare` (the Checks page, #238) draws it without the filter row as its own part `head-bare` */
function boardHead(state, registry, query = {}, bare = false) {
  const columns = columnsOf(registry), needs = needsYou(state.list.items, state.prs, state), id = bare ? "head-bare" : "head";
  const html = part(id, headContent(state, columns, query, (item) => columnOf(item, registry.stages, state.kinds, state.prs)));
  return html.replace(`data-part="${id}"`, `data-part="${id}" data-needs-n="${needs.length}"`);
}
/** The goal rail's content, the sidebar of the Board (goal.js; shell.js draws it, part `goal-rail`) */
const goalRailPart = (state, registry) => part("goal-rail", goalBlock(state, (item) => columnOf(item, registry.stages, state.kinds, state.prs)));
/** The Inbox drawer (docs/specs/board-redesign.md "Inbox drawer"): one item at a time, Accept first; board-drawer.js drives it */
const drawer = (state, inbox) => `<aside class="drawer" data-drawer hidden aria-label="Inbox triage"><header class="row"><b>Triage</b><span class="count" data-drawer-pos>1 of ${inboxOf(state).n}</span><span class="grow"></span><span class="muted"><kbd>J</kbd> <kbd>K</kbd> next / previous</span><button type="button" class="ghost" data-drawer-close aria-label="Close">✕</button></header>${inbox}</aside>`;

/** Draw once per render. Membership signatures keep part 2's column events independent of card edits. */
function boardParts(state, registry, search = state.query) {
  const columns = columnsOf(registry), query = queryOf(search, state, columns);
  const needs = needsYou(state.list.items, state.prs, state), needIds = new Set(needs.map((row) => row.id));
  const predicate = (item) => matches(item, state, query, needIds);
  const where = (item) => columnOf(item, registry.stages, state.kinds, state.prs);
  const selected = state.list.items.filter((item) => item.level !== "main" && predicate(item)).sort(order);
  const col = query.col || query.stage;
  const active = selected.filter((item) => columns.some((stage) => where(item) === stage.id) && (!col || where(item) === col));
  const context = cardContext(state);
  const grouped = query.group === "main";
  const draw = (item, flat = !grouped) => card(item, context, { flat, needs: needIds.has(item.id), merge: where(item) === "merge" });
  const inLane = (item) => grouped && columns.some((stage) => where(item) === stage.id);
  const parts = Object.fromEntries(state.list.items.filter((item) => item.level !== "main").map((item) => [`card-${item.id}`, draw(item, !inLane(item))])), members = {};
  const inbox = inboxOf(state), stageOf = (id) => registry.stages.find((stage) => stage.id === id);
  const queued = inbox.rows.filter((item) => item.level !== "main" && predicate(item) && (!col || col === "inbox"));
  const flat = flatBoard(state, columns, active, where, (item) => parts[`card-${item.id}`], {
    inbox: { stage: stageOf("inbox"), cards: queued, stale: queued.filter(inbox.stale).length },
    done: { stage: stageOf("done"), count: selected.filter((item) => where(item) === "done").length } });
  Object.assign(parts, flat.parts);
  for (const stage of columns) members[`col-${stage.id}`] = active.filter((item) => where(item) === stage.id).map((item) => item.id);
  parts["board-cols"] = flat.html;
  members["board-cols"] = flat.members;
  // Extension columns keep their event membership even when drawn in After merge.
  for (const stage of registry.stages.filter((one) => one.extension)) {
    const cards = selected.filter((item) => where(item) === stage.id);
    members[`col-${stage.id}`] = cards.map((item) => item.id);
    parts[`col-${stage.id}`] ||= part(`col-${stage.id}`, cards.map((item) => draw(item, true)).join(""));
  }
  const hold = selected.filter((item) => item.stage === "hold");
  parts["col-hold"] = part("col-hold", `<details class="hold-line"${query.col === "hold" ? " open" : ""}><summary>On hold · <a href="${href(query, "col", "hold")}">${hold.length}</a></summary>${hold.map((item) => draw(item, true)).join("")}</details>`);
  members["col-hold"] = hold.map((item) => item.id);
  members["col-inbox"] = state.list.items.filter((item) => item.stage === "inbox").map((item) => item.id);
  parts.head = boardHead(state, registry, query);
  parts["head-bare"] = boardHead(state, registry, {}, true);
  parts.inflight = bandPart(state);
  parts.filters = part("filters", filterRow(state, query));
  // The first page holds the Inbox rows and the Done cards only when asked (?col=inbox) or loaded on opening; `lazy` draws them whole
  const doneKeep = (item) => predicate(item) && where(item) === "done"; // a story waiting in an extension stage is not Done yet
  const lazy = { inbox: () => inboxBlock(state, { ...query, col: "inbox" }), done: () => doneFold(state, doneKeep) };
  parts.inbox = query.col === "inbox" ? lazy.inbox() : inboxStub(state);
  members.inbox = [inboxOf(state).rows.map((item) => [item.id, item.updatedAt]), inboxOf(state).snoozed];
  members.done = [state.list.items.filter((item) => item.level !== "main" && item.stage === "done" && doneKeep(item)), state.prs];
  parts.colheads = columnHeads(state, query, columns, active, where);
  parts.lanes = lanesBlock(state, query, columns, active, where, draw, predicate);
  members.lanes = state.list.items.map((item) => item.level === "main" ? [item.id, item.title, item.order, item.stage] : [item.id, item.parent, where(item), item.resolution?.kind]);
  parts["first-use"] = firstUsePanel(state);
  parts["goal-rail"] = goalRailPart(state, registry);
  parts.done = doneFold(state, doneKeep, true);
  parts["after-merge"] = afterMerge(state, query, selected, registry.stages.filter((stage) => stage.extension && stage.after === "merge"), where, context, draw);
  const counts = new Map(columns.map((stage) => [stage.id, state.list.items.filter((item) => item.level !== "main" && where(item) === stage.id).length]));
  parts.tabs = stageTabs(columns, counts, query);
  return { parts, members, query, columns, lazy };
}
function boardPage(state, registry, drawn = boardParts(state, registry)) {
  const { parts, query } = drawn;
  const board = query.group === "main" ? `${parts.colheads}${parts.lanes}` : parts["board-cols"];
  return `<div class="board-page" data-board>${parts.head}${parts.inflight}${parts.filters}<div class="board-grid" data-board-grid>${parts.tabs}<div class="board-main">${board}</div></div>`
    + `${parts["first-use"]}${parts.done}${parts["after-merge"]}${parts["col-hold"]}${drawer(state, parts.inbox)}</div>`;
}

module.exports = { boardPage, boardParts, boardHead, goalRailPart, needsYou, columnOf, card, needsBlock };
