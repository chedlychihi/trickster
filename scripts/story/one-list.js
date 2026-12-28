// One list with a line (#1191, docs/specs/story-list-line.md): every entry that is no idea has a whole `order` of its own,
// and `line { order, goal, until, at }` says how far the plan goes. Pure rules; store.js reads and saves.
// Tests: test/unit/one-list.test.js, test/story/one-list.test.js.
const path = require("node:path");
const { readState } = require("../lib/state-read");
const { IN_FLIGHT } = require("./stages");

const VERSION = 4; // the list format with one order and a line
const at = (now) => new Date(now).toISOString();
const placed = (item) => !item.inbox;
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id - b.id;
const blocker = (item) => item.tag === "ship-blocker" || item.kind === "hotfix";

/** Every entry that is no idea, in the one order */
const sorted = (list) => list.items.filter(placed).sort(byOrder);
/** The plan: the entries above the line; without a line the whole list */
const aboveLine = (list) => sorted(list).filter((item) => !list.line || item.order < list.line.order);
/** Above the line by itself (no line: everything) */
const isAbove = (list, item) => !list.line || (placed(item) && item.order < list.line.order);

/** The tracks as readers know them: each with the ids of its stories in the one order */
function tracksOf(list) {
  const stories = [...sorted(list), ...list.items.filter((item) => item.inbox).sort((a, b) => a.id - b.id)]; // an idea filed in a track is listed there
  return (list.tracks || []).map((track) => ({ ...track, stories: track.retiredAt ? [] : stories.filter((item) => item.track === track.id).map((item) => item.id) }));
}

/** The current stretch's stories in list order, each { item, done }: what the count and the dashboard's steps share; a line is set */
function stretchOf(list, facts = list.facts || []) {
  const merged = new Map(facts.filter(require("./facts").isWork).map((fact) => [String(fact.story).replace(/^[a-z]-/, ""), fact.ts]));
  const since = Date.parse(list.line.at);
  const stateOf = (item) => (item.stage !== "done" && !item.resolution ? "open"
    : ["done", "answered"].includes(item.resolution?.kind ?? "done") && Date.parse(item.doneAt || merged.get(String(item.id))) > since ? "done" : null);
  return aboveLine(list).flatMap((item) => (stateOf(item) ? [{ item, done: stateOf(item) === "done" }] : []));
}

/** { done, all } of the current stretch (value 3); null without a line. Each story counts once */
function countOf(list, facts = list.facts || []) {
  if (!list.line) return null;
  const stories = stretchOf(list, facts);
  return { done: stories.filter((one) => one.done).length, all: stories.length };
}

/** plan.json of a list of format 3; { unreadable } when it does not parse. A committed placement wins while plan.json is as before it */
function oldPlan(dir, list) {
  try {
    const raw = { version: 1, tracks: [], needs: [], ...readState(path.join(dir, "plan.json"), {}) };
    // a placement saved with the list wins while plan.json is still as it was before it (#1005)
    const saved = list?.trackPlacement, plan = saved && JSON.stringify(raw) === JSON.stringify(saved.before) ? saved.plan : raw;
    if (!Array.isArray(plan.tracks) || !plan.tracks.every((one) => typeof one?.id === "string" && Array.isArray(one.stories)) || !Array.isArray(plan.needs)) throw new Error("invalid plan structure");
    return plan;
  } catch (error) { return { unreadable: true, error }; }
}

/** The old list (format 3) and plan.json as one list (story-list-line-data.md, "Conversion"); a new list comes back as it is */
function convert(list, plan = {}) {
  if (list.version >= VERSION) return list;
  const { batch, lastBatch, trackPlacement, ...rest } = list;
  const items = list.items.map(({ feature, filedInBatch, outsideBatch, ...item }) => {
    if (feature && item.level === "main" && !list.items.some((one) => one.parent === item.id)) item.level = "story"; // a picked feature without parts is a story again
    return item;
  });
  const byId = new Map(items.map((item) => [item.id, item]));
  const old = [...items].sort(byOrder);
  const sequence = [], seen = new Set();
  const put = (id) => {
    const item = byId.get(id);
    if (!item || seen.has(id)) return;
    seen.add(id);
    if (placed(item)) sequence.push(item); // a listed idea stays one; its parts stand at its place
    for (const part of old) if (part.parent === id) put(part.id);
  };
  const tracks = (plan.tracks || []).map(({ stories, ...track }) => track);
  const active = (plan.tracks || []).filter((track) => !track.retiredAt);
  for (const item of old) if (item.tag === "ship-blocker" && item.stage !== "done" && !item.resolution) put(item.id);
  (batch?.ids || []).forEach(put);
  for (const step of plan.goal?.steps || []) if (step.story && !step.done) put(step.story);
  const above = sequence.length;
  active.forEach((track) => track.stories.forEach(put));
  [...items].sort((a, b) => a.id - b.id).forEach((item) => put(item.id));
  for (const track of active) for (const id of track.stories) if (byId.has(id)) byId.get(id).track ??= track.id;
  for (const change of batch?.changes || []) if (change.type === "joined" && byId.has(change.id)) byId.get(change.id).joined = { at: change.at, why: change.why };
  sequence.forEach((item, index) => { item.order = index + 1; });
  for (const item of items) if (!placed(item)) delete item.order;
  let next = list.next ?? Math.max(0, ...items.map((item) => item.id)) + 1;
  for (const step of plan.goal?.steps || []) {
    if (step.story || step.pr || step.done || !step.text) continue;
    const when = batch?.at || at(0);
    items.push({ id: next, title: step.text, details: "", kind: "chore", level: "story", inbox: true, milestone: null, doneWhen: [], log: [], steps: [], nextStep: 1, needs: null, agent: null, link: null, by: "you", addedAt: when, updatedAt: when, touchedAt: when, doneAt: null });
    next += 1;
  }
  return {
    ...rest, version: VERSION, next, items, tracks, needs: plan.needs || [], ...(plan.declined ? { declined: plan.declined } : {}),
    // `name`: the batch's name stays the dashboard's title of this stretch (value 8: every field keeps its meaning)
    ...(batch ? { line: { order: above + 0.5, goal: batch.goal || batch.name, ...(batch.goal && batch.name ? { name: batch.name } : {}), at: batch.at } } : {}),
  };
}

/** New entries take their place (value 5), ideas lose theirs, the numbers are dealt again, the line stays
 * between the same neighbours; who comes above the line one by one is marked `joined`. → { list } or a refusal */
function settle(before, list, { agent, why, now = Date.now(), lineMoved = false } = {}) {
  if (!(list.version >= VERSION)) return { list };
  const prior = new Map(before.items.map((item) => [item.id, item]));
  const items = list.items.map((item) => ({ ...item }));
  const byId = new Map(items.map((item) => [item.id, item]));
  const fresh = (item) => !prior.has(item.id) || Boolean(prior.get(item.id).inbox);
  const sequence = items.filter((item) => placed(item) && !fresh(item)).sort(byOrder);
  const LINE = { line: true };
  if (list.line) sequence.splice(sequence.filter((item) => item.order < list.line.order).length, 0, LINE);
  const done = (item) => item.stage === "done" || Boolean(item.resolution);
  const insert = (item) => {
    let after = -1;
    if (item.track) sequence.forEach((one, index) => { if (one.track === item.track && !done(one)) after = index; });
    if (after < 0) sequence.push(item);
    else sequence.splice(Math.max(after, sequence.indexOf(LINE)) + 1, 0, item); // a new story never lands above the line
  };
  for (const item of items.filter((one) => placed(one) && fresh(one)).sort((a, b) => a.id - b.id)) if (!sequence.includes(item)) insert(item);
  let order = 0, line = list.line;
  for (const entry of sequence) {
    if (entry === LINE) line = { ...list.line, order: order + 0.5 };
    else entry.order = ++order;
  }
  for (const item of items) if (!placed(item)) delete item.order;
  const result = { ...list, items, ...(line ? { line } : {}) };
  if (!line || !before.line || lineMoved) return { list: result };
  const was = new Set(aboveLine(before).map((item) => item.id));
  for (const item of items) {
    if (!isAbove(result, item)) { delete item.joined; continue; }
    if (was.has(item.id) || done(item)) continue;
    if (agent) return { status: 403, error: `#${item.id} would come above the line: only the main conversation adds work to the plan` };
    const accepted = prior.get(item.id)?.inbox;
    const reason = String(why || "").trim() || (accepted ? "taken out of the Inbox" : "");
    item.joined = { at: at(now), why: reason || "added above the line" };
  }
  return { list: result };
}

/** A story put `first`, `before` another or last above the line (`above`) */
function move(list, id, { first, before, above }, { now = Date.now() } = {}) {
  const item = list.items.find((one) => one.id === id);
  if (!item) return { status: 404, error: `No story #${id}` };
  if (!placed(item)) return { status: 400, error: `#${id} is an idea: it has no place in the list (trickster story idea list)` };
  if (item.stage === "done") return { status: 409, error: `#${id} is done: it has left the list` };
  const all = sorted(list);
  const block = all.filter((one) => one.id === id);
  const rest = all.filter((one) => one.id !== id);
  let index = 0, side = list.line ? rest.filter((one) => one.order < list.line.order).length : rest.length, line = side;
  if (before !== undefined) {
    index = rest.findIndex((one) => one.id === before);
    if (index < 0) return { status: 404, error: `#${before} is not another story of the list` };
  } else if (above) {
    if (!list.line) return { status: 409, error: "No line is set: trickster story line after <id>" };
    index = side;
  } else if (!first) return { status: 400, error: 'Usage: trickster story move <id> first | --before <id> | above --why "<reason>"' };
  if (above || first || (list.line && rest[index].order < list.line.order)) line += block.length;
  rest.splice(index, 0, ...block);
  const orders = new Map(rest.map((one, position) => [one.id, position + 1]));
  const items = list.items.map((one) => (orders.has(one.id) ? { ...one, order: orders.get(one.id), ...(one.id === id ? { updatedAt: at(now), touchedAt: at(now) } : {}) } : one));
  const next = { ...list, items, ...(list.line ? { line: { ...list.line, order: line + 0.5 } } : {}) };
  return { status: 200, list: next, item: items.find((one) => one.id === id) };
}

/** The named stories back on their side of the line (`sides`: id → above), at its edge; every number dealt anew */
function sided(list, sides) {
  if (!list.line) return list;
  const all = sorted(list), wrong = all.filter((one) => sides.has(one.id) && isAbove(list, one) !== sides.get(one.id));
  const rest = all.filter((one) => !wrong.includes(one)), cut = rest.filter((one) => isAbove(list, one)).length;
  const up = wrong.filter((one) => sides.get(one.id));
  rest.splice(cut, 0, ...up, ...wrong.filter((one) => !sides.get(one.id)));
  const orders = new Map(rest.map((one, index) => [one.id, index + 1]));
  return { ...list, items: list.items.map((one) => (orders.has(one.id) ? { ...one, order: orders.get(one.id) } : one)), line: { ...list.line, order: cut + up.length + 0.5 } };
}

/** `line after <id>`: a stretch begins when there was no line, nothing open stood above it, or with `fresh` */
function setLine(list, id, { goal, until, fresh }, { now = Date.now() } = {}) {
  const all = sorted(list);
  const item = all.find((one) => one.id === id);
  if (!item) return { status: 404, error: `No story #${id} in the list` };
  if (goal !== undefined && (!goal.trim() || [...goal.trim()].length > 120)) return { status: 400, error: "A goal is one sentence of 1 to 120 characters" };
  const old = list.line;
  const begins = fresh || !old || !aboveLine(list).some((one) => one.stage !== "done");
  const line = {
    ...(begins ? {} : old),
    ...(goal !== undefined ? { goal: goal.trim(), name: undefined } : {}),
    ...(until !== undefined ? { until } : {}),
    at: begins ? at(Math.max(now, Date.parse(old?.at || 0) + 1 || 0)) : old.at,
  };
  line.order = item.order + 0.5;
  return { status: 200, list: { ...list, line }, item, lineMoved: true };
}

/** The stories in flight (Tests, Build, Checks, or an agent), `except` left out: a story with several lines running counts once.
 * One that ship made for a small fix holds no start (#1467) */
const inFlight = (list, except) => list.items.filter((item) => (IN_FLIGHT.includes(item.stage) || item.agent) && item.stage !== "done" && item.id !== except && item.by !== "ship");

/** The overall cap of stories in flight (#813 value 13): { cap, profile, knob } from, first that applies, (a) the active profile's `stories` set in
 * the config, (b) for normal only an explicit `stories.caps.inFlight`, (c) the profile's built-in value; read at every start, never cached */
function storyCap(config, root, named) {
  const WM = require("../lib/workflow-mode");
  const work = config?.work || require("../lib/config").withDefaults({}).work;
  const name = named ?? (root ? WM.profileName(root, { work }) : work.default);
  const legacy = config?.stories?.caps?.inFlight;
  if (name === "normal" && legacy !== undefined && !work.storiesSet?.includes("normal")) return { cap: legacy, profile: name, knob: "stories.caps.inFlight" };
  return { cap: work.profiles[name].stories, profile: name, knob: `work.profiles.${name}.stories` };
}

/** The cap a start of `item` would break: { cap, reason } naming inFlight and the stories in flight, else null (a story already in flight is no new start) */
function heldBy(list, item, config, root) {
  if (!item || IN_FLIGHT.includes(item.stage)) return null;
  const ids = (stories) => stories.map((one) => `#${one.id}`).join(", ");
  // #973: a story whose diff is short holds no start; git is asked only when a cap is full
  const short = (one) => one.link?.branch && require("../checks/short-path").isShort(root, { config }, one.link.branch);
  const counted = (stories, cap) => (!root || stories.length < cap ? stories : stories.filter((one) => !short(one)));
  const { cap, profile, knob } = storyCap(config, root), all = counted(inFlight(list, item.id), cap);
  return all.length >= cap ? { cap: "inFlight", knob, reason: `${all.length}/${cap} in flight (${ids(all)}; profile ${profile}: ${knob})` } : null;
}

module.exports = { inFlight, storyCap, heldBy, VERSION, placed, blocker, sorted, aboveLine, isAbove, tracksOf, countOf, stretchOf, oldPlan, convert, settle, move, sided, setLine };
