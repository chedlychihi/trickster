// Story estimates (spec round 1: "estimates + retro"): each phase of a story from the facts log once 5 stories of its
// kind have both of the phase's facts, else a default by size (a feature's tests and build x1.5); the fixes phase is the
// expected time (the share of the kind's built stories that needed fixes, x half the build). A plan for N minutes
// places the stories in Next order on the lanes (2 test-writers, 2 builders, 1 for review and checks) and takes the
// ones that end in time. Read-only. Tests: test/story/phase3-stories.test.js.
const { localIdOf } = require("./sync");
const { lookup } = require("./stages");

const MIN = 60000;
const PHASES = ["tests", "build", "review", "fixes", "checks", "ship wait", "merge"];
// The facts that start and end each measured phase
const SPANS = {
  tests: [(fact) => fact.kind === "agent-started" && fact.data?.role === "test-writer", "tests-written"],
  build: [(fact) => fact.kind === "agent-started" && fact.data?.role === "builder", "built"],
  review: [(fact) => fact.kind === "built", "approved"],
  checks: [(fact) => fact.kind === "approved", "queued"],
  "ship wait": [(fact) => fact.kind === "queued", "shipped"],
  merge: [(fact) => fact.kind === "shipped", "merged"],
};
const DEFAULTS = { tests: { S: 5, M: 10, L: 20 }, build: { S: 10, M: 15, L: 30 }, review: 5, checks: 10, "ship wait": 5, merge: 1 };
const MULTIPLIER = { feature: 1.5 };
const LANE_OF = { tests: "testWriters", build: "builders", fixes: "builders" };
const SLOTS = { builders: 2, testWriters: 2, checks: 1 };
const MIN_SAMPLES = 5;
const FEW_ODDS = 0.3;

const sizeOf = (item) => (["S", "M", "L"].includes(item.size) ? item.size : "M");
const pad = (n) => String(n).padStart(2, "0");
const hhmm = (time) => `${pad(new Date(time).getHours())}:${pad(new Date(time).getMinutes())}`;
const sorted = (numbers) => [...numbers].sort((a, b) => a - b);
const quantile = (list, q) => list[Math.min(list.length - 1, Math.floor(q * list.length))];

/** Pure: each of this clone's stories' phase minutes from its facts: [{ story, phase, minutes }] */
function phaseSamples(facts, { clone = null } = {}) {
  const byStory = new Map();
  for (const fact of facts || []) { const id = localIdOf(fact, clone); if (id !== null) (byStory.get(id) || byStory.set(id, []).get(id)).push(fact); }
  const samples = [];
  for (const [story, list] of byStory) {
    for (const [phase, [isStart, endKind]] of Object.entries(SPANS)) {
      const start = list.find(isStart);
      const end = start && list.find((fact) => fact.kind === endKind && Date.parse(fact.ts) >= Date.parse(start.ts));
      if (end) samples.push({ story, phase, minutes: (Date.parse(end.ts) - Date.parse(start.ts)) / MIN });
    }
  }
  return samples;
}

const idsOf = (facts, kindName, clone) => new Set((facts || []).filter((fact) => fact.kind === kindName).map((fact) => localIdOf(fact, clone)).filter((id) => id !== null));
// The kind-free parts of the facts (samples, built and fixes story ids), built once per facts array: a card's estimate
// would otherwise walk every fact again. Stale when the array's length or clone differs. Kinds apply per call (kindOf).
const memo = new WeakMap();
function prepared(facts, clone) {
  const keyed = facts && typeof facts === "object";
  const hit = keyed ? memo.get(facts) : null;
  if (hit && hit.clone === clone && hit.length === facts.length) return hit;
  const made = { clone, length: facts?.length, samples: phaseSamples(facts, { clone }), built: idsOf(facts, "built", clone), fixes: idsOf(facts, "fixes", clone) };
  if (keyed) memo.set(facts, made);
  return made;
}
function oddsOf({ built, fixes }, kind, kindOf) {
  const mine = [...built].filter((id) => kindOf(id) === kind);
  const fixed = mine.filter((id) => fixes.has(id));
  return mine.length < MIN_SAMPLES ? { odds: FEW_ODDS, n: mine.length, few: true } : { odds: fixed.length / mine.length, n: mine.length, few: false };
}

/** Pure: the share of a kind's built stories that had a fixes fact; under 5 stories: 0.3, few */
function fixOdds(facts, kind, { clone, kindOf = () => null } = {}) {
  return oddsOf(prepared(facts, clone), kind, kindOf);
}

function measured(phase, item, samples) {
  const same = sorted(samples.filter((one) => one.phase === phase).map((one) => one.minutes)); // samples: this item's kind only
  if (same.length >= MIN_SAMPLES) return { minutes: quantile(same, 0.5), low: quantile(same, 0.25), high: quantile(same, 0.75), n: same.length, few: false };
  const base = typeof DEFAULTS[phase] === "number" ? DEFAULTS[phase] : DEFAULTS[phase][sizeOf(item)];
  const minutes = lookup(LANE_OF, phase) ? base * (lookup(MULTIPLIER, item.kind) || 1) : base;
  return { minutes, low: minutes, high: minutes, n: 0, few: true };
}

/** Pure: a story's estimate { id, title, phases: [{ phase, minutes, low, high, n, few }], total, low, high, n, few }. ctx: { facts, clone, kindOf } */
function storyEstimate(item, ctx = {}) {
  const kindOf = ctx.kindOf || (() => null);
  const prep = prepared(ctx.facts, ctx.clone);
  const samples = prep.samples.filter((one) => kindOf(one.story) === item.kind);
  const raw = Object.fromEntries(PHASES.filter((phase) => phase !== "fixes").map((phase) => [phase, measured(phase, item, samples)]));
  const odds = oddsOf(prep, item.kind, kindOf);
  const fix = (minutes) => odds.odds * minutes * 0.5;
  raw.fixes = { minutes: fix(raw.build.minutes), low: fix(raw.build.low), high: fix(raw.build.high), n: odds.n, few: odds.few };
  const phases = PHASES.map((phase) => ({ phase, ...raw[phase], minutes: Math.round(raw[phase].minutes), low: Math.round(raw[phase].low), high: Math.round(raw[phase].high) }));
  const sum = (key) => phases.reduce((total, phase) => total + phase[key], 0);
  return { id: item.id, title: item.title, phases, total: sum("minutes"), low: sum("low"), high: sum("high"), n: Math.min(...phases.map((phase) => phase.n)), few: phases.some((phase) => phase.few) };
}

/** Pure: a story's line, its end in this PC's local HH:MM */
const storyLine = (estimated, end) => `#${estimated.id} ${estimated.title}: ${estimated.phases.filter((phase) => phase.minutes > 0).map((phase) => `${phase.phase} ${phase.minutes}`).join(", ")} = ${estimated.total} min (${estimated.low}-${estimated.high}, n=${estimated.n})${estimated.few ? " (few runs)" : ""}, ends ${hhmm(end)}`;

// A story's phases on the lanes in order: each to the lane of its kind that lets it start first
function place(estimated, lanes, now) {
  let at = now;
  const next = Object.fromEntries(Object.entries(lanes).map(([name, free]) => [name, [...free]]));
  for (const phase of estimated.phases.filter((one) => one.minutes > 0)) {
    const lane = next[lookup(LANE_OF, phase.phase) || "checks"];
    const starts = lane.map((free) => Math.max(free, at));
    const pick = starts.indexOf(Math.min(...starts));
    at = starts[pick] + phase.minutes * MIN;
    lane[pick] = at;
  }
  return { end: at, lanes: next };
}

const freshLanes = (now, slots = SLOTS) => Object.fromEntries(Object.entries(slots).map(([name, count]) => [name, Array(count).fill(now)]));

/** Pure: the plan for N minutes over stories in Next order → { entries: [{ id, end, estimate }], text } */
function plan(items, minutes, ctx = {}) {
  const now = ctx.now ?? Date.now();
  let lanes = freshLanes(now, { ...SLOTS, ...(ctx.slots || {}) });
  const entries = [];
  const left = [];
  for (const item of items) {
    const estimated = storyEstimate(item, ctx);
    const placed = place(estimated, lanes, now);
    if (placed.end <= now + minutes * MIN) { entries.push({ id: item.id, end: placed.end, estimate: estimated }); lanes = placed.lanes; } else left.push({ id: item.id, estimate: estimated, rank: entries.length });
  }
  const skipped = left.filter((one) => one.rank < entries.length);
  const lines = [...entries.map((entry) => storyLine(entry.estimate, entry.end)), ...skipped.map((one) => `skipped #${one.id}: ${one.estimate.total} min doesn't fit`), ...(left.length ? [`Next time: ${left.map((one) => `#${one.id}`).join(", ")}`] : [])];
  return { entries, text: lines.join("\n") || "Nothing in Next" };
}

/** Pure: the line once a story runs past 1.5x its estimate, else null */
function overrunLine({ id, total, startedAt, now }) {
  const elapsed = (now - Date.parse(startedAt)) / MIN;
  return elapsed > 1.5 * total ? `#${id} runs long (+${Math.round(elapsed - total)} min over its ${total})` : null;
}

module.exports = { PHASES, phaseSamples, fixOdds, storyEstimate, storyLine, place, freshLanes, plan, overrunLine };
