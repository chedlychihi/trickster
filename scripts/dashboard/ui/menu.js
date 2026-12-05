// The menu component (#406 part 6): a <details> that opens a panel. look `menu` (a button-like list) or `pop` (the needs-you popover).
// `summary` and `body` are HTML the caller built from escaped parts; an unknown look draws the menu look and never reaches the markup.
const { dataAttrs } = require("./data-attrs");

const LOOKS = Object.freeze({ menu: 1, pop: 1 });

function menu({ summary, body, look, data } = {}) {
  const known = typeof look === "string" && Object.hasOwn(LOOKS, look) ? look : "menu";
  return `<details data-ui="menu" data-look="${known}"${dataAttrs(data, true)}><summary>${summary ?? ""}</summary>${body ?? ""}</details>`;
}

module.exports = { menu, LOOKS };
