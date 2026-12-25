// The next steps are computed (#981): open ship-blockers, then every open story of the active tracks or above the line, in the one order
// (#1191); a story once. Nothing computed is stored.
// Tests: test/story/plan-computed.test.js.
const { DONE_IDS } = require("./status-state");
const { aboveLine, blocker, stretchOf } = require("./one-list");

const SKIPPED = ["inbox", "hold"];
const waitsOf = (item, specs) => [...new Set([...(item.after || []).map((entry) => entry.id).filter((id) => id !== undefined), ...(specs?.get(item.id)?.depends || [])])];

/** The rows: blockers, typed rows (`typed`, built by the caller), the tracks' open stories, the batch's unfiled ones. Context: list, active tracks, specs, states, rowOf, nameOf, shown(item): a merged one inside the status window */
function computedSteps({ list, active, typed = [], specs, states, rowOf, nameOf, shown }) {
  const byId = new Map(list.items.map((item) => [item.id, item]));
  const live = (item) => item && !SKIPPED.includes(item.stage) && (item.stage !== "done" || shown(item));
  const mk = (item) => {
    const row = rowOf(item);
    return { n: null, text: `${nameOf(item)}${row.parts ? ` ${row.parts}` : ""}`, state: { id: row.state.id, text: row.state.text }, done: DONE_IDS.includes(row.state.id), story: item.id, pr: null };
  };
  const blockers = list.items.filter((item) => item.tag === "ship-blocker" && live(item) && item.stage !== "done");
  const seen = new Set([...blockers.map((item) => item.id), ...typed.map((row) => row.story).filter(Boolean)]);
  const own = typed.filter((row) => !blockers.some((item) => item.id === row.story));
  const wanted = [...new Set([...active.flatMap((track) => track.stories), ...(list.line ? aboveLine(list).map((item) => item.id) : [])])].map((id) => byId.get(id)).sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0)).flatMap(({ id }) => {
    const item = byId.get(id);
    if (!live(item) || seen.has(item.id)) return [];
    seen.add(item.id);
    return [item];
  });
  const order = [], placed = new Set();
  const place = (item) => {
    if (placed.has(item.id)) return;
    placed.add(item.id);
    for (const id of waitsOf(item, specs)) { const wait = wanted.find((one) => one.id === id); if (wait && !DONE_IDS.includes(states.get(id)?.id)) place(wait); }
    order.push(item);
  };
  wanted.forEach(place);
  return { blockers: blockers.map(mk), rows: [...blockers.map(mk), ...own, ...order.map(mk)] };
}

// One derived stage (#1096): the saved stage, or how far the facts are when that is further. A branch, PR or agent only moves a To do.
const FLOW = ["todo", "spec", "tests", "building", "checks", "look", "merge"];
const WORK = FLOW.slice(2);
const OF_STATE = { building: "building", "tests-written": "tests", "in-progress": "building", "check-running": "checks", "check-red": "checks",
  approved: "checks", review: "checks", look: "look", "waiting-merge": "merge", shipped: "merge", "pr-open": "merge" };
const held = (item) => Boolean(item.hold) || item.stage === "hold";
const SPEC_AGENTS = ["spec-writer", "spec-reviewer", "ux-reviewer"];

function ownStage(item, stateId) {
  if (held(item)) return "hold";
  if (item.stage === "done" || DONE_IDS.includes(stateId)) return "done";
  if (item.inbox || item.stage === "inbox") return "inbox";
  const unmoved = ["todo", "doing"].includes(item.stage);
  // only a spec agent on it: no branch, PR or fact of the build says more, so it is in Spec, not Building
  if (unmoved && !OF_STATE[stateId] && !item.link?.branch && !item.link?.pr && SPEC_AGENTS.includes(item.agent)) return "spec";
  const fact = OF_STATE[stateId] || (unmoved && (item.agent || item.link?.branch || item.link?.pr) ? "building" : null);
  return fact && (item.stage === "doing" || (FLOW.includes(item.stage) && FLOW.indexOf(fact) > FLOW.indexOf(item.stage))) ? fact : item.stage;
}

/** What a story shows, for Steps and the track rows. idOf: story id → state id */
function followOf(list, item, idOf) {
  const hold = held(item);
  return { hold, lead: undefined, open: [], stage: hold ? "hold" : ownStage(item, idOf(item.id)) };
}

/**
 * The dashboard's steps under a line (#1096 value 4): open ship-blockers, then every story the count counts, done and held ones too, in list
 * order; each once. A held one says what it waits for. The terminal keeps computedSteps' short list.
 */
function panelSteps({ list, facts, blockers, states, nameOf, clean }) {
  const { waitsFor } = require("./links");
  const byId = new Map(list.items.map((item) => [item.id, item]));
  const first = new Set(blockers.map((row) => row.story));
  const stretch = stretchOf(list, facts).filter(({ item }) => !first.has(item.id))
    .map(({ item, done }) => ({ n: null, text: nameOf(item), state: states.get(item.id), done, story: item.id, pr: null }));
  return [...blockers, ...stretch].map((row) => {
    const item = byId.get(row.story);
    if (row.done || !held(item)) return row;
    const waits = waitsFor(list, item);
    return { ...row, hold: true, waits: clean(waits.length ? `Waits for ${waits.join(", ")}` : item.hold?.reason || "on hold", 120) };
  });
}

module.exports = { OF_STATE, WORK, followOf, computedSteps, panelSteps };
