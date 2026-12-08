// The goal rail and the parts of a main story (docs/specs/board-redesign-part2.md "Goal rail", "Part states"): each part of a main
// story has a state (merged, fix round, waiting merge, your look, building, next, to do, on hold) and a tone; the rail's box and
// the Group by main label column draw them as a track and a needs-you marker. Pure; every story text is escaped.
// Tests: test/board-truth-rail.test.js, test/dashboard-linked.test.js.
const { esc, icon, plural, shortTitle } = require("./html");
const { mainOf } = require("./filters");
const { childrenOf } = require("../story/links");
const { shownOf, isDone } = require("./linked");
const { shortLabel, agentOf } = require("./board-card");
const { partOf, prListed } = require("./board-truth");
const { elapsed, heldByTrain } = require("./run-rows");
const { idPill, row, raw } = require("./ui");

const TEXT = { "fix-round": "fix round", merging: "merging", "waiting-merge": "waiting merge", "your-look": "your look", building: "building", hold: "on hold" };
const WAITING = ["waiting-merge", "your-look"];

/** The parts of a main story in part order → [{ item, state, tone, agent }]; the first To-do part is "next" (`where`: the Board's column of a story) */
function partsOf(main, state, where) {
  let next = true;
  return shownOf(childrenOf(state.list.items, main.id)).map((item) => {
    const agent = agentOf(item, state), column = where(item);
    let at = "building";
    if (isDone(item)) at = "merged";
    else if (column === "merge") at = heldByTrain(item, state) ? "merging" : agent ? "fix-round" : "waiting-merge";
    else if (column === "look") at = "your-look";
    else if (item.stage === "todo") { at = next ? "next" : "todo"; next = false; }
    else if (!column) at = "hold";
    const tone = { merged: "muted", "waiting-merge": "you", "your-look": agent ? "accent" : "you", next: "dashed", todo: "dashed", hold: "muted", "fix-round": "accent", merging: "accent" }[at] || (agent ? "accent" : "muted");
    return { item, state: at, tone, agent };
  });
}

/** The track: one cell per part in part order, its title "#id title · stage" */
const trackHtml = (parts) => `<span class="parts-track lane-bar" data-parts-track>${parts.map(({ item, state, tone }) => `<i class="stage-${esc(item.stage)}" data-part-state="${state}" data-tone="${tone}" title="${esc(`#${item.id} ${item.title} · ${item.stage}`)}"></i>`).join("")}</span>`;
/** "N need you" for the parts that wait on the owner (never one an agent works on), "" at 0 */
function needsMarker(parts) {
  const n = parts.filter((one) => WAITING.includes(one.state) && !one.agent).length;
  return n ? `<span class="needs-marker" data-needs-marker>${n} ${n === 1 ? "needs" : "need"} you</span>` : "";
}
const nameOf = (one, items) => { const part = partOf(one.item, items); return esc(part ? `Part ${part.n} · ${part.name}` : shortTitle(one.item.title)); };
/** "Part 1–2" for parts with numbers, else "N parts" */
function rangeOf(list, items) {
  const numbers = list.map((one) => partOf(one.item, items)?.n);
  if (numbers.some((n) => !n)) return plural(list.length, "part");
  return `Part ${numbers[0]}${numbers.length > 1 ? `–${numbers.at(-1)}` : ""}`;
}

/** "#id · PR #n (only while open) · agent · time" */
function metaOf(one, state) {
  const since = (state.agents || []).find((agent) => agent.story === one.item.id)?.since;
  const pr = prListed(one.item.link?.pr, state.prs) ? `PR #${esc(one.item.link.pr)}` : "";
  return `<span data-part-meta>${[`#${one.item.id}`, pr, one.agent ? `<b>${esc(one.agent)}</b>` : "", one.agent && since ? elapsed(since, state.now) : ""].filter(Boolean).join(" · ")}</span>`;
}

/** The box of one main story: its head, track and marker, then its lines */
function railBox(main, parts, state) {
  const items = state.list.items, done = parts.filter((one) => one.state === "merged"), live = parts.filter((one) => one.state !== "merged");
  const line = (name, state, { tone, sub, data }) => row({ look: sub ? "two" : "one", tone, data: { "data-rail-line": "", ...data }, text: raw(name), sub: sub ? raw(sub) : "", meta: state });
  const span = (html, attrs = "") => `<span class="ellipsis"${attrs}>${html}</span>`;
  const todo = live.filter((one) => one.state === "todo");
  const lines = [done.length ? line(span(esc(`${rangeOf(done, items)} · ${done.map((one) => partOf(one.item, items)?.name || shortTitle(one.item.title)).join(", ")}`), ' data-rail-merged data-tone="muted"'), "merged", {}) : "",
    ...live.filter((one) => !["todo", "next"].includes(one.state)).map((one) => line(span(nameOf(one, items)), TEXT[one.state] || one.state, { tone: one.tone, sub: metaOf(one, state), data: { "data-rail-part": one.item.id, "data-part-state": one.state } })),
    ...live.filter((one) => one.state === "next").map((one) => line(span(nameOf(one, items)), "next", { tone: "dashed", sub: metaOf(one, state), data: { "data-rail-next": "" } })),
    todo.length ? line(span(`${esc(rangeOf(todo, items))} · to do`), "", { tone: "dashed", data: { "data-rail-todo": "" } }) : ""];
  const needs = needsMarker(parts);
  return `<section class="rail-box${needs ? " needs" : ""}" data-rail-main="${main.id}"><header class="rail-head">${idPill({ id: main.id, stage: main.stage, shape: "tag" })}<b title="${esc(main.title)}">${esc(shortLabel(main))}</b><span class="parts-count" data-parts-count>${done.length}/${parts.length}</span></header>`
    + `<div class="rail-track">${trackHtml(parts)}${needs}</div>${lines.join("")}</section>`;
}

/** The goal block (the batch's goal, "N of M parts merged", counts) and a box per main story with a not-Done sub-story on the goal path */
function goalBlock(state, where) {
  const { list } = state, batch = list.batch, items = list.items;
  const mains = [];
  for (const id of batch?.ids || []) {
    const item = items.find((one) => one.id === id), main = item && item.level !== "main" && !isDone(item) ? mainOf(item, items) : null;
    if (main && !mains.includes(main)) mains.push(main);
  }
  const boxes = mains.map((main) => [main, partsOf(main, state, where)]);
  const all = boxes.flatMap(([, parts]) => parts), open = all.filter((one) => one.state !== "merged");
  const count = (n, text) => `<span data-count="${text[0]}">${n} ${text[1]}</span>`;
  const you = open.filter((one) => WAITING.includes(one.state) && !one.agent).length;
  const states = [count(you, ["you", you === 1 ? "needs you" : "need you"]), count(open.filter((one) => one.agent).length, ["agent", "with an agent"]), count(open.filter((one) => ["next", "todo"].includes(one.state)).length, ["todo", "to do"])];
  const head = row({ look: "two", tone: "accent", data: { "data-goal-row": "" }, lead: raw(`${icon("bulb", 14)}<b class="goal-label">Goal</b>`),
    text: raw(`<span data-goal>${batch ? esc(batch.goal || batch.name) : "No goal set"}</span>`), sub: raw(`<span data-goal-merged>${all.length - open.length} of ${all.length} parts merged</span>`) });
  return `<section class="goal-block">${head}${batch ? `<p class="goal-states" data-goal-states>${states.join("")}</p>` : ""}</section>${boxes.map(([main, parts]) => railBox(main, parts, state)).join("")}`;
}

module.exports = { partsOf, trackHtml, needsMarker, goalBlock };
