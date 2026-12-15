// Board columns, placement, check states and the server-ranked To do order. No markup.
const { columnOf } = require("../placement");
const { isRunning, resultOf } = require("../run-rows");
const { extensionKinds } = require("../../story/stages");

const OUT = ["inbox", "done", "hold"];

const kept = new Map(); // dir -> { sig, order }: the ranking follows the same files as `plan` (planData), so it is worked out once per change

/** Planner order: the open plan, tracks, then Other; a part stays with its main. */
function todoOrder(state, ids) {
  const dir = state.store.dir, sig = `${require("../state-cache").filesSignature(dir)}|${ids.join(",")}`, old = kept.get(dir);
  if (old?.sig === sig) return old.order;
  const planner = require("../../story/planner"), { readPlan, localFacts } = require("../../story/tracks");
  const ranked = planner.rankPath(state.list, { facts: localFacts(state.store), store: state.store, config: state.config, ...planner.knobsOf(state) });
  const known = ranked.all.map((entry) => entry.id).filter((id) => ids.includes(id));
  const rank = [...known, ...ids.filter((id) => !known.includes(id))]; // a story the planner leaves out (a main story with parts, a loop) stands last of its group
  const plan = (state.list.batch?.ids || []).filter((id) => ids.includes(id));
  const next = new Set(plan.length ? plan : ranked.path.map((entry) => entry.id).filter((id) => rank.includes(id)));
  const tracks = (readPlan(dir).tracks || []).filter((track) => !track.retiredAt);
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
