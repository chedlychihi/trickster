// The page header (docs/specs/dashboard-plan.md "Board (part 2)"; target dashboard-plan-1.png): left the title and the
// open / done counts (part `top-live`, refreshed live); right the stale-version pill (only when this dashboard is older
// than main's pin), the connection's words (only when lost), the needs-you pill with its popover (part `top-needs`),
// the search box (opens the palette), + Idea and the connection dot. Every text escaped.
// Tests: test/dashboard/header-sidebar.test.js, test/board-redesign.test.js, test/what-changed.test.js.
const { esc, icon, part } = require("./html");
const { partName } = require("./board-truth");
const { agentOf } = require("./board-card");
const { sweepRow } = require("./sweep");
const stale = require("../lib/stale");
const { dot, idPill, pill, button, menu, section, row, raw } = require("./ui");

const VERBS = { question: "Answer", blocker: "Resolve", look: "Look", merge: "Merge" };

/** "85 open · 150 done": the stories (never a main story) */
function liveZone(state) {
  const stories = state.list.items.filter((item) => item.level !== "main");
  const done = stories.filter((item) => item.stage === "done").length;
  return part("top-live", `<span class="muted" data-head-counts>${stories.length - done} open · ${done} done</span>`);
}

/** The bell's rows: the status file's Needs-you list (status-band.js statusData, the Status band's own source), in the popover's shape */
const KINDS = { needs: "question", merge: "merge", look: "look" };
function needsOf(state) {
  let needs;
  try { needs = require("./status-band").statusData(state).needs; } catch { return []; } // the status model is unreadable: the bell shows nothing waiting
  return needs.filter((need, i) => needs.findIndex((o) => o.story === need.story) === i).map((need) => // one row a story, as the pill counts (the Status band keeps a story's second row)
     ({ id: need.story, kind: KINDS[need.source] || "blocker", text: String(need.text).replace(/^.*?: /, "") }));
}

/** The needs-you pill and its popover: one row per need (id, title, why) with one filled verb */
const GROUPS = [["look", "Your look"], ["merge", "Merge"], ["question", "Questions"], ["blocker", "Blockers"]];
function needsZone(state, needs) {
  const rowOf = (need) => {
    const item = state.list.items.find((one) => one.id === need.id);
    // the story's state: its question, "Your look", or in Merge "fix round" while an agent works on it, else "waiting merge" (#355)
    const why = ["question", "blocker"].includes(need.kind) ? need.text : need.kind === "look" ? "Your look" : item && agentOf(item, state) ? "fix round" : "waiting merge";
    const name = (item && partName(item, state.list.items)) || item?.title;
    return row({ look: "two", data: { "data-need": need.id, "data-kind": need.kind },
      lead: raw(idPill({ id: need.id, stage: item?.stage, href: `/story/${need.id}`, shape: "tag" })),
      text: raw(`<b class="ellipsis" title="${esc(item?.title)}">${esc(name)}</b>`), sub: raw(`<span data-need-state>${esc(why)}</span>`),
      actions: raw(`<a class="button primary" href="/story/${need.id}">${VERBS[need.kind] || "Open"}</a>`) });
  };
  const groups = GROUPS.map(([kind, label]) => [kind, label, needs.filter((row) => row.kind === kind)]).filter(([, , rows]) => rows.length)
    .map(([kind, label, rows]) => `<section class="need-group" data-need-group="${kind}"><h4>${label} · ${rows.length}</h4>${rows.map(rowOf).join("")}</section>`).join("");
  const title = needs.length ? `<p class="need-title" data-needs-title>${needs.length} ${needs.length === 1 ? "story waits" : "stories wait"} on you</p>` : "";
  const label = needs.length ? `${needs.length} need you` : "Nothing needs you";
  const summary = `<span class="needs-pill${needs.length ? " on" : ""}" data-needs-pill>${icon("bell", 14)}${pill({ text: label, status: "faint" })}</span>`;
  return part("top-needs", menu({ look: "pop", summary, body: `<div data-needs-pop>${title}${groups || section({ empty: "Nothing waits on you" })}${sweepRow(state)}</div>` }));
}

/** The amber pill when this dashboard is older than the version main pins, else "" */
function stalePill(state) {
  const pin = stale.mainPin(state.root);
  return stale.older(stale.VERSION, pin) ? `<span class="stale-pill" data-stale title="Restart it to run main's version">${pill({ text: `dashboard ${stale.VERSION} · main pins ${pin} · ${stale.dashboardFix}`, status: "amber" })}</span>` : "";
}

/** The whole header; needs: board.js needsYou rows */
function topBar(state, title, needs) {
  return `<header class="top" data-head><div class="zone" data-zone="left"><h1>${esc(title)}</h1>${state ? liveZone(state) : ""}</div>`
    + `<div class="zone" data-zone="right">${state ? stalePill(state) : ""}<span class="lost">${icon("x", 13)}<span data-live data-state="off" role="status"></span></span>${state ? needsZone(state, needs) : ""}`
    + `<button type="button" data-refresh hidden>changed: refresh</button><button type="button" class="search-box" data-palette-open aria-label="Search stories" aria-keyshortcuts="/ Control+K">${icon("search", 14)}<span>Search stories</span> <kbd>/</kbd></button>`
    + `${button({ label: "Idea", icon: "plus", kind: "primary", data: { "data-idea-open": "" } })}<span class="connection" data-connection>${dot({ status: "faint", title: "Connection" })}</span></div></header>`;
}

module.exports = { topBar, liveZone, needsZone, needsOf };
