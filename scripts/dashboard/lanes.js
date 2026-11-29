// Main story swimlanes and column heads share the same column grid and filtered counts.
const { esc, part } = require("./html");
const { stageGlyph } = require("./stages");
const { mainsOf, mainOf, href } = require("./filters");
const { inFlight, capOf } = require("../story/mains");
const { barOf, progressOf, mainLaneShown } = require("./linked");
const HINTS = { todo: "Waiting for its spec, in your order.", spec: "Spec agreed; its failing tests are being written.", building: "Code being written against the tests.",
  checks: "Built; under review and its checks.", look: "Waiting for you to look at what changed.", merge: "Approved; waiting for its merge." };
function columnHeads(state, query, columns, items, where) {
  return part("colheads", `<div class="colheads">${columns.map((stage) => {
    const n = items.filter((item) => where(item) === stage.id).length, limit = state.config.dashboard.wip?.[stage.id];
    const hint = state.config.dashboard.stageHints?.[stage.id] || HINTS[stage.id] || stage.label;
    // An empty column folds narrow: glyph and count only, the label in title and aria-label (never vertical text);
    // screen readers get the stage name from the count link's own aria-label
    const label = n ? `title="${esc(hint)}"` : `title="${esc(hint === stage.label ? hint : `${stage.label}: ${hint}`)}" aria-label="${esc(stage.label)}"`;
    const count = limit && n ? `${n}/${limit}` : n;
    return `<div class="ch${!n ? " folded" : ""}" data-column="${esc(stage.id)}" ${label}>${stageGlyph(stage.id)}${n ? `<b>${esc(stage.label)}</b>` : ""}<a data-column-filter aria-label="${esc(stage.label)}: ${count}" href="${href(query, "col", stage.id)}" aria-pressed="${query.col === stage.id}"${limit && n > limit ? ` class="amber" title="Limit ${limit}: finish one before starting another"` : ' class="faint"'}>${count}</a></div>`;
  }).join("")}</div>`);
}
function lanesBlock(state, query, columns, items, where, card, predicate) {
  const all = state.list.items, cap = capOf(state.config, "inFlightPerMain");
  const mains = [...mainsOf(all).filter((main) => mainLaneShown(main, query)), null];
  return part("lanes", mains.map((main) => {
    const id = main?.id || "none", members = items.filter((item) => (mainOf(item, all)?.id || "none") === id);
    const history = all.filter((item) => item.level !== "main" && (mainOf(item, all)?.id || "none") === id && item.stage !== "inbox" && !["moved", "duplicate", "wont-do"].includes(item.resolution?.kind));
    if (!members.length && query.main !== String(main?.id) && (!main || Object.keys(query).some((key) => ["who", "main", "milestone", "needs", "col"].includes(key)) || !history.some(predicate))) return "";
    const { done, total } = progressOf(history), open = main ? inFlight(state.list, main.id).length : 0;
    const bar = barOf(history);
    return `<section class="lane" data-lane="${id}"><details${members.length ? " open" : ""}><summary>${main ? `<span class="faint">#${main.id}</span> <b>${esc(main.title)}</b><span class="lane-bar linked-bar">${bar}</span><span class="linked-count">${done} of ${total} done</span><span class="lane-cap${open >= cap ? " amber" : ""}"${open >= cap ? ' title="Full: a new start waits in To do"' : ""}>${open}/${cap} in flight</span>` : "<b>No main story</b>"}</summary><div class="lane-grid">${columns.map((stage) => `<div class="lane-cell" data-column="${esc(stage.id)}">${members.filter((item) => where(item) === stage.id).map((item) => card(item)).join("")}</div>`).join("")}</div></details></section>`;
  }).join(""));
}
module.exports = { columnHeads, lanesBlock, HINTS };
