// The Board (spec "Screens": Board + Running now, story panel): the stories as cards in columns of the workflow's stages
// (Tests shares Spec's column, an extension stage gets its own right after its core stage's, Done shows the last week),
// what needs you on top, the pipeline and Running now strip; the story panel: one story whole with its lifecycle.
// The rules here are pure; every story text is escaped. Tests: test/phase6-dashboard.test.js.
const { esc, day, part } = require("./html");
const { stepper, chips, stepGroups } = require("./lifecycle");
const { waitingIn } = require("./registry");
const { readHandoff } = require("../story/handoffs");
const { storyEstimate } = require("../story/estimates");
const { stageLabel } = require("../story/stages");

const { drawCard, cardContext } = require("./board-card");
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
const needsBlock = (rows, query = {}) => part("needs-you", `<section class="needs-strip" data-needs-you><h2>Needs you · <a data-needs-filter href="${require("./filters").href(query, "needs", "1")}">${rows.length}</a></h2>${rows.map((row) => `<div class="need" data-need="${row.id}" data-kind="${esc(row.kind)}" data-unblocks="${row.unblocks}" data-updated="${esc(row.updatedAt)}"><div class="row"><a class="id-pill" href="/story/${row.id}">#${row.id}</a><span class="ellipsis" title="${esc(row.text)}">${esc(row.text)}</span><span class="grow"></span>${row.unblocks ? `<span class="faint">unblocks ${row.unblocks}</span>` : ""}<a class="button" data-open-story href="/story/${row.id}">${row.kind === "look" ? "Look" : "Open"}</a>${["question", "blocker"].includes(row.kind) ? '<button data-answer>Answer</button>' : ""}</div>${["question", "blocker"].includes(row.kind) ? `<form class="inline-box" data-answer-form="${row.id}" data-expect="${esc(row.updatedAt)}" hidden><textarea name="text" placeholder="Your answer" maxlength="2000" required></textarea><button class="primary">Send <kbd>Ctrl Enter</kbd></button><button type="button" data-inline-cancel>Cancel</button></form>` : ""}</div>`).join("") || '<p class="empty">Nothing waits on you</p>'}</section>`);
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
  const parts = Object.fromEntries(state.list.items.filter((item) => item.level !== "main").map((item) => [`card-${item.id}`, draw(item)])), members = {};
  for (const stage of columns) {
    const cards = active.filter((item) => where(item) === stage.id);
    parts[`col-${stage.id}`] = part(`col-${stage.id}`, `<section class="col" data-col="${esc(stage.id)}" data-column="${esc(stage.id)}">${cards.map((item) => parts[`card-${item.id}`]).join("")}</section>`);
    members[`col-${stage.id}`] = cards.map((item) => item.id);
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
  parts["needs-you"] = needsBlock(needs.filter((row) => predicate(state.list.items.find((item) => item.id === row.id))), query);
  parts.running = part("running", runningBlock(state, registry));
  parts.inbox = inboxBlock(state, query);
  parts.colheads = columnHeads(state, query, columns, active, where);
  parts.lanes = lanesBlock(state, query, columns, active, where, draw, predicate);
  members.lanes = state.list.items.map((item) => item.level === "main" ? [item.id, item.title, item.order] : [item.id, item.parent, where(item), item.resolution?.kind]);
  parts["after-merge"] = afterMerge(state, query, selected, registry.stages.filter((stage) => stage.extension && stage.after === "merge"), where, context, draw);
  return { parts, members, query, columns };
}
function boardPage(state, registry) {
  const { parts, query, columns } = boardParts(state, registry);
  return `<div class="board-page" style="--board-grid:${columns.map((stage) => parts[`col-${stage.id}`].includes('data-story=') ? 'minmax(170px,1fr)' : '34px').join(' ')}">${parts.head}${parts["needs-you"]}${parts.running}${parts.inbox}${parts.colheads}${query.group === "off" ? `<div class="board">${columns.map((stage) => parts[`col-${stage.id}`]).join("")}</div>` : parts.lanes}${parts["after-merge"]}${parts["col-hold"]}</div>`;
}

/** The story panel's page for #id; null when there is no such story */
function storyPage(state, registry, id) {
  const item = state.list.items.find((one) => one.id === id);
  if (!item) return null;
  const waiting = waitingIn(item, registry.stages, state.kinds.get(item.id))?.id || null;
  const handoff = readHandoff(state.store.dir, item.id);
  const estimate = storyEstimate(item, { facts: state.facts, clone: state.store.clone(), kindOf: (n) => state.list.items.find((one) => one.id === n)?.kind || null });
  const log = (item.stageLog || []).map((entry) => `<li>${esc(day(entry.at))} · ${esc(stageLabel(entry.stage))} <span class="faint">(${esc(entry.by || "?")}${entry.why ? `: ${esc(entry.why)}` : ""})</span></li>`).join("");
  const tasks = (item.tasks || []).map((task) => `<li class="${task.done ? "done" : ""}">${task.done ? "✓" : "○"} ${esc(task.text)}</li>`).join("");
  return `<article class="panel" data-panel="${item.id}"><h2>#${item.id} ${esc(item.title)}</h2>${chips(item)}${stepper(item, { stages: registry.stages, waiting })}`
    + `${item.needs ? `<section class="card needs" data-needs-you><h3>Needs you</h3><p>${esc(item.needs)}</p></section>` : ""}`
    + `${item.details ? `<section class="card"><h3>Details</h3><pre>${esc(item.details)}</pre></section>` : ""}`
    + `<section class="card"><h3>Steps</h3>${stepGroups(item, registry.stages)}</section>${tasks ? `<section class="card"><h3>Tasks</h3><ul>${tasks}</ul></section>` : ""}`
    + `${handoff ? `<section class="card" data-handoff><h3>Hand-off</h3><p>${esc(handoff.status)} · ${esc(handoff.branch)} · tests ${esc(handoff.tests)} · ${esc(day(handoff.at))}</p></section>` : ""}`
    + `<section class="card"><h3>Estimate</h3><p>${esc(estimate.total)} min (${esc(estimate.low)}-${esc(estimate.high)})${estimate.few ? ' <span class="faint">few runs: defaults</span>' : ""}</p></section>`
    + `<section class="card" data-stage-log><h3>Stage log</h3><ul>${log}</ul></section>`
    + `<form class="row" data-stage-form="${item.id}" data-expect="${esc(item.updatedAt)}"><label>Move to <select name="stage">${registry.stages.filter((stage) => !stage.extension).map((stage) => `<option value="${esc(stage.id)}"${stage.id === item.stage ? " selected" : ""}>${esc(stage.label)}</option>`).join("")}</select></label><button>Move</button></form></article>`;
}

function storyPanel(state, registry, id) {
  const body = storyPage(state, registry, id);
  return body && part(`panel-${id}`, `<aside class="story-panel" data-story-panel="${id}" aria-label="Story #${id}"><a class="panel-close" href="/" data-panel-close>Close</a>${body}</aside>`);
}

module.exports = { boardPage, boardParts, boardHead, storyPage, storyPanel, needsYou, columnOf, card, needsBlock };
