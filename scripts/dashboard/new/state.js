// Board columns, placement, check states and the server-ranked To do order. No markup.
const { columnOf } = require("../placement");
const { isRunning, resultOf } = require("../run-rows");
const { extensionKinds } = require("../../story/stages");

const { orderOf } = require("../../story/next-list");

const NEXT_SIZE = 6;
const OUT = ["inbox", "done", "hold"];

const kept = new Map(); // dir -> { sig, order }: the ranking follows the same files as `plan` (planData), so it is worked out once per change

/** orderOf's order: Next in the plan (its first 6), then each track's stories, then Other; a part stays with its main. */
function todoOrder(state, ids) {
  const dir = state.store.dir, { readPlan, localFacts } = require("../../story/tracks");
  const input = { list: state.list, plan: readPlan(dir), facts: localFacts(state.store), config: state.config, clone: state.store.clone(),
    specs: require("../../story/specs").specSources(state.store, state.list.items), planKnobs: require("../../story/planner").knobsOf(state) };
  const sig = [require("../state-cache").filesSignature(dir), ids.join(","), JSON.stringify([input.config, input.clone, input.planKnobs, input.facts])].join("|"), old = kept.get(dir);
  if (old?.sig === sig) return old.order;
  const rank = orderOf(input, (item) => ids.includes(item.id)); // the one order status and nextList use
  const next = new Set(rank.slice(0, NEXT_SIZE)); // the cap of 6 is only here (#1160)
  const tracks = (input.plan.tracks || []).filter((track) => !track.retiredAt);
  const parentOf = new Map(state.list.items.map((item) => [item.id, item.parent]));
  const trackOf = (id) => [id, parentOf.get(id)].map((one) => tracks.find((track) => track.stories.includes(one))?.id).find(Boolean);
  const order = [...[...next].map((id) => ({ id, group: "next" })),
    ...tracks.flatMap((track) => rank.filter((id) => !next.has(id) && trackOf(id) === track.id).map((id) => ({ id, group: track.id }))),
    ...rank.filter((id) => !next.has(id) && trackOf(id) === undefined).map((id) => ({ id, group: "other" }))];
  kept.set(dir, { sig, order });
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
  const checks = data.checks.map((run, at) => { const one = state.checks[at], running = isRunning(one, state.now); return { ...run, id: one.id, branch: one.branch, story: one.story, seconds: one.seconds, result: running ? "running" : resultOf(one, state.now), running }; });
  return { ...data, plan: { ...data.plan, todo: todoOrder(state, todo) }, columns, placed, checks };
}

module.exports = { boardExtras };
