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

// The computed rank is gone (#1191 values 1 and 10): the score is kept, it orders nothing and planOrder is read by nothing
test("order: gain, tracks, planOrder, leverage and a ship-blocker move no story: the path is the list's order", T, () => {
  const items = [story(1, { gain: "small" }), story(2, { gain: "large", ...waits(5) }), story(3, { tag: "leverage" }), story(4, { tag: "ship-blocker" }), story(5, { gain: "large" })];
  const tracks = [track("a", [5, 4]), track("b", [3])];
  for (const planOrder of [undefined, "track", "gain"]) assert.deepEqual(ids(items, { tracks, planOrder }), [1, 2, 3, 4, 5], String(planOrder));
});

test("because: each path line ends with its reason", T, () => {
  const items = [story(1, { tag: "ship-blocker" }), story(2), story(3, waits(2)), story(4, { stage: "building" })];
  assert.match(lineOf(items, 1), /because it blocks every ship$/);
  assert.match(lineOf(items, 2), /because it blocks #3$/);
  assert.match(lineOf(items, 4), /because it is in progress$/);
  assert.match(lineOf(items, 3), /because it is next in the list$/);
});

test("head: the path's head names the list's order, whatever the old planOrder says", T, () => {
  const list = { items: [story(1, { gain: "small" })] };
  for (const planOrder of [undefined, "track", "gain"]) {
    assert.match(lib("story", "planner.js").planText(list, null, { facts: [], now: NOW, planOrder }), /^Path \(the list's order\)$/m, String(planOrder));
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
