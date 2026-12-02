// The to-do list: the story list as `trickster story list` groups it (Needs you, Agents working, Next ranked, Waiting
// merge, On hold, then Inbox and the latest Done), with the + Idea box.
// Tests: test/phase6-dashboard.test.js.
const { statesOf } = require("../story/stages");
const { esc } = require("./html");
const { card } = require("./board");
const { cardContext } = require("./board-card");
const { oldDone } = require("../story/moves");

const group = (id, label, items, context) => (items.length ? `<section class="card group" data-group="${esc(id)}"><h2>${esc(label)} <span class="faint">${items.length}</span></h2><div class="cards">${items.map((item) => `${item.rank ? `<span class="rank">${item.rank}.</span>` : ""}${card(item, context)}`).join("")}</div></section>` : "");

/** The to-do list page */
function todoPage(state) {
  const open = state.list.items.filter((item) => item.stage !== "done");
  const done = state.list.items.filter((item) => item.stage === "done" && !oldDone(item, state.config, state.now)).sort((a, b) => Date.parse(b.doneAt || 0) - Date.parse(a.doneAt || 0)).slice(0, 20);
  const context = cardContext(state, { components: false });
  const form = '<form class="card idea-form" data-idea-form><textarea name="text" rows="2" required placeholder="A new idea: the first line is its title"></textarea><button class="primary">Add to Inbox</button>' + (state.list.batch ? '<small class="faint">kept for after the batch</small>' : "") + '</form>';
  return `${form}${statesOf(open).map((one) => group(one.id, one.label, one.items, context)).join("")}${group("inbox", "Inbox", open.filter((item) => item.stage === "inbox"), context)}${group("done", "Done", done, context)}`
    + `${state.list.foreign?.length ? `<section class="card" data-group="foreign"><h2>Other clone</h2><ul>${state.list.foreign.map((one) => `<li>${esc(one.ref)} ${esc(one.title)}${one.pr ? ` · PR #${esc(one.pr)}` : ""}</li>`).join("")}</ul></section>` : ""}`;
}

module.exports = { todoPage };
