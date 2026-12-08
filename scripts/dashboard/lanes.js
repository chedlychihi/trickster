// Main story swimlanes (Group by main: a label column per lane, board-redesign-part2.md) and column heads share the same column grid and filtered counts.
const { esc, part, plural } = require("./html");
const { stageGlyph } = require("./stages");
const { idPill, chip, gridOf } = require("./ui");
const { mainsOf, mainOf, href } = require("./filters");
const { inFlight, capOf } = require("../story/mains");
const { mainLaneShown } = require("./linked");
const { shortLabel } = require("./board-card");
const { partsOf, trackHtml, needsMarker } = require("./goal");
const HINTS = { todo: "Waiting for its spec, in your order.", spec: "Spec agreed; its failing tests are being written.", building: "Code being written against the tests.",
  checks: "Built; under review and its checks.", look: "Waiting for you to look at what changed.", merge: "Approved; waiting for its merge." };
function columnHeads(state, query, columns, items, where) {
  const grid = gridOf(columns.map((stage) => items.some((item) => where(item) === stage.id)), { min: 170, slim: 34 });
  return part("colheads", `<div class="colheads" data-grid="${grid}"><div class="ch-lead">Main story · parts</div>${columns.map((stage) => {
    const n = items.filter((item) => where(item) === stage.id).length, limit = state.config.dashboard.wip?.[stage.id];
    const hint = state.config.dashboard.stageHints?.[stage.id] || HINTS[stage.id] || stage.label;
    // An empty column folds narrow: glyph and count only, the label in title and aria-label (never vertical text);
    // screen readers get the stage name from the count link's own aria-label
    const label = n ? `title="${esc(hint)}"` : `title="${esc(hint === stage.label ? hint : `${stage.label}: ${hint}`)}" aria-label="${esc(stage.label)}"`;
    const count = limit && n ? `${n}/${limit}` : n;
    return `<div class="ch${!n ? " folded" : ""}" data-column="${esc(stage.id)}" ${label}>${stageGlyph(stage.id)}${n ? `<b>${esc(stage.label)}</b>` : ""}<a data-column-filter aria-label="${esc(stage.label)}: ${count}" href="${href(query, "col", stage.id)}" aria-pressed="${query.col === stage.id}"${limit && n > limit ? ` class="amber" title="Limit ${limit}: finish one before starting another"` : ' class="faint"'}>${count}</a></div>`;
  }).join("")}</div>`);
}
/** The label column of a main story's lane (Group by main, version B): #id, name, the parts track, "N of M merged", the needs marker, its own main and its agents */
function laneLabel(main, state, where, cap) {
  const parts = partsOf(main, state, where), merged = parts.filter((one) => one.state === "merged").length, agents = parts.filter((one) => one.agent).length;
  const parent = mainOf(main, state.list.items), open = inFlight(state.list, main.id).length;
  return `<div class="lane-label" data-lane-label><span class="ll-head">${idPill({ id: main.id, stage: main.stage, shape: "tag" })}<b title="${esc(main.title)}">${esc(shortLabel(main))}</b></span>${trackHtml(parts)}`
    + `<span class="ll-line"><span class="ll-merged">${merged} of ${parts.length} merged</span>${needsMarker(parts)}</span>`
    + `<span class="ll-line">${parent ? `<span class="muted" data-lane-parent>${esc(shortLabel(parent))}</span>` : ""}${agents ? `<span class="muted" data-lane-agents>${plural(agents, "agent")}</span>` : ""}`
    + `${chip({ text: `${open}/${cap} in flight`, tone: open >= cap ? "amber" : "muted", title: open >= cap ? "Full: a new start waits in To do" : null, data: { "data-lane-cap": "" } })}</span></div>`;
}
/** The lane of the stories outside every main story: "No main", its meaning and how many are open */
const noMainLabel = (state) => `<div class="lane-label" data-lane-label><span class="ll-head"><b>No main</b></span><span class="muted">stories outside a main story</span><span class="muted">${state.list.items.filter((item) => item.level !== "main" && !mainOf(item, state.list.items) && !["done", "inbox", "hold"].includes(item.stage)).length} open</span></div>`;
function lanesBlock(state, query, columns, items, where, card, predicate) {
  const all = state.list.items, cap = capOf(state.config, "inFlightPerMain");
  const mains = [...mainsOf(all).filter((main) => mainLaneShown(main, query)), null];
  return part("lanes", mains.map((main) => {
    const id = main?.id || "none", members = items.filter((item) => (mainOf(item, all)?.id || "none") === id);
    const history = all.filter((item) => item.level !== "main" && (mainOf(item, all)?.id || "none") === id && item.stage !== "inbox" && !["moved", "duplicate", "wont-do"].includes(item.resolution?.kind));
    if (!members.length && query.main !== String(main?.id) && (!main || Object.keys(query).some((key) => ["who", "main", "milestone", "needs", "col"].includes(key)) || !history.some(predicate))) return "";
    return `<section class="swimlane" data-lane="${id}">${main ? laneLabel(main, state, where, cap) : noMainLabel(state)}<div class="lane-grid">${columns.map((stage) => `<div class="lane-cell" data-column="${esc(stage.id)}">${members.filter((item) => where(item) === stage.id).map((item) => card(item)).join("")}</div>`).join("")}</div></section>`;
  }).join(""));
}
module.exports = { columnHeads, lanesBlock, HINTS };
