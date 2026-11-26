// The to-do list (the story list as `trickster story list` groups it: Needs you, Agents working, Next ranked, Waiting
// merge, On hold, then Inbox and the latest Done, with the + Idea box) and Today (what needs you, the agents at work,
// the last check, what was done today, the session's hand-off and a plan for the next two hours from the estimates).
// Tests: test/phase6-dashboard.test.js.
const { statesOf } = require("../story/stages");
const { plan } = require("../story/estimates");
const { esc, ago, day, plural } = require("./html");
const { card, needsBlock, needsYou } = require("./board");
const { runningRows } = require("./running");
const { cardContext } = require("./board-card");

const group = (id, label, items, context) => (items.length ? `<section class="card group" data-group="${esc(id)}"><h2>${esc(label)} <span class="faint">${items.length}</span></h2><div class="cards">${items.map((item) => `${item.rank ? `<span class="rank">${item.rank}.</span>` : ""}${card(item, context)}`).join("")}</div></section>` : "");

/** The to-do list page */
function todoPage(state) {
  const open = state.list.items.filter((item) => item.stage !== "done");
  const done = state.list.items.filter((item) => item.stage === "done").sort((a, b) => Date.parse(b.doneAt || 0) - Date.parse(a.doneAt || 0)).slice(0, 20);
  const context = cardContext(state);
  const form = '<form class="card idea-form" data-idea-form><textarea name="text" rows="2" required placeholder="A new idea: the first line is its title"></textarea><button class="primary">Add to Inbox</button></form>';
  return `${form}${statesOf(open).map((one) => group(one.id, one.label, one.items, context)).join("")}${group("inbox", "Inbox", open.filter((item) => item.stage === "inbox"), context)}${group("done", "Done", done, context)}`
    + `${state.list.foreign?.length ? `<section class="card" data-group="foreign"><h2>Other clone</h2><ul>${state.list.foreign.map((one) => `<li>${esc(one.ref)} ${esc(one.title)}${one.pr ? ` · PR #${esc(one.pr)}` : ""}</li>`).join("")}</ul></section>` : ""}`;
}

/** The last check's lanes as one line each */
function lastCheck(checks, now) {
  const run = checks[0];
  if (!run) return '<p class="empty">No checks yet.</p>';
  return `<p class="faint">${esc(ago(run.at, now))} · <a href="/runs/${esc(run.id)}">open</a></p><ul>${run.lanes.map((lane) => `<li data-lane="${esc(lane.name)}" data-state="${esc(lane.status)}">${esc(lane.name)} <span class="pill ${esc(lane.status)}">${esc(lane.status)}</span></li>`).join("")}</ul>`;
}

/** Today's page */
function todayPage(state) {
  const { list, now } = state;
  const start = new Date(now).setHours(0, 0, 0, 0);
  const doneToday = list.items.filter((item) => item.stage === "done" && Date.parse(item.doneAt) >= start);
  const next = statesOf(list.items.filter((item) => item.stage !== "done")).find((one) => one.id === "next").items;
  const ahead = plan(next, 120, { facts: state.facts, clone: state.store.clone(), kindOf: (n) => list.items.find((one) => one.id === n)?.kind || null, now });
  const session = state.session?.text ? `<pre>${esc(state.session.text)}</pre><p class="faint">${esc(day(state.session.at))}</p>` : '<p class="empty">No hand-off saved.</p>';
  return `${needsBlock(needsYou(list.items)) || '<section class="card"><h2>Needs you</h2><p class="empty">Nothing waits on you.</p></section>'}`
    + `<div class="grid"><section class="card"><h2>Running now</h2>${runningRows(state.agents, state)}</section><section class="card"><h2>Last check</h2>${lastCheck(state.checks, now)}</section></div>`
    + `<div class="grid"><section class="card"><h2>Done today (${doneToday.length})</h2>${doneToday.map((item) => `<a href="/story/${item.id}">#${item.id} ${esc(item.title)}</a>`).join("<br>") || '<p class="empty">Nothing yet.</p>'}</section>`
    + `<section class="card" data-session><h2>Session hand-off</h2>${session}</section></div>`
    + `<section class="card"><h2>The next 2 hours</h2><pre>${esc(ahead.text)}</pre><p class="faint">${plural(ahead.entries.length, "story", "stories")} fit</p></section>`;
}

module.exports = { todoPage, todayPage };
