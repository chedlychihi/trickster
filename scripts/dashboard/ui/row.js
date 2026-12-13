// The row component (#406 part 7): one list line. look `two` (a text line over a sub line: agent, check head, need) or `one`
// (a single line: Done, last run). A slot's string is text and is escaped; markup built from escaped parts goes through raw().
const { esc } = require("../html");
const { dataAttrs } = require("./data-attrs");

const K = require("./kinds.json").row; // the one list of kinds
const set = (names) => Object.freeze(Object.fromEntries(names.map((name) => [name, 1])));
const LOOKS = set(K.looks);
const TONES = set(K.tones);
const RAW = Symbol("raw"); // a symbol: no value read from a JSON file can pose as markup
const raw = (html) => ({ [RAW]: html });
const known = (list, value, fallback) => (typeof value === "string" && Object.hasOwn(list, value) ? value : fallback);

function slot(name, value) {
  const inner = value?.[RAW] ?? (value == null ? "" : esc(value));
  return inner === "" ? "" : `<span data-slot="${name}">${inner}</span>`;
}

function row({ lead, text, sub, meta, actions, tone, look, href, data } = {}) {
  const shape = known(LOOKS, look, "one"), tag = href ? "a" : "div";
  const mid = slot("text", text) + (shape === "two" ? slot("sub", sub) : "");
  return `<${tag} data-ui="row" data-look="${shape}" data-tone="${known(TONES, tone, "neutral")}"${dataAttrs(data, true, /^data-(ui|look|tone)$/)}${href ? ` href="${esc(href)}"` : ""}>`
    + `${slot("lead", lead)}${mid ? `<span data-slot="mid">${mid}</span>` : ""}${slot("meta", meta)}${slot("actions", actions)}</${tag}>`;
}

module.exports = { row, raw, LOOKS, TONES };
