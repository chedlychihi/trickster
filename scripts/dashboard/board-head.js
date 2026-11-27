// The pipeline is unfiltered; its links and the menus carry the current allowlisted query.
const { esc, plural } = require("./html");
const { href, mainsOf, mainOf } = require("./filters");
const { inboxOf } = require("./inbox");
const { openFor } = require("../story/mains");
const { isRunning, agentRows } = require("./run-rows");
const { storyEstimate } = require("../story/estimates");
const planner = require("../story/planner");
const { stageColour } = require("./stages");
/** The Plan (docs/specs/planner.md "Shows in"): the batch's goal, its next 3 open stories, the lanes, the parked count; one <p> (board.css pops it up) */
function planHtml(state) {
  const { list } = state, batch = list.batch;
  if (!batch?.ids?.length) return "<p>No plan yet: say replan</p>";
  const ctx = { facts: state.facts, clone: state.store.clone(), kindOf: (id) => list.items.find((item) => item.id === id)?.kind || null, now: state.now };
  const path = batch.ids.map((id) => list.items.find((item) => item.id === id)).filter((item) => item && planner.isOpen(item));
  const lanes = planner.parallelNow(path, list, state.facts, planner.SLOTS, ctx.clone);
  const named = (id) => (id === null ? "none" : `#${id}`);
  return `<p>Goal: ${esc(batch.goal || batch.name)}<br>${path.slice(0, 3).map((item) => { const estimated = storyEstimate(item, ctx); return `#${item.id} ${esc(planner.shortName(item.title))} · ${estimated.total} min${estimated.few ? " · few runs" : ""}`; }).join("<br>")}`
    + `<br>Parallel now: you ${named(lanes.you)} · agents ${lanes.agents.map(named).join(", ") || "none"} · test-writer ${named(lanes.testWriter)}<br>${planner.offPath(list, path).length} parked</p>`;
}
function filters(state, query) {
  const items = state.list.items, mains = mainsOf(items);
  const link = (key, value, label, extra = "") => `<a href="${href(query, key, value)}"${extra}>${label}</a>`;
  const segment = (key, entries) => `<span class="seg"${key === "group" ? " data-group" : ""}>${entries.map(([value, label]) => link(key, value, label, ` aria-pressed="${(query[key] || null) === value}"`)).join("")}</span>`;
  const main = mains.find((one) => String(one.id) === query.main);
  const mainMenu = `<details class="menu" data-main-filter><summary>Main story · ${esc(main?.title || (query.main === "none" ? "No main story" : "all"))}</summary><nav>${link("main", null, "All")}${mains.map((one) => link("main", one.id, `#${one.id} ${esc(one.title)} <span class="faint">${openFor(state.list, one.id).length} open</span>`)).join("")}${link("main", "none", `No main story <span class="faint">${items.filter((one) => one.level !== "main" && !mainOf(one, items) && !["done", "inbox", "hold"].includes(one.stage)).length}</span>`)}</nav></details>`;
  const milestones = [...new Set(items.map((item) => item.milestone).filter(Boolean))].map((name) => {
    const all = items.filter((item) => item.level !== "main" && item.milestone === name), done = all.filter((item) => item.stage === "done").length;
    return { name, done, total: all.length };
  }).sort((a, b) => Number(a.done === a.total) - Number(b.done === b.total) || a.name.localeCompare(b.name));
  const current = milestones.find((one) => one.name === query.milestone);
  const milestoneMenu = milestones.length ? `<details class="menu" data-milestone-filter><summary>${current ? `${esc(current.name)} · ${current.done} of ${current.total} done` : "Milestone · all"}</summary><nav>${link("milestone", null, "All")}${milestones.map((one) => link("milestone", one.name, `${one.done === one.total ? "✓ " : ""}${esc(one.name)} · ${one.done} of ${one.total} done <span class="milestone-bar"><i style="width:${100 * one.done / one.total}%"></i></span>`, one.done === one.total ? ' class="faint"' : "")).join("")}</nav></details>` : "";
  const session = state.session || {};
  return `<div data-filters>${segment("who", [[null, "All"], ["mine", "Mine"], ["codex", "Codex"]])}${mainMenu}${milestoneMenu}${segment("group", [[null, "By main story"], ["off", "Flat"]])}${Object.keys(query).length ? '<a href="/">Clear filters</a>' : ""}<span class="grow"></span><details data-session><summary>Hand-off</summary><p>${esc(session.text || session.handoff || session.status || "No hand-off yet")}</p></details><details data-plan><summary>Plan</summary>${planHtml(state)}</details></div>`;
}
function headContent(state, columns, query, where, needs, withFilters, registry) {
  const inbox = inboxOf(state), running = state.checks.filter((run) => isRunning(run, state.now));
  const red = state.checks[0]?.lanes.filter((lane) => lane.status === "red") || [];
  const pipeline = [{ id: "inbox", label: "Inbox" }, ...columns].map((stage) => {
    const n = stage.id === "inbox" ? inbox.n : state.list.items.filter((item) => item.level !== "main" && where(item) === stage.id).length;
    return `<a data-pipe="${esc(stage.id)}" href="${href(query, "col", stage.id)}" style="--c:${stageColour(stage.id)}"${query.col === stage.id ? ' aria-current="true"' : ""}>${esc(stage.label)} <b>${n}</b>${stage.id === "inbox" && inbox.staleN ? ` <span class="amber">· ${inbox.staleN} stale</span>` : ""}</a>`;
  }).join("");
  return `<div class="head-line"><button data-agents>${plural(state.agents.length, "agent")} working · ${plural(running.length, "check")} running</button><nav data-pipeline>${pipeline}</nav>${needs.length ? `<a data-needs-count href="${href(query, "needs", "1")}">${needs.length} ${needs.length === 1 ? "needs" : "need"} you</a>` : ""}${red.length ? `<a class="pill red" href="/checks">${plural(red.length, "lane")} red</a>` : ""}</div>${withFilters ? filters(state, query) : ""}<dialog data-agents-dialog><h2>Agents working</h2>${agentRows(state, registry) || '<p>No agent at work.</p>'}<form method="dialog"><button>Close</button></form></dialog>`;
}
module.exports = { headContent, filters, planHtml };
