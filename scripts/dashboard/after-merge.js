// After merge: the extension stages after merge, each a column (Done is the Board's Done fold since #342, rail.js).
const { esc, part } = require("./html");
const dayLabel = (at) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
function afterMerge(state, query, items, columns, where, context, card) {
  if (!columns.length) return part("after-merge", "");
  return part("after-merge", `<section class="after-merge"><div class="row"><h2>After merge</h2></div><div class="after-lanes">${columns.map((stage) => `<section><h3>${esc(stage.label)}</h3>${items.filter((item) => where(item) === stage.id).map((item) => card(item, true)).join("")}</section>`).join("")}</div></section>`);
}
module.exports = { afterMerge, dayLabel };
