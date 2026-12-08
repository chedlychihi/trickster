// The page header in three zones (docs/specs/board-redesign.md "Board", header; target final-board-1440x900.png): left
// the title with project · branch; middle the quiet Inbox button, the live facts and a red "N lane red" pill only when a
// lane is red (part `top-live`, refreshed live); right the stale-version pill (only when this dashboard is older than
// main's pin), the needs-you pill with its popover (part `top-needs`), the live state and + Idea. The middle zone also
// holds the "Last run: #id title · result · age →" line to Runs (#342 fix round). Every text escaped.
// Tests: test/board-redesign.test.js, test/what-changed.test.js.
const { esc, icon, plural, ago, shortTitle, part } = require("./html");
const { isRunning, resultOf, nameOf } = require("./run-rows");
const { inboxOf } = require("./inbox");
const { partName } = require("./board-truth");
const { agentOf } = require("./board-card");
const { sweepRow } = require("./sweep");
const stale = require("../lib/stale");
const { dot, idPill, pill, button, menu, section, row, raw } = require("./ui");

/** The checkout's branch from .git/HEAD (no git spawn per render); a worktree or detached HEAD: the base branch */
function branchOf(state) {
  try { return /^ref: refs\/heads\/(.+)$/m.exec(require("node:fs").readFileSync(require("node:path").join(state.root, ".git", "HEAD"), "utf8"))[1].trim(); } catch { return state.config.branches?.base || ""; }
}

const VERBS = { question: "Answer", blocker: "Resolve", look: "Look", merge: "Merge" };

/** "Last run: #329 Watch and learn · unit failed · 16 min ago →": the newest finished run, a link to Runs; "" without one */
function lastRun(state) {
  const run = state.checks.find((one) => !isRunning(one, state.now));
  if (!run) return "";
  const item = state.list.items.find((one) => one.id === run.story), result = resultOf(run, state.now);
  const red = run.lanes.find((lane) => lane.status === "red")?.name;
  const status = { failed: "red", passed: "green" }[result] || "faint";
  return row({ href: "/runs", data: { "data-last-run": "" }, lead: "Last run:", text: raw(`<b class="ellipsis">${item ? `#${item.id} ${esc(shortTitle(item.title))}` : esc(run.branch || nameOf(run))}</b>`),
    meta: raw(`<span data-last-result>${pill({ text: result === "failed" && red ? `${red} failed` : result, status })}</span><span>${esc(ago(run.at, state.now))} →</span>`) });
}

/** The middle zone: Inbox N · Triage (i), "N agents · N checks running", the Last run line, "N lane red" */
function liveZone(state) {
  const running = state.checks.filter((run) => isRunning(run, state.now)).length;
  const red = state.checks[0]?.lanes.filter((lane) => lane.status === "red").length || 0;
  return part("top-live", `<button type="button" class="quiet" data-inbox-open>Inbox ${inboxOf(state).n} · Triage <kbd>i</kbd></button>`
    + `<span class="muted" data-live-facts>${plural(state.agents.length, "agent")} · ${plural(running, "check")} running</span>${lastRun(state)}`
    + (red ? `<a href="/checks">${pill({ text: `${plural(red, "lane")} red`, status: "red" })}</a>` : ""));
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
  const label = needs.length ? `● ${needs.length} need you` : "Nothing needs you";
  const summary = `<span class="needs-pill${needs.length ? " on" : ""}" data-needs-pill>${pill({ text: label, status: "faint" })} ${icon("down", 12)}</span>`;
  return part("top-needs", menu({ look: "pop", summary, body: `<div data-needs-pop>${title}${groups || section({ empty: "Nothing waits on you" })}${sweepRow(state)}</div>` }));
}

/** The amber pill when this dashboard is older than the version main pins, else "" */
function stalePill(state) {
  const pin = stale.mainPin(state.root);
  return stale.older(stale.VERSION, pin) ? `<span class="stale-pill" data-stale title="Restart it to run main's version">${pill({ text: `dashboard ${stale.VERSION} · main pins ${pin} · ${stale.dashboardFix}`, status: "amber" })}</span>` : "";
}

/** The whole header; needs: board.js needsYou rows */
function topBar(state, title, needs, owner = "") {
  const project = state?.config.project?.name || "this project";
  const branch = state ? branchOf(state) : "";
  return `<header class="top" data-head><div class="zone" data-zone="left"><h1>${esc(title)}</h1><span class="muted" data-owner title="${esc(owner)}">${esc(project)}${branch ? ` · ${esc(branch)}` : ""}</span></div>`
    + `<div class="zone mid" data-zone="middle">${state ? liveZone(state) : ""}</div>`
    + `<div class="zone right" data-zone="right">${state ? stalePill(state) + needsZone(state, needs) : ""}<button type="button" data-refresh hidden>changed: refresh</button><span class="connection">${dot({ status: "faint", title: "Connection" })}<span class="live" data-live data-state="off">reconnecting</span></span>${button({ label: "Idea", icon: "plus", kind: "primary", data: { "data-idea-open": "" } })}</div></header>`;
}

module.exports = { topBar, liveZone, needsZone };
