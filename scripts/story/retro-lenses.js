// The retro's lenses: pure collectors over the stories' stage logs, the facts log and the merged PRs (nothing here
// judges; the retro agent writes the findings from what they gather): each merged story's minutes per stage and from
// Spec to merge, the waits (a ready story nobody took), the builders at once, and the delivery numbers (merges a day,
// releases a week, change failures, time to restore, cycle time per stage, stories in progress at once, throughput).
// Tests: test/story/phase3-stories.test.js.
const { localIdOf } = require("./sync");

const DAY = 86400000;
const MIN = 60000;
const WIP_STAGES = ["spec", "tests", "building", "checks"];
const LIFE_STAGES = [...WIP_STAGES, "look", "merge"];

const timeOf = (value) => (typeof value === "number" ? value : Date.parse(value));
const inPeriod = (value, since) => { const time = timeOf(value); return Number.isFinite(time) && (!since || time >= timeOf(since)); };
const round = (value, places = 0) => Math.round(value * 10 ** places) / 10 ** places;
const minutes = (from, to) => round((to - from) / MIN);
function median(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
const percentile = (numbers, fraction) => { const sorted = [...numbers].sort((a, b) => a - b); return sorted.length ? sorted[Math.max(0, Math.ceil(fraction * sorted.length) - 1)] : 0; };

/** A story's stages in time order: [[stage, ms]] from its stage log */
const stageEntries = (story) => (story.history || []).map((entry) => [entry.stage, Date.parse(entry.at)]).filter(([, time]) => Number.isFinite(time)).sort((a, b) => a[1] - b[1]);
/** The stages that ended (a later one began): [{ stage, from, to }] */
const closedStages = (story) => { const entries = stageEntries(story); return entries.slice(0, -1).map(([stage, from], at) => ({ stage, from, to: entries[at + 1][1] })); };

/** Pure: each story Done in the period with its minutes per stage and from its first working stage to Done */
function gatherLifecycle(stories, { since } = {}) {
  const merged = [];
  for (const story of stories || []) {
    const entries = stageEntries(story);
    const doneAt = entries.find(([stage]) => stage === "done")?.[1];
    const start = entries.find(([stage]) => WIP_STAGES.includes(stage))?.[1];
    if (doneAt === undefined || start === undefined || !inPeriod(doneAt, since)) continue;
    const stages = {};
    for (const one of closedStages(story).filter((entry) => LIFE_STAGES.includes(entry.stage))) stages[one.stage] = (stages[one.stage] || 0) + minutes(one.from, one.to);
    merged.push({ id: story.id, stages, totalMinutes: minutes(start, doneAt) });
  }
  return { merged, medianTotal: median(merged.map((one) => one.totalMinutes)) };
}

/** Pure: how many at once over [from, to] spans: the most, and the average while at least one runs */
function concurrency(spans) {
  const edges = spans.filter(([from, to]) => to > from).flatMap(([from, to]) => [[from, 1], [to, -1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let open = 0;
  let max = 0;
  let busy = 0;
  let weighted = 0;
  let last = 0;
  for (const [time, change] of edges) {
    if (open > 0) { busy += time - last; weighted += open * (time - last); }
    open += change;
    max = Math.max(max, open);
    last = time;
  }
  return { max, avg: busy ? round(weighted / busy, 2) : 0 };
}

/** Pure: the minutes a ready story waited for an agent (up to now for one nobody took) and the builders at once (agent-started → built) */
function gatherParallelism({ stories, facts, since, now = Date.now(), clone = null }) {
  const readyWaits = (stories || []).filter((story) => story.readyAt && inPeriod(story.readyAt, since)).flatMap((story) => {
    const ready = Date.parse(story.readyAt);
    const took = Date.parse(story.agentAt);
    if (story.agentAt && took >= ready) return [{ id: story.id, minutes: minutes(ready, took) }];
    return story.agent || ["done", "hold"].includes(story.stage) ? [] : [{ id: story.id, minutes: minutes(ready, now) }];
  });
  const spans = [];
  const started = new Map();
  for (const fact of (facts || []).filter((one) => inPeriod(one.ts, since))) {
    const id = localIdOf(fact, clone);
    if (fact.kind === "agent-started" && fact.data?.role === "builder") started.set(id, Date.parse(fact.ts));
    if (fact.kind === "built" && started.has(id)) { spans.push([started.get(id), Date.parse(fact.ts)]); started.delete(id); }
  }
  return { readyWaits, readyWaitMax: Math.max(0, ...readyWaits.map((one) => one.minutes)), builders: concurrency(spans) };
}

/**
 * Pure: the delivery numbers of the period. prs: merged PRs { number, title, base, mergedAt, firstCommitAt? }; a change
 * failure is a red fact, a revert or a fix PR naming another PR merged in the period, over the merged PRs
 */
function gatherDelivery({ prs, stories, facts, since, now = Date.now(), live = "main", base, runs = [] }) {
  const merged = (prs || []).filter((one) => inPeriod(one.mergedAt, since));
  const days = Math.max(1, (now - timeOf(since)) / DAY);
  const toLive = merged.filter((one) => one.base === live).length;
  // Lead time: from the PR's first commit when known, else from its opening (gh's list gives createdAt, not commits)
  const startOf = (one) => Date.parse(one.firstCommitAt ?? one.createdAt);
  const leads = merged.filter((one) => Number.isFinite(startOf(one))).map((one) => minutes(startOf(one), Date.parse(one.mergedAt)));
  const reds = (facts || []).filter((one) => one.kind === "red" && inPeriod(one.ts, since));
  const fixOfPeriod = (pr) => /^fix/i.test(pr.title) && [...String(pr.title).matchAll(/#(\d+)/g)].some((found) => Number(found[1]) !== pr.number && merged.some((one) => one.number === Number(found[1])));
  const failures = reds.length + merged.filter((one) => /^revert/i.test(one.title) || fixOfPeriod(one)).length;
  const restores = reds.flatMap((red) => {
    const green = (facts || []).find((one) => one.story === red.story && ["approved", "shipped", "merged"].includes(one.kind) && Date.parse(one.ts) > Date.parse(red.ts));
    return green ? [minutes(Date.parse(red.ts), Date.parse(green.ts))] : [];
  });
  const perStage = {};
  const spans = [];
  for (const story of stories || []) {
    for (const one of closedStages(story)) {
      if (LIFE_STAGES.includes(one.stage) && inPeriod(one.to, since)) (perStage[one.stage] ||= []).push(minutes(one.from, one.to));
      if (WIP_STAGES.includes(one.stage)) spans.push([Math.max(one.from, timeOf(since)), one.to]);
    }
    const [lastStage, lastAt] = stageEntries(story).at(-1) || [];
    if (WIP_STAGES.includes(lastStage)) spans.push([Math.max(lastAt, timeOf(since)), now]);
  }
  const closed = (stories || []).filter((story) => stageEntries(story).some(([stage, time]) => stage === "done" && inPeriod(time, since))).length;
  return {
    merged: merged.length, mergesPerDay: round((merged.length - (base === live ? 0 : toLive)) / days, 2), releasesPerWeek: round(toLive / (days / 7), 2),
    lead: { median: median(leads), p90: percentile(leads, 0.9) }, changeFailurePct: merged.length ? round((failures / merged.length) * 100, 1) : 0,
    restoreMinutes: median(restores), cycle: Object.fromEntries(Object.entries(perStage).map(([stage, list]) => [stage, median(list)])),
    wip: concurrency(spans), throughput: round(closed / days, 2),
    firstTry: require("./first-try").finding(runs),
  };
}

module.exports = { WIP_STAGES, timeOf, inPeriod, median, stageEntries, closedStages, concurrency, gatherLifecycle, gatherParallelism, gatherDelivery };
