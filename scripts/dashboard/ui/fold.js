// The fold component (#406 part 6): a chevron <details>, one look. `summary` and `body` are HTML the caller built from escaped parts; `count` is text.
const { esc } = require("../html");
const { dataAttrs } = require("./data-attrs");

function fold({ summary, count, open, body, data } = {}) {
  const shown = count == null || count === "" ? "" : ` <span class="count">${esc(count)}</span>`;
  return `<details data-ui="fold"${open === true ? " open" : ""}${dataAttrs(data, true)}><summary>${summary ?? ""}${shown}</summary>${body ?? ""}</details>`;
}

module.exports = { fold };
