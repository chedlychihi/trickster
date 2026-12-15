// Cached plan data for the new dashboard; checks do not invalidate this model.
const planKept = new Map(); // dir -> { sig, plan }: the model costs ~0.5 s; the story, fact and agent files decide, never the checks folder (#947 value 6)
/** `plan` of /api/state: { tracks: [{ id, name, direction, done, all }], done, all } */
function planData(state) {
  const dir = state.store.dir, sig = require("./state-cache").filesSignature(dir), old = planKept.get(dir);
  if (old?.sig === sig) return old.plan;
  const { goal, tracks } = require("../story/cli-status").build(state.store, { modelOnly: true }).model;
  const plan = { tracks: tracks.map((track) => { const rows = [...track.rows, ...(track.later || [])], merged = track.merged?.length || 0;
    return { id: track.id, name: track.name, direction: track.direction, done: merged + rows.filter((row) => /merged|ended/.test(row.state.id)).length, all: merged + rows.length }; }),
  done: goal.steps.filter((step) => step.done).length, all: goal.steps.length };
  planKept.set(dir, { sig, plan });
  return plan;
}

module.exports = { planData };
