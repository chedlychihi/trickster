// Board columns, placement, check states and the server-ranked To do order. No markup.
const { columnOf } = require("../placement");
const { isRunning, resultOf } = require("../run-rows");
const { extensionKinds } = require("../../story/stages");

const { orderOf } = require("../../story/next-list");
const { clip, MAX_TITLE } = require("../../story/text");

const NEXT_SIZE = 6;
const OUT = ["inbox", "done", "hold"];

const kept = new Map(); // dir -> { sig, at, order }: worked out once per change; at most KEPT_DIRS folders
const KEPT_DIRS = 8;
const SPEC_TTL_MS = 5000; // spec files on branches are no part of the signature: the order is worked out again after this long
const SPEC_BUDGET_MS = 2000; // the git calls of one miss share this deadline
const stamped = new WeakMap(); // config object -> its text, so a poll does not serialise it again

const textOf = (config) => { let text = stamped.get(config); if (text === undefined) { text = JSON.stringify(config); stamped.set(config, text); } return text; };

/** orderOf's order: Next in the plan (its first 6), then each track's stories, then Other; a part stays with its main.
 * The cheap inputs make the signature first; the spec sources (git) are read only on a miss. */
function todoOrder(state, ids) {
  const dir = state.store.dir, { readPlan, localFacts } = require("../../story/tracks");
  const input = { list: state.list, plan: readPlan(dir), facts: localFacts(state.store), config: state.config, clone: state.store.clone(), planKnobs: require("../../story/planner").knobsOf(state) };
  const last = input.facts.at(-1);
  const sig = [require("../state-cache").filesSignature(dir), ids.join(","), textOf(input.config), input.clone, JSON.stringify(input.planKnobs), input.facts.length, last ? JSON.stringify(last) : ""].join("|"), old = kept.get(dir);
  if (old?.sig === sig && Date.now() - old.at < SPEC_TTL_MS) return old.order;
  input.specs = require("../../story/specs").specSources(state.store, state.list.items, { budgetMs: SPEC_BUDGET_MS, memo: state });
  const rank = orderOf(input, (item) => ids.includes(item.id)); // the one order status and nextList use
  const next = new Set(rank.slice(0, NEXT_SIZE)); // the cap of 6 is only here (#1160)
  const tracks = (input.plan.tracks || []).filter((track) => !track.retiredAt);
  const parentOf = new Map(state.list.items.map((item) => [item.id, item.parent]));
  const trackOf = (id) => [id, parentOf.get(id)].map((one) => tracks.find((track) => track.stories.includes(one))?.id).find(Boolean);
  const order = [...[...next].map((id) => ({ id, group: "next" })),
    ...tracks.flatMap((track) => rank.filter((id) => !next.has(id) && trackOf(id) === track.id).map((id) => ({ id, group: track.id }))),
    ...rank.filter((id) => !next.has(id) && trackOf(id) === undefined).map((id) => ({ id, group: "other" }))];
  kept.delete(dir);
  kept.set(dir, { sig, at: Date.now(), order });
  while (kept.size > KEPT_DIRS) kept.delete(kept.keys().next().value);
  return order;
}

function boardExtras(state, registry, data) {
  const after = (stage) => stage.extension && stage.after === "merge";
  const stages = registry.stages.filter((stage) => !OUT.includes(stage.id));
  const wip = state.config.dashboard?.wip || {};
  const columns = [...stages.filter((stage) => !after(stage)), ...stages.filter(after)].map((stage) => ({ id: stage.id, label: stage.label, ...(wip[stage.id] ? { limit: wip[stage.id] } : {}), ...(stage.extension ? { extension: true } : {}) }));
  const extra = extensionKinds(state.config), placed = {}, todo = [];
  for (const item of state.list.items) {
    const column = columnOf(item, registry.stages, state.kinds, state.prs, extra);
    if (column !== item.stage) placed[item.id] = [item.stage, column];
    if (column === "todo") todo.push(item.id);
  }
  // a run names its story, which the page may not hold (#1175): by its id, else by its branch
  const byId = new Map(state.list.items.map((item) => [item.id, item]));
  const nameOf = (one) => {
    const item = byId.get(one.story) || (one.branch && state.list.items.find((each) => each.link?.branch === one.branch));
    return item ? { title: clip(item.title, MAX_TITLE), ...(item.short ? { short: item.short } : {}) } : {};
  };
  const checks = data.checks.map((run, at) => { const one = state.checks[at], running = isRunning(one, state.now); return { ...run, ...nameOf(one), id: one.id, branch: one.branch, story: one.story, seconds: one.seconds, result: running ? "running" : resultOf(one, state.now), running }; });
  return { ...data, ...require("../board-checks").boardChecks(state), plan: { ...data.plan, todo: todoOrder(state, todo) }, columns, placed, checks, views: require("../story-view").viewsOf(state), owner: state.config.project?.owner };
}

module.exports = { boardExtras, todoOrder };
