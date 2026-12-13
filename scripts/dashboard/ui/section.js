// The section component (#406 part 6): a titled block. look `rule` (a rule above, small-caps title) or `box` (a framed panel).
// `body` and `actions` are HTML the caller built from escaped parts; title, count and empty are text. No body draws the `empty` line.
const { esc } = require("../html");
const { dataAttrs } = require("./data-attrs");

const set = (names) => Object.freeze(Object.fromEntries(names.map((name) => [name, 1])));
const LOOKS = set(require("./kinds.json").section.looks); // the one list of kinds
const text = (value) => (value == null ? "" : String(value));

function section({ title, count, look, empty, actions, body, data } = {}) {
  const known = typeof look === "string" && Object.hasOwn(LOOKS, look) ? look : "rule";
  const head = text(title) || text(count) || actions ? `<header>${text(title) ? `<h4>${esc(title)}</h4>` : ""}${text(count) ? `<span class="count">${esc(count)}</span>` : ""}${actions ?? ""}</header>` : "";
  const inner = body || (text(empty) ? `<p data-empty>${esc(empty)}</p>` : "");
  return `<section data-ui="section" data-look="${known}"${dataAttrs(data, true)}>${head}${inner}</section>`;
}

module.exports = { section, LOOKS };
