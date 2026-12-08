// The Inbox stays whole under story filters; col=inbox expands its five-row preview.
const { esc, part } = require("./html");
const { stageGlyph } = require("./stages");
const { mainsOf, href } = require("./filters");
const { inFlight, capOf } = require("../story/mains");
const { pill, chip, button, inlineForm } = require("./ui");
function inboxOf(state) {
  const all = state.list.items.filter((one) => one.stage === "inbox" && one.level !== "main");
  const rows = all.filter((one) => !(one.snoozeUntil && Date.parse(one.snoozeUntil) > state.now) && !(one.snoozeOn && (() => {
    const target = state.list.items.find((item) => item.id === one.snoozeOn);
    return !target || Date.parse(target.touchedAt) <= Date.parse(one.touchedAt);
  })())).sort((a, b) => Date.parse(a.touchedAt) - Date.parse(b.touchedAt) || a.id - b.id);
  const stale = (item) => state.now - Date.parse(item.touchedAt) >= (state.config.stories.staleDays * 86400000);
  return { rows, stale, n: rows.length, snoozed: all.length - rows.length, staleN: rows.filter(stale).length };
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
const inboxHead = ({ n, staleN, snoozed }) => `<div class="row"><h2>${stageGlyph("inbox")} Inbox · ${n}${staleN ? ` ${pill({ text: `${staleN} stale`, status: "amber" })}` : ""}</h2><span class="grow"></span>${snoozed ? `<span class="faint">${snoozed} snoozed</span>` : ""}</div>`;
/** The first page's Inbox: counts and an empty container; the rows come when the drawer opens (assets/live.js loadPart, /api/part/inbox) */
function inboxStub(state) {
  return part("inbox", `<section class="inbox-strip" data-inbox>${inboxHead(inboxOf(state))}<p class="empty" data-lazy-load="inbox">Loading the Inbox…</p></section>`).replace('data-part="inbox"', 'data-part="inbox" data-lazy="inbox"');
}
function inboxBlock(state, query) {
  const { rows, stale, n, snoozed, staleN } = inboxOf(state);
  return part("inbox", `<section class="inbox-strip" data-inbox>${inboxHead({ n, staleN, snoozed })}${rows.slice(0, query.col === "inbox" ? n : 5).map((item) => `<div class="inbox-row" data-inbox-item="${item.id}" data-updated="${esc(item.updatedAt)}"><div class="row"><a class="id-pill" href="/story/${item.id}">${stageGlyph("inbox")} #${item.id}</a><span class="ellipsis">${esc(item.title)}</span><span class="grow"></span>${item.parent ? `<span class="faint">from <a href="/story/${item.parent}">#${item.parent}</a></span>` : ""}<span class="faint">${Math.floor((state.now - Date.parse(item.touchedAt)) / 86400000)} d</span>${stale(item) ? chip({ text: "stale", tone: "amber" }) : ""}${["accept", "duplicate", "decline", "snooze"].map((exit) => button({ label: exit[0].toUpperCase() + exit.slice(1), small: true, kind: exit === "accept" ? "primary" : "plain", data: { "data-triage": exit } })).join("")}</div>${triageForms(item, state)}</div>`).join("") || '<p class="empty">Inbox empty</p>'}${n > 5 && query.col !== "inbox" ? `<a href="${esc(href(query, "col", "inbox"))}">Show all ${n}</a>` : ""}</section>`);
}
module.exports = { inboxOf, inboxBlock, inboxStub, mainOptions };
