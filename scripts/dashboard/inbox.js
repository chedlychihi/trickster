// The Inbox: what is queued and what is snoozed, and the triage of one Inbox story in its panel (keep-list row 9).
const { esc } = require("./html");
const { mainsOf } = require("./filters");
const { inFlight, capOf } = require("../story/mains");
const { button, inlineForm } = require("./ui");
function inboxOf(state) {
  const all = state.list.items.filter((one) => one.stage === "inbox" && one.level !== "main");
  const rows = all.filter((one) => !(one.snoozeUntil && Date.parse(one.snoozeUntil) > state.now) && !(one.snoozeOn && (() => {
    const target = state.list.items.find((item) => item.id === one.snoozeOn);
    return !target || Date.parse(target.touchedAt) <= Date.parse(one.touchedAt);
  })())).sort((a, b) => Date.parse(a.touchedAt) - Date.parse(b.touchedAt) || a.id - b.id);
  const stale = (item) => state.now - Date.parse(item.touchedAt) >= (state.config.stories.staleDays * 86400000);
  return { rows, stale, n: rows.length, snoozed: all.filter((one) => !rows.includes(one)) };
}
/** The main-story menu's options (triage, Edit): the stories in flight out of the cap; planned stories are uncapped, so none is disabled */
function mainOptions(state, selected = null) {
  const cap = capOf(state.config, "inFlightPerMain");
  return mainsOf(state.list.items).filter((one) => one.stage !== "done").map((main) => {
    const n = inFlight(state.list, main.id).length;
    return `<option value="${main.id}"${main.id === selected ? " selected" : ""}>#${main.id} ${esc(main.title)} · ${n}/${cap} in flight</option>`;
  }).join("");
}
function triageForms(item, state) {
  const mains = mainOptions(state);
  const tomorrow = new Date(state.now + 86400000).toISOString().slice(0, 10);
  const number = (name, label, extra) => ({ label, name, type: "number", min: 1, ...extra });
  const fields = { accept: [{ label: "Under main story", name: "main", type: "select", options: [["", "Choose"]], optionsHtml: mains }, number("story", "or as a step on #", { placeholder: "story id" })],
    duplicate: [number("to", "Duplicate of #", { required: true })],
    decline: [{ label: "Reason", name: "reason", maxlength: 200, required: true }],
    snooze: [{ label: "Until", name: "until", type: "date", min: tomorrow }, number("on", "or Until #")] };
  return Object.entries(fields).map(([exit, list]) => inlineForm({ fields: list, hidden: true, hint: "Ctrl Enter", data: { "data-triage-form": item.id, "data-exit": exit, "data-expect": item.updatedAt },
    submit: { label: exit === "duplicate" ? "Merge" : exit[0].toUpperCase() + exit.slice(1) }, cancel: { label: "Cancel", data: { "data-inline-cancel": "" } } })).join("");
}
/** An Inbox story's panel: Accept, Duplicate, Decline, Snooze (keys 1, 2, 3, H: board-keys.js) and their hidden forms; "" elsewhere */
function triageBar(item, state) {
  if (item.stage !== "inbox" || item.level === "main") return "";
  const buttons = [["accept", "1"], ["duplicate", "2"], ["decline", "3"], ["snooze", "H"]].map(([exit, keys]) => button({ label: exit[0].toUpperCase() + exit.slice(1), small: true, keys, kind: exit === "accept" ? "primary" : "plain", data: { "data-triage": exit } })).join("");
  return `<div class="triage" data-inbox-item="${item.id}"><b>Inbox triage</b>${buttons}<p class="muted">Accept moves it to Todo</p>${triageForms(item, state)}</div>`;
}
module.exports = { inboxOf, triageBar, mainOptions };
