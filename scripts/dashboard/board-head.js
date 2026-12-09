// The stage counts strip of the pages beside the Board ("Inbox 5 · Todo 57 · …": a cell filters with ?stage=, Inbox goes
// to the Board's Inbox column, a zero cell is dimmed, Look and Merge carry the owner mark), and the Board's filter row: All / Mine / Codex,
// the set filters as chips with "+ Filter", the Hand-off and the Plan. The counts are never filtered.
// Tests: test/board-redesign.test.js.
const { esc, icon } = require("./html");
const { menu, row, raw } = require("./ui");
const { href, mainsOf, mainOf } = require("./filters");
const { inboxOf } = require("./inbox");
const { openFor } = require("../story/mains");
const { storyEstimate } = require("../story/estimates");
const planner = require("../story/planner");
const { stageGlyph } = require("./stages");

/** The batch's open path stories, with what an estimate needs */
function planPath(state) {
  const { list } = state;
  const ctx = { facts: state.facts, clone: state.store.clone(), kindOf: (id) => list.items.find((item) => item.id === id)?.kind || null, now: state.now };
  const path = (list.batch?.ids || []).map((id) => list.items.find((item) => item.id === id)).filter((item) => item && planner.isOpen(item));
  return { path, ctx };
}

/** In flight's first row: the batch's goal and its next 3 open stories (name and estimate on hover) */
function goalRow(state) {
  const batch = state.list.batch, { path, ctx } = planPath(state);
  const next = path.slice(0, 3).map((item) => `<a data-goal-next href="/story/${item.id}" title="${esc(planner.shortName(item.title))} · ${storyEstimate(item, ctx).total} min">#${item.id}</a>`).join("");
  return row({ data: { "data-goal-row": "" }, lead: raw(`${icon("bulb", 14)}<b class="goal-label">Goal</b>`),
    text: raw(`<span data-goal>${batch ? esc(batch.goal || batch.name) : "No goal set"}</span>`), actions: next ? raw(`<span class="muted">Next:</span>${next}`) : "" });
}

/** The Plan (docs/specs/planner.md "Shows in"): the batch's goal, its next 3 open stories, the lanes, the parked count; one <p> (board.css pops it up) */
function planHtml(state) {
  const { list } = state, batch = list.batch;
  if (!batch?.ids?.length) return "<p>No plan yet: say replan</p>";
  const { path, ctx } = planPath(state);
  const lanes = planner.parallelNow(path, list, state.facts, planner.SLOTS, ctx.clone);
  const named = (id) => (id === null ? "none" : `#${id}`);
  return `<p>Goal: ${esc(batch.goal || batch.name)}<br>${path.slice(0, 3).map((item) => { const estimated = storyEstimate(item, ctx); return `#${item.id} ${esc(planner.shortName(item.title))} · ${estimated.total} min${estimated.few ? " · few runs" : ""}`; }).join("<br>")}`
    + `<br>Parallel now: you ${named(lanes.you)} · agents ${lanes.agents.map(named).join(", ") || "none"} · test-writer ${named(lanes.testWriter)}<br>${planner.offPath(list, path).length} parked</p>`;
}

/** Each stage's count: Inbox (snoozed left out), then the board's columns → [{ id, label, n }] */
function stageCounts(state, columns, where) {
  return [{ id: "inbox", label: "Inbox", n: inboxOf(state).n },
    ...columns.map((stage) => ({ id: stage.id, label: stage.label, n: state.list.items.filter((item) => item.level !== "main" && where(item) === stage.id).length }))];
}

/** Equal labelled cells "Todo 58" (#355): a zero one dimmed, Look and Merge with a count marked for the owner */
function stageCells(stages, query) {
  const legend = stages.map((one) => {
    const body = `${stageGlyph(one.id)}<span>${esc(one.label)}</span><b>${one.n}</b>`, flags = `${one.n ? "" : " data-zero"}${one.n && ["look", "merge"].includes(one.id) ? " data-you" : ""}`;
    const muted = one.n ? "" : " muted";
    return one.id === "inbox" ? `<a class="legend-item${muted}" data-legend="inbox" data-inbox-open href="/#inbox"${flags}>${body}</a>`
      : `<a class="legend-item${muted}" data-legend="${esc(one.id)}" href="${href(query, "stage", query.stage === one.id ? null : one.id)}"${query.stage === one.id ? ' aria-current="true"' : ""}${flags}>${body}</a>`;
  }).join("");
  return `<nav class="legend stage-cells">${legend}</nav>`;
}

function filterRow(state, query) {
  const items = state.list.items, mains = mainsOf(items);
  const link = (key, value, label, extra = "") => `<a href="${href(query, key, value)}"${extra}>${label}</a>`;
  const who = `<span class="seg">${[[null, "All"], ["mine", "Mine"], ["codex", "Codex"]].map(([value, label]) => link("who", value, label, ` aria-pressed="${(query.who || null) === value}"`)).join("")}</span>`;
  const main = mains.find((one) => String(one.id) === query.main);
  const chips = [query.main ? ["main", `Main story: ${main ? esc(main.title) : "none"}`] : null, query.milestone ? ["milestone", `Milestone: ${esc(query.milestone)}`] : null,
    query.stage ? ["stage", `Stage: ${esc(query.stage)}`] : null, query.needs ? ["needs", "Needs you"] : null].filter(Boolean)
    .map(([key, label]) => `<a class="chip filter-chip" href="${href(query, key, null)}" title="Clear">${label} ✕</a>`).join("");
  const milestones = [...new Set(items.map((item) => item.milestone).filter(Boolean))].sort();
  const add = `<details class="menu add" data-add-filter><summary>+ Filter <kbd>F</kbd></summary><nav data-main-filter>${mains.map((one) => link("main", one.id, `#${one.id} ${esc(one.title)} <span class="muted">${openFor(state.list, one.id).length} open</span>`)).join("")}${link("main", "none", `No main story <span class="muted">${items.filter((one) => one.level !== "main" && !mainOf(one, items) && !["done", "inbox", "hold"].includes(one.stage)).length}</span>`)}</nav>`
    + `${milestones.length ? `<nav data-milestone-filter>${milestones.map((name) => link("milestone", name, `Milestone ${esc(name)}`)).join("")}</nav>` : ""}</details>`;
  const session = state.session || {};
  return `<div class="filter-row" data-filters>${who}${chips}${add}<span class="grow"></span><span class="muted">${items.filter((one) => one.level !== "main" && !["done", "inbox", "hold"].includes(one.stage)).length} open</span>${menu({ summary: "Hand-off", data: { "data-session": "" }, body: `<p>${esc(session.text || "No hand-off yet")}</p>` })}${menu({ summary: "Plan", data: { "data-plan": "" }, body: planHtml(state) })}</div>`;
}

/** The stage cells (the filter row is its own part, under the Board's In flight band) */
function headContent(state, columns, query, where) {
  return stageCells(stageCounts(state, columns, where), query);
}

module.exports = { headContent, filterRow, stageCounts, planHtml, goalRow };
