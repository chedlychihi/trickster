// The planner's computed part (story #87): the ranked path to the goal, the parallel lanes for
// now, the parked stories and the postponed ones. Pure rules on a list, its facts and the session hand-off; the
// orchestrator adds the goal and the parked reasons. Read-only. Tests: test/unit/planner.test.js, test/unit/planner-journey.test.js.
const { theme } = require("./mains");
const { storyEstimate } = require("./estimates");
const { localIdOf } = require("./sync");
const { covers } = require("./cards");
const { merged } = require("./check-invariants");
const { score } = require("./criteria");
const { oneLine } = require("./text");

const PATH_SIZE = 6;
const POSTPONED_AFTER = 2;
const HANDOFFS_READ = 20;
const IN_PROGRESS = ["spec", "tests", "building", "checks", "look", "merge"];
const YOURS = ["spec", "look", "merge"];
const AGENTS = ["tests", "building", "checks"];
// shortcut: `story plan` shows Normal mode's 2 builder slots (skills/orchestrate/notice.md); the idle line reads the profile's `builders`, plan can when that bites
const SLOTS = 2;
const EMPTY = "Nothing open: add a story or pick from the Inbox";

const isOpen = (item) => !theme(item) && !["done", "inbox", "hold"].includes(item.stage) && !require("./list-notes").isPunch(item); // a punch list is in no plan (#917)
const openOf = (list) => (list?.items || []).filter(isOpen);
const afterIds = (item) => (item.after || []).filter((entry) => entry.id !== undefined).map((entry) => entry.id);
// A story's waits: its after links and its spec's Depends on, never itself
const waitsOf = (specs) => (item) => [...new Set([...afterIds(item), ...(specs?.get(item.id)?.depends || [])])].filter((id) => id !== item.id);
/** The open stories that wait on `id` directly */
const waitersOf = (open, id, waitIds = waitsOf()) => open.filter((item) => waitIds(item).includes(id)).map((item) => item.id).sort((a, b) => a - b);
const shortName = (title) => String(title ?? "").split(":")[0].trim().slice(0, 40);
const hasTag = (item, tag) => item.tag === tag;
// The Next order: the stories' own order numbers (no number counts as 0)
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

/** Planning settings and tracks for every reader; pure callers can supply tracks and knobs directly. */
function planningContext(ctx) {
  const config = ctx.config || ctx.store?.config || {};
  // the git-backed profile is read only for a knob the context lacks
  let read = null;
  const profile = () => read ??= (() => {
    const work = require("../lib/config-work").withDefaults(config.work);
    return ctx.store?.root ? require("../lib/workflow-mode").profileOf(ctx.store.root, { ...config, work }) : work.profiles[work.default];
  })();
  const plan = ctx.tracks === undefined && ctx.store?.dir ? require("./tracks").readPlan(ctx.store.dir) : { tracks: ctx.tracks || [] };
  return { ...ctx, config, tracks: (plan.tracks || []).filter((one) => !one.retiredAt),
    planOrder: plan.unreadable ? "gain" : ctx.planOrder ?? profile().planOrder, prepareMinutes: ctx.prepareMinutes ?? profile().prepareMinutes,
    trackNote: plan.unreadable ? "plan.json does not parse: track order unavailable; using gain" : ctx.trackNote };
}

/** The knobs of the clone's profile, read once for one dashboard state (it keeps them on itself) */
const knobsOf = (state) => state.planKnobs ??= (({ planOrder, prepareMinutes }) => ({ planOrder, prepareMinutes }))(planningContext({ store: state.store, config: state.config, tracks: [] }));

/** Pure: the open stories whose linked PR merged (a merged fact) with no start after it (#317) → [{ id, pr }] */
function mergedOf(list, facts, clone = null) {
  return openOf(list).flatMap((item) => {
    if (!merged(item, facts, { clone })) return [];
    const at = Math.max(...(facts || []).filter((one) => one.kind === "merged" && localIdOf(one, clone) === item.id && Number(one.data?.pr) === Number(item.link.pr)).map((one) => Date.parse(one.ts)));
    return startedAfter(item, facts, at, clone) ? [] : [{ id: item.id, pr: item.link.pr }];
  });
}

/** Pure: the path in rank order → { path: [{ id, title, unblocks, minutes, few, shipBlocker }], all (the whole ranking, same entries), cycles: [[ids]] }. ctx: storyEstimate's + specs */
function rankPath(list, ctx = {}) {
  ctx = planningContext(ctx);
  const gone = new Set(mergedOf(list, ctx.facts, ctx.clone).map((one) => one.id));
  const open = openOf(list).filter((item) => !gone.has(item.id));
  const waitIds = waitsOf(ctx.specs);
  const byId = new Map(open.map((item) => [item.id, item]));
  const entries = new Map(open.map((item) => {
    const estimated = storyEstimate(item, ctx);
    const unblocks = waitersOf(open, item.id, waitIds), shipBlocker = hasTag(item, "ship-blocker");
    const because = shipBlocker ? "it blocks every ship" : IN_PROGRESS.includes(item.stage) ? "it is in progress"
      : unblocks.length ? `it blocks ${unblocks.map((id) => `#${id}`).join(", ")}` : item.gain ? `${item.aim || "no aim given"}, ${item.gain} gain for ${estimated.total} min` : "no gain given";
    return [item.id, { id: item.id, title: item.title, unblocks, minutes: estimated.total, few: estimated.few, shipBlocker, because, score: score(item, estimated.total) }];
  }));
  const trackAt = (id) => { const at = ctx.tracks.findIndex((one) => one.stories.includes(id)); return at < 0 ? ctx.tracks.length : at; };
  const batch = require("./batch"), features = batch.featuresOf(list).map((one) => one.id);
  // with a plan: a blocker of either sort first, and after "in progress" the feature's position; without one, as before
  const urgent = (item) => (features.length ? batch.blocker(item) : hasTag(item, "ship-blocker"));
  const featureAt = (item) => { const at = features.findIndex((id) => id === item.id || id === item.parent); return at < 0 ? features.length : at; };
  const key = (item) => {
    const gain = entries.get(item.id).score, track = trackAt(item.id), value = gain === null ? 0 : -gain;
    return [urgent(item) ? 0 : 1, IN_PROGRESS.includes(item.stage) ? 0 : 1, featureAt(item), -entries.get(item.id).unblocks.length,
      ...(ctx.planOrder === "gain" ? [value, track] : [track, value]), gain === null && hasTag(item, "leverage") ? 0 : 1];
  };
  const rank = (a, b) => key(a).reduce((diff, value, at) => diff || value - key(b)[at], 0) || byOrder(a, b) || entries.get(a.id).minutes - entries.get(b.id).minutes || a.id - b.id;
  const ranked = [...open].sort(rank);
  // Depth first in rank order: a story's open waits are placed before it; a wait back into the stack is a cycle
  const placed = [], done = new Set(), stack = [], cycles = [];
  const visit = (item) => {
    if (done.has(item.id)) return;
    const at = stack.indexOf(item.id);
    if (at >= 0) { cycles.push(stack.slice(at)); return; }
    stack.push(item.id);
    for (const dep of waitIds(item).map((id) => byId.get(id)).filter(Boolean).sort(rank)) visit(dep);
    stack.pop();
    done.add(item.id);
    placed.push(item.id);
  };
  ranked.forEach(visit);
  // A cycle's stories leave the path, and so does every story waiting on one that left (placed order: waits come first)
  const looped = new Set(cycles.flat());
  for (const id of placed) if (waitIds(byId.get(id)).some((wait) => looped.has(wait))) looped.add(id);
  // In progress stories and their open waits (placed before them) are always on the path; the cap counts the others
  const kept = placed.filter((id) => !looped.has(id));
  const must = new Set();
  const keep = (id) => { if (must.has(id) || !byId.has(id)) return; must.add(id); waitIds(byId.get(id)).forEach(keep); };
  kept.filter((id) => IN_PROGRESS.includes(byId.get(id).stage)).forEach(keep);
  let others = 0;
  const path = kept.filter((id) => must.has(id) || (others < PATH_SIZE && ++others)).map((id) => entries.get(id));
  const all = kept.map((id) => entries.get(id));
  for (const [at, entry] of path.entries()) {
    const higher = path.slice(at + 1).filter((one) => trackAt(one.id) < trackAt(entry.id)).sort((a, b) => trackAt(a.id) - trackAt(b.id))[0];
    if (higher) entry.because += ` · jumps track ${oneLine(ctx.tracks[trackAt(higher.id)].name)}`;
  }
  return { path, all, cycles };
}

/** Pure: one story per lane, in path order → { you, agents: [ids], testWriter } (null: nothing for that lane); clone: this clone's id */
function parallelNow(path, list, facts, slots, clone = null) {
  const items = (path || []).map((entry) => (list?.items || []).find((item) => item.id === entry.id)).filter(Boolean);
  const written = new Set((facts || []).filter((fact) => fact.kind === "tests-written").map((fact) => localIdOf(fact, clone)));
  const you = items.find((item) => YOURS.includes(item.stage))?.id ?? null;
  const testWriter = items.find((item) => item.stage === "tests" && !written.has(item.id))?.id ?? null;
  const agents = items.filter((item) => AGENTS.includes(item.stage) && written.has(item.id) && !item.agent).map((item) => item.id).slice(0, Math.max(0, slots));
  return { you, agents, testWriter };
}

/** Pure: the open stories off the path that no path story waits on (the parked ones), in Next order; facts: merged ones left out */
function offPath(list, path, facts = [], clone = null) {
  const on = new Set((path || []).map((entry) => entry.id));
  const gone = new Set(mergedOf(list, facts, clone).map((one) => one.id));
  const open = openOf(list);
  const needed = new Set(open.filter((item) => on.has(item.id)).flatMap(afterIds));
  // An in-progress story is always on the path: off it, it merged (Merged, not moved) or sits in a cycle (its own line)
  return open.filter((item) => !on.has(item.id) && !gone.has(item.id) && !needed.has(item.id) && !IN_PROGRESS.includes(item.stage)).sort((a, b) => byOrder(a, b) || a.id - b.id);
}

// A start after `at`: an agent started on the story, or a stage move past To do
const startedAfter = (item, facts, at, clone) => (facts || []).some((fact) => fact.kind === "agent-started" && localIdOf(fact, clone) === item.id && Date.parse(fact.ts) > at)
  || (item.history || []).some((entry) => entry?.stage !== "todo" && Date.parse(entry?.at) > at);

/** Pure: the open stories named in 2+ session hand-offs without a start after them → [{ id, times, line }] */
function postponed(list, session, facts, clone = null) {
  const saved = session && typeof session === "object" ? session : {};
  const handoffs = [...(Array.isArray(saved.history) ? saved.history : []), saved]
    .filter((one) => one && typeof one.text === "string" && Number.isFinite(Date.parse(one.at))).slice(-HANDOFFS_READ);
  const open = openOf(list);
  return open.flatMap((item) => {
    const named = new RegExp(`#${item.id}(?!\\d)`);
    const times = handoffs.filter((one) => named.test(one.text) && !startedAfter(item, facts, Date.parse(one.at), clone)).length;
    if (times < POSTPONED_AFTER) return [];
    const waiting = waitersOf(open, item.id);
    const speeds = hasTag(item, "leverage") ? "every next story" : waiting.map((id) => `#${id}`).join(", ");
    return [{ id: item.id, times, line: `#${item.id} (${shortName(item.title)}): postponed ${times} times${speeds ? `: speeds up ${speeds}` : ""}` }];
  });
}

/** Pure: the clashing path pairs → [{ a, b, files, format }], a < b: a file of one covers a file of the other (shared files
 * left out), or both claim a config FORMAT above `version`; a spec both stories share counts for neither (one spec, one plan) */
function clashesOf(path, specs, { version = 0, shared = [] } = {}) {
  const own = (entry, other) => {
    const keys = new Set((other.sources || []).map((one) => one.key));
    const sources = entry.sources ? entry.sources.filter((one) => !keys.has(one.key)) : [entry];
    return { files: sources.flatMap((one) => one.files).filter((file) => !shared.includes(file)), formats: sources.flatMap((one) => one.formats).filter((n) => n > version) };
  };
  const ids = [...new Set((path || []).map((entry) => entry.id))].filter((id) => specs?.has(id)).sort((a, b) => a - b);
  return ids.flatMap((a, at) => ids.slice(at + 1).flatMap((b) => {
    const [one, two] = [own(specs.get(a), specs.get(b)), own(specs.get(b), specs.get(a))];
    const files = [...new Set(one.files.flatMap((x) => two.files.flatMap((y) => (covers(x, y) ? [y] : covers(y, x) ? [x] : []))))];
    const format = one.formats.filter((n) => two.formats.includes(n)).sort((x, y) => x - y)[0] ?? null;
    return files.length || format !== null ? [{ a, b, files, format }] : [];
  }));
}

const named = (list, id) => `#${id} (${shortName(list.items.find((item) => item.id === id)?.title)})`;
/** Pure: a path story's line, "#id (short name) · <minutes> min · unblocks #a, #b" */
const pathLine = (entry) => `#${entry.id} (${shortName(entry.title)}) · ${entry.minutes} min${entry.shipBlocker ? " · unblocks every ship" : entry.unblocks.length ? ` · unblocks ${entry.unblocks.map((id) => `#${id}`).join(", ")}` : ""}${entry.few ? " · few runs" : ""} · because ${entry.because}`;

/** Prepared minutes on the path, plus the first three missing specs. Tiny routes write tests during their build. */
function preparedLines(path, list, ctx) {
  const { needsSpec } = require("./needs-you"), { needsTests } = require("./cards"), { extensionKinds } = require("./stages");
  const written = new Set((ctx.facts || []).filter((one) => one.kind === "tests-written").map((one) => localIdOf(one, ctx.clone)));
  let minutes = 0;
  const missing = [];
  for (const entry of path) {
    const item = list.items.find((one) => one.id === entry.id);
    if (needsSpec(item, extensionKinds(ctx.config))) { missing.push(entry.id); continue; }
    if (item.route?.path !== "tiny" && needsTests(item, ctx.config) && !written.has(item.id)) continue;
    minutes += entry.minutes;
  }
  return [`Prepared: ${Math.min(minutes, ctx.prepareMinutes)} of ${ctx.prepareMinutes} min`, ...missing.slice(0, 3).map((id) => `  ${named(list, id)}: missing a spec`)];
}

const listed = (files) => (files.length > 3 ? `${files.slice(0, 3).join(", ")} and ${files.length - 3} more` : files.join(", "));
/** Pure: a clash's line, "#a (short name) and #b (short name) both change <files> [and] claim config FORMAT <n>" */
const clashLine = (list, clash) => `${named(list, clash.a)} and ${named(list, clash.b)} both ${[clash.files.length ? `change ${listed(clash.files)}` : "", clash.format !== null ? `claim config FORMAT ${clash.format}` : ""].filter(Boolean).join(" and ")}`;
/** Pure: the path's clashes with the project's config (ctx.config: version, planner.sharedFiles); none without ctx.specs */
const pathClashes = (path, ctx) => (ctx.specs ? clashesOf(path, ctx.specs, { version: ctx.config?.version ?? 0, shared: ctx.config?.planner?.sharedFiles || [] }) : []);

/** Pure: `trickster story plan --path`'s text: Path, Parallel now, Parked, then Merged, not moved, Postponed, Clashes, cycles and
 * Specs not read when any. ctx: storyEstimate's + clone, specs (specs.js's specSources) and config */
function planText(list, session, ctx = {}) {
  if (!openOf(list).length) return EMPTY;
  ctx = planningContext(ctx);
  const { path, cycles } = rankPath(list, ctx); // ctx is complete now: no second profile read
  const gone = mergedOf(list, ctx.facts, ctx.clone);
  const clashes = pathClashes(path, ctx);
  const lanes = parallelNow(path, list, ctx.facts, SLOTS, ctx.clone);
  const late = postponed(list, session, ctx.facts, ctx.clone);
  const parked = offPath(list, path, ctx.facts, ctx.clone);
  const bare = ctx.specs ? openOf(list).filter((item) => ctx.specs.get(item.id) && !ctx.specs.get(item.id).files.length) : []; // old cards (story #742)
  const stale = require("./stale-specs").pending(ctx.store, openOf(list));
  return [
    `Path (by ${ctx.planOrder})`, ...path.map((entry, at) => `  ${at + 1}. ${pathLine(entry)}`),
    "Parallel now", `  you: ${lanes.you === null ? "none" : named(list, lanes.you)}`,
    `  agents (${SLOTS} slots): ${lanes.agents.map((id) => named(list, id)).join(", ") || "none"}`,
    `  test-writer: ${lanes.testWriter === null ? "none" : named(list, lanes.testWriter)}`,
    ...preparedLines(path, list, ctx), ...(ctx.trackNote ? [ctx.trackNote] : []),
    "Parked", ...(parked.length ? parked.map((item) => `  ${named(list, item.id)}`) : ["  none"]),
    ...(gone.length ? ["Merged, not moved", ...gone.map((one) => `  ${named(list, one.id)}: PR #${one.pr} merged: move it (story set ${one.id} --stage done)`)] : []),
    ...(late.length ? ["Postponed", ...late.map((one) => `  ${one.line}`)] : []),
    ...(clashes.length ? ["Clashes", ...clashes.map((clash) => `  ${clashLine(list, clash)}`)] : []),
    ...cycles.map((cycle) => `Cycle in after: ${cycle.map((id) => `#${id}`).join(" → ")}: never planned until one wait goes (story set <id> --after none)`),
    ...(bare.length ? [`${bare.length} open ${bare.length === 1 ? "story declares" : "stories declare"} no Touches: ${bare.map((item) => `#${item.id}`).join(", ")}`] : []),
    ...(ctx.specs?.note ? [`Specs not read: ${ctx.specs.note}`] : []),
    ...(stale.length ? [`Stale: ${stale.map(({ item }) => named(list, item.id)).join(", ")}`] : []),
  ].join("\n");
}

/**
 * Pure: "Idle slot: #<id> is ready", one per free builder slot (the profile's `builders`, Away 1, less the running) with a
 * ready story: in parallelNow's agents on the path, then a tiny-route story with a saved card (hasCard) and no agent
 */
function idleLines(list, { facts = [], clone = null, mode = "Normal", running = 0, hasCard = () => false, store, config, builders, ...knobs } = {}) {
  const profiles = (config?.work || require("../lib/config-work").DEFAULTS).profiles;
  const own = builders ?? profiles[mode.toLowerCase()]?.builders ?? SLOTS; // 0: no builder agent, away or not
  const free = own ? Math.max(0, (mode === "Away" ? 1 : own) - running) : 0;
  if (!free || !openOf(list).length) return [];
  const { path } = rankPath(list, { facts, clone, store, config, ...knobs });
  const ready = parallelNow(path, list, facts, Infinity, clone).agents;
  for (const item of openOf(list)) if (item.route?.path === "tiny" && !item.agent && !ready.includes(item.id) && hasCard(item.id)) ready.push(item.id);
  return ready.slice(0, free).map((id) => `Idle slot: #${id} is ready`);
}

module.exports = { knobsOf, PATH_SIZE, SLOTS, idleLines, isOpen, shortName, rankPath, mergedOf, clashesOf, pathClashes, parallelNow, offPath, postponed, pathLine, planText };
