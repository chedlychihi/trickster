// Cached plan data for the new dashboard; checks do not invalidate this model.
const { shortOf } = require("../story/short");
const { clip, MAX_TITLE } = require("../story/text");
const named = (item) => ({ id: item.id, short: shortOf(item), title: clip(item.title, MAX_TITLE) });
const planKept = new Map(); // dir -> { sig, plan, model, items, body }: checks never invalidate this model (#947 value 6)
const { OF_STATE, WORK, followOf } = require("../story/plan-computed");
const TRACK_LIMIT = 12, TILE_LIMIT = 12;
const newest = (a, b) => Date.parse(b.at) - Date.parse(a.at);
/** The open batch's two tiles (#1096 value 6): what joined and is still in it, and what finished since its start; newest first */
function sessionOf(list) {
  const { batch } = list;
  if (!batch) return null;
  const { part, theme } = require("../story/mains"), { planned } = require("../story/batch");
  const byId = new Map(list.items.map((item) => [item.id, item]));
  const joined = new Map((batch.changes || []).filter((one) => one.type === "joined").map((one) => [one.id, one])); // twice: the last one
  const detours = [...joined.values()].flatMap(({ id, why, at }) => {
    const item = byId.get(id);
    return item && part(item) && planned(batch, item) ? [{ ...named(item), why, at }] : [];
  }).sort(newest);
  const done = list.items.filter((item) => item.resolution?.kind === "done" && !theme(item) && Date.parse(item.doneAt) > Date.parse(batch.at))
    .map((item) => ({ ...named(item), pr: item.link?.pr ?? item.resolution.pr ?? null, at: item.doneAt })).sort(newest);
  return { detours, done };
}
const stageOfStory = ({ list, items, model }, id) => followOf(list, items.get(id), (one) => model.states[one]?.id).stage;
const storiesOf = (kept, track, from = 0) => [...track.rows, ...(track.later || [])].slice(from, from + TRACK_LIMIT).map((row) => {
  const story = kept.items.get(row.id);
  return { id: row.id, short: shortOf(story), stage: stageOfStory(kept, row.id), ...(!story.short ? { title: story.title } : {}) };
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
  const { model, items, plan, session } = kept;
  const repo = require("./prs").githubRepo(state.store.root);
  const storyOf = (id) => items.get(id);
  const steps = stepsOf(model).map((step) => {
    const story = storyOf(step.story);
    const pr = step.pr ?? story?.link?.pr ?? story?.resolution?.pr ?? null;
    return { text: step.text, done: step.done, pr, ...(repo && pr ? { prUrl: `https://github.com/${repo}/pull/${pr}` } : {}),
      story: story?.id ?? null, short: story ? shortOf(story) : null, title: story?.title, ...(step.waits ? { waits: step.waits } : {}), ...(!step.done && model.parts?.[step.story] ? { parts: model.parts[step.story] } : {}), // a done step contradicts "parts 0/2 merged"
      // a step with no story (typed, or a PR) has only its own state
      state: step.done ? "done" : !step.hold && (story ? WORK.includes(stageOfStory(kept, story.id))
        : Boolean(OF_STATE[step.state.id]) || (step.state.id === "typed" && /building/i.test(step.state.text))) ? "building" : "waiting" };
  });
  kept.body = { ...plan, goal: model.goal.title === null ? null : { title: model.goal.title, text: kept.batch?.goal || "" }, steps,
    tracks: model.tracks.map((track, at) => ({ ...plan.tracks[at], stories: storiesOf(kept, track) })),
    // `done` here is the Done tile's list; the count of done steps stays the row's
    ...(session ? { detours: session.detours.slice(0, TILE_LIMIT), done: session.done.slice(0, TILE_LIMIT).map((one) => ({ ...one, ...(repo && one.pr ? { prUrl: `https://github.com/${repo}/pull/${one.pr}` } : {}) })) } : {}) };
  return kept.body;
}

/** With a plan the panel's steps are the plan's own (#1096); goal.steps stays for the terminal */
const stepsOf = (model) => model.plan?.steps || model.goal.steps;

function planOf(state) {
  const dir = state.store.dir, sig = require("./state-cache").filesSignature(dir), old = planKept.get(dir);
  if (old?.sig === sig) return old;
  const model = require("../story/cli-status").build(state.store, { modelOnly: true, snapshot: { list: state.list, plan: state.plan, view: state.list.view, drift: state.drift, memo: state } }).model;
  const { tracks } = model, goal = { steps: stepsOf(model) }, list = state.store.read(), items = new Map(list.items.map((item) => [item.id, item]));
  const next = goal.steps.find((step) => !step.done && !step.hold), story = items.get(next?.story); // a typed step may have no story: its text is Next
  const lit = (row) => WORK.includes(stageOfStory({ list, items, model }, row.id)); // the bar's highlight: any open story of the track
  const plan = { tracks: tracks.map((track) => { const rows = [...track.rows, ...(track.later || [])], merged = track.mergedCount || 0;
    return { ...(rows.some(lit) ? { work: true } : {}), id: track.id, name: track.name, direction: track.direction, done: merged + rows.filter((row) => /merged|ended/.test(row.state.id)).length, all: merged + rows.length, open: rows.length }; }),
  done: goal.steps.filter((step) => step.done).length, all: goal.steps.length,
  ...(list.batch?.at ? { startedAt: list.batch.at } : {}), ...(story ? { next: { id: story.id, short: shortOf(story) } } : next ? { next: { short: next.text } } : {}) };
  const session = sessionOf(list);
  if (session) Object.assign(plan, { detoursTotal: session.detours.length, doneTotal: session.done.length, mergedTotal: session.done.filter((one) => one.pr).length });
  const kept = { sig, plan, model, list, items, batch: list.batch, session };
  planKept.set(dir, kept);
  return kept;
}

/** Every story id of a track, or null: no such track */
function trackIds(state, id) {
  const track = planOf(state).model.tracks.find((one) => one.id === id);
  return track ? new Set([...track.rows, ...(track.later || []), ...(track.merged || [])].map((row) => row.id)) : null;
}

module.exports = { planData, trackStories, trackIds };
