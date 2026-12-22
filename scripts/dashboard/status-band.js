// Cached plan data for the new dashboard; checks do not invalidate this model.
const { shortOf } = require("../story/short");
const planKept = new Map(); // dir -> { sig, plan, model, items, body }: checks never invalidate this model (#947 value 6)
const TRACK_LIMIT = 12;
const storiesOf = (kept, track, from = 0) => [...track.rows, ...(track.later || [])].slice(from, from + TRACK_LIMIT).map((row) => {
  const story = kept.items.get(row.id);
  return { id: row.id, short: shortOf(story), stage: story.stage, ...(!story.short ? { title: story.title } : {}) };
});

/** An explicit Show request pages the same cached track, keeping both the response and the open track capped at 12. */
function trackStories(state, id, from = "0") {
  if (!/^(0|[1-9]\d*)$/.test(from) || !Number.isSafeInteger(Number(from))) return null;
  const kept = planOf(state), at = kept.model.tracks.findIndex((track) => track.id === id);
  return at < 0 ? null : { ...kept.plan.tracks[at], from: Number(from), stories: storiesOf(kept, kept.model.tracks[at], Number(from)) };
}
/** The row by default; the goal, steps and capped stories only for the lazy GET /api/plan (#974). */
function planData(state, { full = false } = {}) {
  const kept = planOf(state);
  if (!full) return kept.plan;
  if (kept.body) return kept.body;
  const { model, items, plan } = kept;
  const repo = require("./prs").githubRepo(state.store.root);
  const storyOf = (id) => items.get(id);
  const steps = stepsOf(model).map((step) => {
    const story = storyOf(step.story);
    const pr = step.pr ?? story?.link?.pr ?? story?.resolution?.pr ?? null;
    return { text: step.text, done: step.done, pr, ...(repo && pr ? { prUrl: `https://github.com/${repo}/pull/${pr}` } : {}),
      story: story?.id ?? null, short: story ? shortOf(story) : null, title: story?.title, ...(step.waits ? { waits: step.waits } : {}), ...(model.parts?.[step.story] ? { parts: model.parts[step.story] } : {}),
      state: step.done ? "done" : step.hold ? "waiting" : ["building", "tests", "doing", "checks", "look", "merge"].includes(step.stage ?? story?.stage) ||
        (step.state.id === "typed" && /building/i.test(step.state.text)) ||
        ["building", "in-progress", "tests-written", "review", "approved", "shipped", "look", "waiting-merge", "check-running", "check-red", "pr-open"].includes(step.state.id) ? "building" : "waiting" };
  });
  kept.body = { ...plan, goal: model.goal.title === null ? null : { title: model.goal.title, text: kept.batch?.goal || "" }, steps,
    tracks: model.tracks.map((track, at) => ({ ...plan.tracks[at], stories: storiesOf(kept, track) })) };
  return kept.body;
}

/** With a plan the panel's steps are the plan's own (#1096); goal.steps stays for the terminal */
const stepsOf = (model) => model.plan?.steps || model.goal.steps;

function planOf(state) {
  const dir = state.store.dir, sig = require("./state-cache").filesSignature(dir), old = planKept.get(dir);
  if (old?.sig === sig) return old;
  const model = require("../story/cli-status").build(state.store, { modelOnly: true, snapshot: { list: state.list, plan: state.plan, view: state.list.view, drift: state.drift } }).model;
  const { tracks } = model, goal = { steps: stepsOf(model) }, list = state.store.read(), items = new Map(list.items.map((item) => [item.id, item]));
  const next = goal.steps.find((step) => !step.done && !step.hold), story = items.get(next?.story);
  const plan = { tracks: tracks.map((track) => { const rows = [...track.rows, ...(track.later || [])], merged = track.mergedCount || 0;
    return { id: track.id, name: track.name, direction: track.direction, done: merged + rows.filter((row) => /merged|ended/.test(row.state.id)).length, all: merged + rows.length, open: rows.length }; }),
  done: goal.steps.filter((step) => step.done).length, all: goal.steps.length,
  ...(list.batch?.at ? { startedAt: list.batch.at } : {}), ...(story ? { next: { id: story.id, short: shortOf(story) } } : {}) };
  const kept = { sig, plan, model, items, batch: list.batch };
  planKept.set(dir, kept);
  return kept;
}

/** Every story id of a track, or null: no such track */
function trackIds(state, id) {
  const track = planOf(state).model.tracks.find((one) => one.id === id);
  return track ? new Set([...track.rows, ...(track.later || []), ...(track.merged || [])].map((row) => row.id)) : null;
}

module.exports = { planData, trackStories, trackIds };
