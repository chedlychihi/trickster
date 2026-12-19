// #1005 part A (docs/specs/plan-upkeep.md, Spec values 3 and 4, Rollout): the config format 18 step places the open stories that
// have no track (a part into its parent's track, the rest into General, the overflow of the 60-story and 9-track limits left
// unfiled, never dropped); a second run changes no byte; `tracks.<id>.paths` and `.words` are valid config. A temp project
// (spaces, non-ASCII letters) and the step run in-process on its state folder.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify, story, main } = require("../helpers/simplify");
const { MIGRATIONS } = require("../../scripts/lib/migrations");
const { FORMAT, validateConfig } = require("../../scripts/lib/config");

const T = { timeout: 120000 };
const step = () => {
  const found = MIGRATIONS.find((one) => one.to === 18 && typeof one.state === "function");
  assert.ok(found, "MIGRATIONS has no step `to: 18` that migrates the state");
  return found;
};
const track = (id, stories = []) => ({ id, name: id, direction: `Why ${id}`, stories, retiredAt: null });

/** story #1 (the seed) and `items`; plan.json holds `tracks`; p.migrate() runs the step and returns its notice */
function fixture(t, items, tracks = []) {
  const p = simplify(t);
  p.seed([p.list().items[0], ...items]);
  p.planFile = path.join(p.state, "plan.json");
  fs.writeFileSync(p.planFile, JSON.stringify({ version: 1, tracks, needs: [] }, null, 2));
  p.plan = () => JSON.parse(fs.readFileSync(p.planFile, "utf8"));
  p.raw = () => `${fs.readFileSync(p.listFile, "utf8")}\n${fs.readFileSync(p.planFile, "utf8")}`;
  p.homeOf = (id) => p.plan().tracks.find((one) => !one.retiredAt && one.stories.includes(id))?.id ?? null;
  p.migrate = () => step().state(p.state);
  return p;
}

test("format: the config format is at least 18 and MIGRATIONS has one `to: 18` step", () => {
  assert.ok(FORMAT >= 18);
  assert.equal(MIGRATIONS.filter((one) => one.to === 18).length, 1);
  assert.ok(step().notice, "it says what it did");
});

test("migration: a trackless part goes to its parent's track, the other open stories and ideas to General; a placed and a closed story stay", T, (t) => {
  const p = fixture(t, [main(2), story(3, { parent: 2 }), story(4, { inbox: true, doneWhen: [] }), story(5), story(6, { doneAt: "2026-11-21T10:00:00.000Z" })], [track("alpha", [2, 5])]);
  assert.ok(p.migrate(), "it prints a notice");
  assert.equal(p.homeOf(3), "alpha", "a part: its parent's track");
  assert.equal(p.homeOf(1), "general");
  assert.equal(p.homeOf(4), "general", "an idea too");
  assert.equal(p.homeOf(5), "alpha", "already placed: untouched");
  assert.equal(p.homeOf(6), null, "closed: not placed");
  assert.equal(p.plan().tracks.filter((one) => one.id === "general").length, 1);
  assert.deepEqual(p.list().items.map((one) => one.id), [1, 2, 3, 4, 5, 6], "no story removed or added");
});

test("migration: a second run changes no byte and prints nothing", T, (t) => {
  const p = fixture(t, [story(2), story(3, { inbox: true, doneWhen: [] })]);
  p.migrate();
  const once = p.raw();
  assert.equal(p.migrate() || null, null);
  assert.equal(p.raw(), once);
});

test("migration: 61 trackless stories fill General to its 60 and leave one unfiled, none dropped", T, (t) => {
  const p = fixture(t, Array.from({ length: 60 }, (_, i) => story(i + 2)));
  p.migrate();
  const general = p.plan().tracks.find((one) => one.id === "general");
  assert.equal(general.stories.length, 60);
  assert.equal(p.list().items.length, 61, "nothing dropped");
  assert.equal(p.list().items.filter((one) => p.homeOf(one.id) === null).length, 1, "one story has no room");
  const once = p.raw();
  p.migrate();
  assert.equal(p.raw(), once, "the overflow stays as it is on the next run");
});

test("migration: with 9 tracks and none named General no tenth track is made; the stories stay unfiled", T, (t) => {
  const nine = Array.from({ length: 9 }, (_, i) => track(`t${i + 1}`));
  const p = fixture(t, [story(2), story(3)], nine);
  p.migrate();
  assert.equal(p.plan().tracks.length, 9);
  assert.equal(p.list().items.length, 3);
  assert.deepEqual([1, 2, 3].map((id) => p.homeOf(id)), [null, null, null]);
});

test("config: tracks.<id>.paths and .words are valid; a non-list or a non-string word is refused", () => {
  const base = { version: 1, trickster: "1.0.0" };
  assert.deepEqual(validateConfig({ ...base, tracks: { alpha: { paths: ["scripts/hooks/**"], words: ["hook"] }, beta: { words: ["dashboard"] } } }), []);
  assert.notDeepEqual(validateConfig({ ...base, tracks: { alpha: { paths: "scripts/**" } } }), []);
  assert.notDeepEqual(validateConfig({ ...base, tracks: { alpha: { words: [3] } } }), []);
});
