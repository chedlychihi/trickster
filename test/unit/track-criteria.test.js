// #855 (docs/specs/track-criteria.md, Test plan "Rules" and journey plan-unchanged): the score, the ranking of the path in
// both orders, the because, the head, the two knobs and the subagent gate. Pure rules on a fake list, nothing read from disk.
// Choices of these tests (the spec names the behaviour, not the API): `scripts/story/criteria.js` exports
// `AIMS`, `GAINS` and `score(item, minutes)` (a number, null for a story without a gain); `rankPath` and `planText` take
// `ctx.tracks` (plan.json's tracks: [{ id, name, stories, retiredAt }]) and `ctx.planOrder` ("track" | "gain", default
// "track"); a path entry's line is `pathLine(entry)`, which ends with its because. A story's fields are `aim` and `gain`.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT, PIN } = require("../helpers/project");

const T = { timeout: 120000 };
const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const NOW = Date.parse("2026-12-12T10:00:00Z");
const story = (id, fields = {}) => ({ id, title: `Story ${id}`, kind: "fix", stage: "todo", size: "S", ...fields });
const waits = (...ids) => ({ after: ids.map((id) => ({ id })) });
const track = (id, stories, name = id.toUpperCase()) => ({ id, name, direction: `Why ${id}`, stories, retiredAt: null });
const rank = (items, ctx = {}) => lib("story", "planner.js").rankPath({ items }, { facts: [], now: NOW, ...ctx });
const ids = (items, ctx) => rank(items, ctx).path.map((entry) => entry.id);
const lineOf = (items, id, ctx) => lib("story", "planner.js").pathLine(rank(items, ctx).path.find((entry) => entry.id === id));
const configOf = (extra = {}) => lib("lib", "config.js").withDefaults({ version: lib("lib", "config.js").FORMAT, trickster: PIN, ...extra });

test("score: 1, 3 or 6 for small, medium or large over the minutes; none without a gain", T, () => {
  const { score, AIMS, GAINS } = lib("story", "criteria.js");
  assert.deepEqual([...AIMS], ["ship", "build", "early", "cheap"]);
  assert.deepEqual([...GAINS], ["small", "medium", "large"]);
  assert.equal(score({ gain: "small" }, 20), 1 / 20);
  assert.equal(score({ gain: "medium" }, 30), 3 / 30);
  assert.equal(score({ gain: "large" }, 60), 6 / 60);
  assert.equal(score({}, 30), null);
});

test("score: minutes under 10 count as 10", T, () => {
  const { score } = lib("story", "criteria.js");
  assert.equal(score({ gain: "large" }, 4), score({ gain: "large" }, 10));
  assert.equal(score({ gain: "large" }, 0), 6 / 10);
  assert.ok(score({ gain: "large" }, 11) < score({ gain: "large" }, 10));
});

const LIST = [story(1, { gain: "small" }), story(2, { gain: "medium" }), story(3, { gain: "large" }), story(4), story(5, { gain: "large" })];
const TRACKS = [track("a", [1, 2]), track("b", [3])];

test("order track: track order, the score inside a track, then the stories in no track, scored before unscored", T, () => {
  assert.deepEqual(ids(LIST, { tracks: TRACKS, planOrder: "track" }), [2, 1, 3, 5, 4]);
});

test("order gain: the score over all tracks, a tie by track order", T, () => {
  assert.deepEqual(ids(LIST, { tracks: TRACKS, planOrder: "gain" }), [3, 5, 2, 1, 4]);
});

test("order: track is the default order", T, () => {
  assert.deepEqual(ids(LIST, { tracks: TRACKS }), [2, 1, 3, 5, 4]);
});

test("order gain: the score divides by the estimate, so a short story beats a long one of the same gain", T, () => {
  const items = [story(1, { size: "L", gain: "medium", order: 1 }), story(2, { size: "S", gain: "medium", order: 2 })];
  assert.deepEqual(ids(items, { tracks: [], planOrder: "gain" }), [2, 1]);
});

test("order: a story without a gain ranks after the scored ones, in today's order", T, () => {
  const items = [story(1, { order: 1 }), story(2, { order: 2 }), story(3, { gain: "small", order: 3 })];
  assert.deepEqual(ids(items, { tracks: [track("a", [1, 2, 3])] }), [3, 1, 2]);
});

test("order: a story in progress keeps its place before a story others wait on and before scored ones", T, () => {
  const items = [story(1), story(2, { stage: "building" }), story(3, waits(1)), story(4, waits(1)), story(5, { gain: "large" })];
  const order = ids(items, { tracks: [track("a", [5])] });
  assert.equal(order[0], 2, `in progress first: ${order}`);
  assert.ok(order.indexOf(1) < order.indexOf(5), `a story others wait on before the rest: ${order}`);
});

test("order: a ship-blocker leads, even before a story in progress", T, () => {
  const items = [story(1, { stage: "building" }), story(2, { tag: "ship-blocker", gain: "small" }), story(3, { gain: "large" })];
  assert.equal(ids(items, { tracks: [] })[0], 2);
});

test("order: a story never comes before one it waits on, whatever its score", T, () => {
  const items = [story(1, { gain: "large", ...waits(2) }), story(2)];
  assert.deepEqual(ids(items, { tracks: [track("a", [1, 2])], planOrder: "gain" }), [2, 1]);
});

test("order: the blocker of a story in a higher track goes first and its line says it jumped that track", T, () => {
  const items = [story(1, { gain: "large", ...waits(9) }), story(2, { gain: "large" }), story(9, { gain: "small" })];
  const ctx = { tracks: [track("alpha", [1], "Alpha"), track("beta", [2, 9], "Beta")] };
  assert.deepEqual(ids(items, ctx), [9, 1, 2]);
  assert.match(lineOf(items, 9, ctx), /jumps track Alpha/);
});

test("order: the leverage tag counts only for a story without a gain", T, () => {
  const items = [story(1, { order: 1 }), story(2, { tag: "leverage", order: 2 }), story(3, { tag: "leverage", gain: "small", order: 3 }), story(4, { gain: "large", order: 4 })];
  const order = ids(items, { tracks: [] });
  assert.ok(order.indexOf(4) < order.indexOf(3), `a leverage story with a gain does not jump a larger gain: ${order}`);
  assert.ok(order.indexOf(2) < order.indexOf(1), `leverage still leads the stories without a gain: ${order}`);
});

test("because: each path line ends with its reason", T, () => {
  const items = [story(1, { aim: "ship", gain: "large" }), story(2), story(3, waits(2)), story(4, { stage: "building" })];
  const ctx = { tracks: [] };
  const path = rank(items, ctx).path;
  const base = (id) => path.find((entry) => entry.id === id);
  assert.match(lineOf(items, 1, ctx), new RegExp(`because ship, large gain for ${base(1).minutes} min$`));
  assert.match(lineOf(items, 2, ctx), /because it blocks #3$/);
  assert.match(lineOf(items, 4, ctx), /because it is in progress$/);
  assert.match(lineOf(items, 3, ctx), /because no gain given$/);
});

test("head: Path (by track) by default, Path (by gain) when the profile says gain", T, () => {
  const list = { items: [story(1, { gain: "small" })] };
  const text = (planOrder) => lib("story", "planner.js").planText(list, null, { facts: [], now: NOW, tracks: [], ...(planOrder ? { planOrder } : {}) });
  assert.match(text(), /^Path \(by track\)$/m);
  assert.match(text("track"), /^Path \(by track\)$/m);
  assert.match(text("gain"), /^Path \(by gain\)$/m);
});

test("plan-unchanged: no gains, no tracks, nothing in progress: today's order, each line today's apart from the because", T, () => {
  const items = [story(1, { size: "L" }), story(2, { size: "S" }), story(3, { size: "M", ...waits(2) })];
  const path = rank(items, { tracks: [] }).path;
  assert.deepEqual(path.map((entry) => entry.id), [2, 3, 1], "the unblocking story first, then the smaller estimate");
  for (const entry of path) {
    const line = lib("story", "planner.js").pathLine(entry);
    const today = `#${entry.id} (Story ${entry.id}) · ${entry.minutes} min${entry.unblocks.length ? ` · unblocks ${entry.unblocks.map((id) => `#${id}`).join(", ")}` : ""}${entry.few ? " · few runs" : ""}`;
    assert.ok(line.startsWith(today), `${line} starts with ${today}`);
    assert.ok(line.length > today.length, `${line} ends with a because`);
  }
});

test("knobs: planOrder track|gain (default track) and prepareMinutes 0-1440 (default 180) in every profile", T, () => {
  const { work } = configOf();
  for (const name of ["light", "normal", "turbo", "night"]) assert.deepEqual([work.profiles[name].planOrder, work.profiles[name].prepareMinutes], ["track", 180], name);
  const errors = (knobs) => lib("lib", "config.js").validateConfig({ version: lib("lib", "config.js").FORMAT, trickster: PIN, work: { profiles: { normal: knobs } } });
  for (const good of [{ planOrder: "gain" }, { planOrder: "track" }, { prepareMinutes: 0 }, { prepareMinutes: 1440 }]) assert.deepEqual(errors(good), [], JSON.stringify(good));
  for (const bad of [{ planOrder: "fast" }, { prepareMinutes: -1 }, { prepareMinutes: 1441 }, { prepareMinutes: 1.5 }]) assert.ok(errors(bad).length, JSON.stringify(bad));
});

test("an agent's write of a track stays refused, the new decline and keep too; the loose list is a read", T, () => {
  const { refusal } = lib("hooks", "fact-guard.js");
  for (const write of ['track decline "Angle X"', "track keep alpha", "track add x --direction d"]) {
    assert.match(String(refusal(`trickster story ${write}`)), /Tracks and plan notes are the owner's/, write);
  }
  assert.equal(refusal("trickster story track loose"), null);
});
