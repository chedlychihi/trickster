// Story management, PR 1: the pure rules (docs/specs/story-management.md, Test plan "Rules"): the FORMAT 2 fields of a
// new story, the to-do step limits, the new facts and how they apply, the config keys and their defaults. Existing
// functions are extended, so each variant is tested through them (addStory, stepStory, applyFacts, problemOf, withDefaults).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

const lib = (dir, name) => require(path.join(ROOT, "scripts", dir, `${name}.js`));
const NOW = Date.parse("2026-11-25T10:00:00.000Z");
const iso = (ms) => new Date(ms).toISOString();
const listOf = (...stories) => stories.reduce((list, fields) => {
  const done = lib("story", "stories").addStory(list, fields, { by: "claude", now: NOW });
  assert.ok(done.list, done.error);
  return done.list;
}, lib("story", "stories").emptyList());
const fact = (story, kind, data = {}, extra = {}) => ({ ts: iso(NOW + 60000), story: String(story), kind, by: "you", data, ...extra });
const stageOf = (item) => lib("story", "stages").stageOf(item); // derived since #438 Fix 7: a resolution is Done, the hold flag On hold
const apply = (list, ...facts) => lib("story", "sync").applyFacts(list, facts, { now: NOW + 60000 }).list;

test("fields: a new story is level story with a milestone, Done when, a log and touchedAt; an item of an older list reads the same", () => {
  const { addStory, normalize, emptyList } = lib("story", "stories");
  const item = listOf({ title: "Cart", doneWhen: ["A buyer can pay", "The order is saved"] }).items[0];
  assert.deepEqual([item.level, item.milestone, item.doneWhen, item.log, item.touchedAt], ["story", null, ["A buyer can pay", "The order is saved"], [], iso(NOW)]);
  assert.deepEqual(listOf({ title: "Plain" }).items[0].doneWhen, []);
  const old = normalize({ version: 1, next: 2, items: [{ id: 1, title: "Old", stage: "todo", steps: [] }] }).items[0];
  assert.deepEqual([old.level, old.doneWhen, old.log, old.milestone], ["story", [], [], null], "a list without the fields still reads");
  assert.match(addStory(emptyList(), { title: "x", doneWhen: ["a", "b", "c", "d", "e", "f"] }, { now: NOW }).error, /5/);
  assert.match(addStory(emptyList(), { title: "x", doneWhen: ["y".repeat(121)] }, { now: NOW }).error, /120/);
});

test("steps: the text stored whole up to 2000 code points (#345); 10 open steps at most (#313), the 11th refused naming split or park; a step touches the story", () => {
  const { stepStory } = lib("story", "stories");
  let list = listOf({ title: "Cart", doneWhen: ["the cart works"] });
  const long = `${"Wire the order form ".repeat(7)}end`;
  assert.ok(long.length > 120);
  const step = stepStory(list, 1, { add: long, type: "task", serves: 1 }, { now: NOW + 1000 });
  assert.ok(step.list, step.error);
  assert.equal(step.item.steps[0].text, long);
  assert.equal(step.item.steps[0].details, undefined);
  assert.equal(step.item.touchedAt, iso(NOW + 1000));
  const short = stepStory(list, 1, { add: "write it", type: "task", serves: 1 }, { now: NOW }).item.steps[0];
  assert.equal(short.details, undefined);
  assert.equal(typeof short.addedAt, "string");
  for (let index = 0; index < 10; index += 1) list = stepStory(list, 1, { add: `step ${index}`, type: "task", serves: 1 }, { now: NOW }).list;
  const full = stepStory(list, 1, { add: "one too many", type: "task", serves: 1 }, { now: NOW });
  assert.equal(full.status, 400);
  assert.match(full.error, /split/i);
  assert.match(full.error, /park/i);
});

test("facts: resolved needs a kind and triaged an exit; the main-story facts are known", () => {
  const { problemOf, KINDS } = lib("story", "facts");
  for (const kind of ["resolved", "triaged", "main-added", "main-renamed", "main-merged", "main-retired"]) assert.ok(KINDS.includes(kind), `${kind} is a fact kind`);
  assert.match(problemOf({ kind: "resolved", story: "1", data: {} }), /kind/);
  assert.equal(problemOf({ kind: "resolved", story: "1", data: { kind: "done", pr: 3 } }), null);
  assert.match(problemOf({ kind: "triaged", story: "1", data: {} }), /exit/);
  assert.equal(problemOf({ kind: "triaged", story: "1", data: { exit: "accept" } }), null);
});

test("sync: a resolved fact sets the resolution and the stage of its kind; a merge writes done with its PR", () => {
  const list = listOf({ title: "a" }, { title: "b" }, { title: "c" }, { title: "d" });
  const next = apply(list, fact(1, "resolved", { kind: "wont-do", reason: "no fit" }), fact(2, "resolved", { kind: "parked", until: "2026-12-31" }),
    fact(3, "resolved", { kind: "duplicate", to: 1 }), fact(4, "merged", { pr: 9 }));
  const [a, b, c, d] = next.items;
  assert.deepEqual([stageOf(a), a.resolution.kind, a.resolution.reason, a.resolution.by], ["done", "wont-do", "no fit", "you"]);
  assert.deepEqual([stageOf(b), b.resolution.kind, b.resolution.until], ["hold", "parked", "2026-12-31"]);
  assert.deepEqual([stageOf(c), c.resolution.kind, c.resolution.to], ["done", "duplicate", 1]);
  assert.deepEqual([stageOf(d), d.resolution.kind, d.resolution.pr], ["done", "done", 9]);
  assert.equal(a.touchedAt, iso(NOW + 60000), "every fact touches its story");
});

test("sync: a triaged fact records the exit; a snooze keeps the item in the Inbox with its date or its story", () => {
  const list = listOf({ title: "idea", stage: "inbox" }, { title: "idea 2", stage: "inbox" });
  const next = apply(list, fact(1, "triaged", { exit: "snooze", until: "2099-01-01" }), fact(2, "triaged", { exit: "snooze", on: 1 }));
  assert.deepEqual([next.items[0].stage, next.items[0].exit, next.items[0].snoozeUntil], ["inbox", "snooze", "2099-01-01"]);
  assert.deepEqual([next.items[1].stage, next.items[1].snoozeOn], ["inbox", 1]);
});

test("sync: the notes of a fact are log entries of kind report, never steps", () => {
  // a stage word no longer moves a story, so tests-written leaves no note; a merge still does (merged → Done)
  const next = apply(listOf({ title: "a" }), fact(1, "tests-written", { branch: "feature/a-1-a", commit: "abc", failing: 2 }), fact(1, "merged", { pr: 9 }));
  const [item] = next.items;
  assert.equal(item.steps.length, 0, "no auto: step");
  assert.ok(item.log.some((entry) => entry.kind === "report" && /Done/.test(entry.text) && entry.by), "a report entry");
});

test("config: stories.* and dashboard.wip, with their defaults; a bad value is refused", () => {
  const { withDefaults, validateConfig } = lib("lib", "config");
  const defaults = withDefaults({});
  assert.deepEqual(defaults.stories, { staleDays: 14, caps: { mains: 7, inFlightPerMain: 2 }, doneWhenMax: 5 }); // inFlight is the work profile's stories knob (#813)
  assert.equal("wip" in defaults.dashboard, false, "absent = off");
  assert.equal(withDefaults({ stories: { caps: { inFlight: 8 } } }).stories.caps.mains, 7, "a key not given keeps its default");
  const base = { version: 1, trickster: "0.1.3" };
  assert.deepEqual(validateConfig({ ...base, stories: { staleDays: 30, caps: { mains: 3, inFlightPerMain: 1, inFlight: 4 }, doneWhenMax: 3 }, dashboard: { wip: { building: 2 } } }), []);
  for (const bad of [{ stories: { staleDays: 0 } }, { stories: { caps: { mains: "7" } } }, { stories: { caps: { inFlightPerMain: 0 } } }, { stories: { caps: { inFlight: 0 } } }, { stories: { doneWhenMax: 0 } }, { dashboard: { wip: { building: "2" } } }]) {
    assert.ok(validateConfig({ ...base, ...bad }).length > 0, `refused: ${JSON.stringify(bad)}`);
  }
});
