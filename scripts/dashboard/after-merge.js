// After merge: the extension stages after merge, each a column (Done is the Board's Done panel, rail.js).
const { esc, part } = require("./html");
const { fold } = require("./ui");
function afterMerge(state, query, items, columns, where, context, card) {
  if (!columns.length) return part("after-merge", "");
  const lanes = columns.map((stage) => ({ label: stage.label, stories: items.filter((item) => where(item) === stage.id) }));
  const body = `<div class="after-lanes">${lanes.map((lane) => `<section><h3>${esc(lane.label)}</h3>${lane.stories.map(card).join("")}</section>`).join("")}</div>`;
  return part("after-merge", `<section class="after-merge">${fold({ summary: "<b>After merge</b>", count: lanes.reduce((n, lane) => n + lane.stories.length, 0), open: true, body, data: { "data-fold-key": "after-merge" } })}</section>`);
}
module.exports = { afterMerge };
