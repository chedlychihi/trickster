// One next list (story-pipeline R5, #1117). Pure snapshot ordering; the CLI alone reads and prints.
// Tests: test/journeys/story-next-list.test.js, test/unit/story-next-list.test.js.
const { PATH_SIZE, rankPath, knobsOf } = require("./planner");
const { openSteps } = require("./goal-steps");
const { activeOf, readPlan } = require("./tracks");
const { clean } = require("./text");

/** A step's named stories, numerically; filter existing ids instead of allocating a possibly huge range. */
function stepIds(step, items) {
  if (step.done || step.pr) return [];
  if (step.story) return [step.story];
  const ranges = [...String(step.text ?? "").matchAll(/#(\d+)(?:\s*-\s*#(\d+))?/g)].map(([, from, to = from]) =>
    [Math.min(Number(from), Number(to)), Math.max(Number(from), Number(to))]);
  return items.filter((item) => ranges.some(([from, to]) => item.id >= from && item.id <= to)).map((item) => item.id);
}

/** Pure: { list, plan, facts, config, clone, specs, planKnobs } from an opened store → [{ id, title }]. No reads or writes.
 * Blockers in planner order, typed steps, active tracks, then the remaining planner order; at most 6 To do stories.
 * A named main expands to itself and its To do parts. planKnobs is planner.knobsOf's already-read profile. */
function nextList({ list, plan = {}, facts = list.facts || [], config = {}, clone = null, specs, planKnobs = {} }) {
  const items = list.items.toSorted((a, b) => a.id - b.id);
  const byId = new Map(items.map((item) => [item.id, item]));
  const tracks = plan.unreadable ? [] : activeOf(plan);
  const ranked = rankPath(list, { facts, config, clone, specs, tracks, ...planKnobs,
    ...(plan.unreadable ? { planOrder: "gain" } : {}), kindOf: (id) => byId.get(id)?.kind || null });
  const result = [], seen = new Set();
  const append = (item) => {
    if (item.stage !== "todo" || seen.has(item.id) || result.length >= PATH_SIZE) return;
    seen.add(item.id);
    result.push({ id: item.id, title: item.title });
  };
  const place = (id) => {
    const item = byId.get(id);
    if (!item) return;
    append(item);
    if (item.level === "main") items.filter((one) => one.parent === id).forEach(append);
  };
  // The planner omits grouping mains and cycles; an unranked blocker still belongs before the owner's steps.
  for (const entry of [...ranked.all, ...items]) if (byId.get(entry.id)?.tag === "ship-blocker") place(entry.id);
  for (const step of openSteps(plan)) stepIds(step, items).forEach(place);
  (list.batch?.ids || []).forEach(place); // the plan's order; a track never reorders it (R10)
  for (const track of tracks) track.stories.forEach(place);
  ranked.all.forEach((entry) => place(entry.id));
  return result;
}

/** `story next-list`: one snapshot, one numbered line per story; empty is silent and successful. */
function run(args, { store, out = console.log }) {
  const list = store.read();
  if (!list.items.some((item) => item.stage === "todo")) return 0;
  const state = { list, plan: readPlan(store.dir), config: store.config, clone: store.clone(),
    specs: require("./specs").specSources(store, list.items), planKnobs: knobsOf({ store }) };
  nextList(state).forEach((item, at) => out(`${at + 1} #${item.id} ${clean(item.title)}`));
  return 0;
}

module.exports = { nextList, run };
