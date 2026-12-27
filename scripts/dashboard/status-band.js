// Cached plan data for the new dashboard; checks do not invalidate this model.
const { titleFields } = require("../story/text");
const shortOf = item => { const fields=titleFields(item);return fields.short || fields.title; };
const named = item => ({ id:item.id,...titleFields(item),short:shortOf(item) });
const planKept = new Map(); // dir -> { sig, plan, model, items, body }: checks never invalidate this model (#947 value 6)
const branchKept = new Map(); // dir -> { sig, at, memo }: fact changes can reuse the same branch listing
const { OF_STATE, WORK, followOf } = require("../story/plan-computed");
const ASKS = ["question", "blocker", "round cap", "look", "merge", "proposal"]; // the needs rows that wait for the owner (shared/pipeline.js, WAITS)
const newest = (a, b) => Date.parse(b.at) - Date.parse(a.at);
/** The stretch's two tiles (#1096 value 6): what came above the line one by one and what finished since its start; newest first */
function sessionOf(state, list) {
  const { line } = list;
  if (!line) return null;
  const { isAbove } = require("../story/one-list");
  const since = Date.parse(line.at);
  const prOf = (item) => item.link?.pr ?? item.resolution.pr ?? null;
  const detours = list.items.filter((item) => item.joined && !item.inbox && ["done", "answered"].includes(item.resolution?.kind) && isAbove(list, item) && Date.parse(item.joined.at) >= since)
    .map((item) => ({ ...named(item), pr: prOf(item), why: item.joined.why, at: item.joined.at })).sort(newest);
  const aside = new Set(detours.map((one) => one.id));
  const done = list.items.filter((item) => item.resolution?.kind === "done" && !aside.has(item.id) && Date.parse(item.doneAt) > since)
    .map((item) => ({ ...named(item), pr: prOf(item), at: item.doneAt }));
  // merged and not written down yet: no resolution, its time is the merge's (#1194)
  const merged = require("./finished").finishedOf(state).filter((one) => one.merged && !one.item.resolution && !aside.has(one.item.id) && one.at > since)
    .map((one) => ({ ...named(one.item), pr: one.pr ?? null, at: new Date(one.at).toISOString() }));
  return { detours, done: [...done, ...merged].sort(newest) };
}
const stageOfStory = ({ list, items, model }, id) => followOf(list, items.get(id), (one) => model.states[one]?.id).stage;
const storiesOf = (kept, track, from = 0) => [...track.rows, ...(track.later || [])].slice(from).map((row) => {
  const story = kept.items.get(row.id);
  return { ...named(story), stage: stageOfStory(kept, row.id) };
});

/** The old offset still works; a request returns the whole remaining track. */
function trackStories(state, id, from = "0") {
  if (!/^(0|[1-9]\d*)$/.test(from) || !Number.isSafeInteger(Number(from))) return null;
  const kept = planOf(state), at = kept.model.tracks.findIndex((track) => track.id === id);
  return at < 0 ? null : { ...kept.plan.tracks[at], from: Number(from), stories: storiesOf(kept, kept.model.tracks[at], Number(from)) };
}
/** What moves without a file of the plan changing (who waits, who works), so outside the kept model: the plan's four shares, the open
 * stories below the line, and each track's waiting and working stories */
function countsOf(state, kept) {
  const { list, facts, plan } = kept, { sorted, isAbove, stretchOf } = require("../story/one-list");
  const views = require("./story-view").viewsOf(state);
  const asked = new Set(require("./needs").needsList(state).filter((one) => ASKS.includes(one.kind)).map((one) => one.id));
  const run = new Set([...(state.agents || []), ...require("./run-rows").codexRunning(state)].map((one) => one.story));
  const shareOf = (item) => {
    const record = views[item.id] || {};
    if (run.has(item.id)) return asked.has(item.id) ? "waiting" : "working";
    if (record.hold) return "toStart";
    if (asked.has(item.id)) return "waiting";
    return record.stage && !["todo", "inbox"].includes(record.stage) ? "working" : "toStart";
  };
  const shares = { done: 0, waiting: 0, working: 0, toStart: 0 };
  if (list.line) for (const { item, done } of stretchOf(list, facts)) shares[done ? "done" : shareOf(item)] += 1;
  const open = sorted(list).filter((item) => item.stage !== "done" && !item.resolution);
  const by = new Map();
  for (const item of open) if (item.track) {
    const one = by.get(item.track) || by.set(item.track, { waiting: 0, working: 0 }).get(item.track), share = shareOf(item);
    if (share !== "toStart") one[share] += 1;
  }
  return { shares, below: open.filter((item) => !isAbove(list, item)).length, tracks: plan.tracks.map((track) => ({ ...track, waiting: 0, working: 0, ...by.get(track.id) })) };
}

/** The row by default; the goal, steps and whole tracks only for the lazy GET /api/plan (#974). */
function planData(state, { full = false } = {}) {
  const kept = planOf(state), counts = countsOf(state, kept);
  if (!full) return { ...kept.plan, ...counts };
  const merged = (body) => ({ ...body, ...counts, tracks: counts.tracks.map((track, at) => ({ ...track, stories: body.tracks[at].stories })) });
  if (kept.body) return merged(kept.body);
  const { model, items, plan, session } = kept;
  const repo = require("./prs").githubRepo(state.store.root);
  const storyOf = (id) => items.get(id);
  const linked = (one) => ({ ...one, ...(repo && one.pr ? { prUrl: `https://github.com/${repo}/pull/${one.pr}` } : {}) });
  const steps = stepsOf(model).map((step) => {
    const story = storyOf(step.story);
    const pr = step.pr ?? story?.link?.pr ?? story?.resolution?.pr ?? null;
    return { text: step.text, done: step.done, pr, ...(repo && pr ? { prUrl: `https://github.com/${repo}/pull/${pr}` } : {}),
      story: story?.id ?? null, short: story ? shortOf(story) : null, title: story && titleFields(story).title, ...(step.waits ? { waits: step.waits } : {}), ...(!step.done && model.parts?.[step.story] ? { parts: model.parts[step.story] } : {}), // a done step contradicts "parts 0/2 merged"
      // a step with no story (typed, or a PR) has only its own state
      state: step.done ? "done" : !step.hold && (story ? WORK.includes(stageOfStory(kept, story.id))
        : Boolean(OF_STATE[step.state.id]) || (step.state.id === "typed" && /building/i.test(step.state.text))) ? "building" : "waiting" };
  });
  kept.body = { ...plan, goal: model.goal.title === null ? null : { title: model.goal.title, text: kept.line?.goal || "" }, steps,
    tracks: model.tracks.map((track, at) => ({ ...plan.tracks[at], stories: storiesOf(kept, track) })),
    // `done` here is the Done tile's list; the count of done steps stays the row's
    ...(session ? { detours: session.detours.map(linked), done: session.done.map(linked) } : {}) };
  return merged(kept.body);
}

/** Under a line the panel has its own list, so it agrees with the header's count; goal.steps is the terminal's */
const stepsOf = (model) => model.panel || model.goal.steps;

function planOf(state) {
  const dir = state.store.dir, root = state.root || state.store.root, at = Date.now(), heads = require("./branch-heads").headsSignature(root);
  const settings = require("../lib/workflow-mode").keptSettings(root);
  const sig = `${state.stamps}|${require("./state-cache").filesSignature(dir)}|${heads}`, old = planKept.get(dir);
  let branches = branchKept.get(dir);
  const sameHeads = branches?.sig === heads && at - branches.at < 60000;
  if (old?.sig === sig && old.settings === settings && sameHeads) return old;
  if (!sameHeads) branchKept.set(dir, branches = { sig: heads, at, memo: {} });
  const snapshot = { list: state.list, facts: state.facts, checks: state.checks, settings, plan: state.plan, view: state.list.view, drift: state.drift, memo: branches.memo };
  const model = require("../story/cli-status").build(state.store, { modelOnly: true, snapshot }).model;
  const { tracks } = model, goal = { steps: stepsOf(model) }, list = state.list, items = new Map(list.items.map((item) => [item.id, item]));
  const next = goal.steps.find((step) => !step.done && !step.hold), story = items.get(next?.story); // a typed step may have no story: its text is Next
  const lit = (row) => WORK.includes(stageOfStory({ list, items, model }, row.id)); // the bar's highlight: any open story of the track
  const plan = { tracks: tracks.map((track) => { const rows = [...track.rows, ...(track.later || [])], merged = track.mergedCount || 0;
    return { ...(rows.some(lit) ? { work: true } : {}), id: track.id, name: track.name, direction: track.direction, done: merged + rows.filter((row) => /merged|ended/.test(row.state.id)).length, all: merged + rows.length, open: rows.length }; }),
  // with a line the one count of value 3, the terminal's (#1191)
  ...(model.count ? { done: model.count.done, all: model.count.all } : { done: goal.steps.filter((step) => step.done).length, all: goal.steps.length }),
  ...(list.line ? { startedAt: list.line.at } : {}), ...(story ? { next: { id: story.id, short: shortOf(story) } } : next ? { next: { short: next.text } } : {}) };
  const session = sessionOf(state, list);
  if (session) Object.assign(plan, { detoursTotal: session.detours.length, doneTotal: session.done.length, mergedTotal: session.done.filter((one) => one.pr).length });
  const kept = { sig, settings, plan, model, list, facts: state.facts, items, line: list.line, session };
  planKept.set(dir, kept);
  return kept;
}

/** Every story id of a track, or null: no such track */
function trackIds(state, id) {
  const track = planOf(state).model.tracks.find((one) => one.id === id);
  return track ? new Set([...track.rows, ...(track.later || []), ...(track.merged || [])].map((row) => row.id)) : null;
}

module.exports = { planData, trackStories, trackIds };
