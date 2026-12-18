// Shared step and note rules used by the new dashboard.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const NOW = Date.parse("2026-11-26T10:00:00Z");
const res = (kind, extra = {}) => ({ kind, by: "you", at: "2026-11-25T10:00:00.000Z", ...extra });
const story = (steps, extra = {}) => ({ id: 7, stage: "building", title: "Seven", doneWhen: ["it works"], steps, nextStep: steps.length + 1, ...extra });
const resolvedSteps = () => [
  { id: 1, text: "Done one", done: true, doneBy: "you", resolution: res("done") },
  { id: 2, text: "Declined", done: true, doneBy: "you", resolution: res("wont-do", { reason: "no" }) },
  { id: 3, text: "Parked", done: false, resolution: res("parked", { until: "2099-01-01" }) },
  { id: 4, text: "Moved", done: true, resolution: res("moved", { to: 9 }) },
  { id: 5, text: "Duplicate", done: true, resolution: res("duplicate", { to: 9 }) },
  { id: 6, text: "Open", done: false }];

test("changeStep: ticking or unticking a step resolved moved, duplicate, wont-do or parked is refused 409; its resolution stays", { timeout: 120000 }, () => {
  const { changeStep } = lib("story", "steps.js");
  for (const [n, kind] of [[2, "wont-do"], [3, "parked"], [4, "moved"], [5, "duplicate"]]) {
    for (const done of [true, false]) {
      const refused = changeStep(story(resolvedSteps()), { step: n, done }, { now: NOW, by: "you" });
      assert.deepEqual([refused.status, refused.error], [409, `Step ${n} is resolved ${kind}: it has no tick`], `step ${n} done=${done}`);
    }
  }
  const ticked = changeStep(story(resolvedSteps()), { step: 6, done: true }, { now: NOW, by: "you" });
  assert.equal(ticked.item.steps[5].doneBy, "you", "the control: an open step ticks");
  const untick = changeStep(story(resolvedSteps()), { step: 1, done: false }, { now: NOW, by: "you" });
  assert.equal(untick.item.steps[0].done, false, "a done step (resolution done) unticks");
});

test("changeStep through stepStory (the CLI's path): the guard holds and nothing changes", { timeout: 120000 }, () => {
  const { stepStory } = lib("story", "stories.js");
  const list = { items: [story(resolvedSteps())] };
  const refused = stepStory(list, 7, { step: 2, done: false }, { now: NOW, by: "you" });
  assert.equal(refused.status, 409);
  assert.match(refused.error, /^Step 2 is resolved wont-do: it has no tick$/);
  assert.equal(list.items[0].steps[1].resolution.kind, "wont-do");
});

test("changeStep: a parked step is not one of the 10 open steps (owner ruling 26-11, #313); 10 unresolved open steps refuse the 11th naming split or park", { timeout: 120000 }, () => {
  const { changeStep } = lib("story", "steps.js");
  const open = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, text: `Step ${i + 1}`, done: false }));
  const withParked = [...open(9), { id: 10, text: "Parked", done: false, resolution: res("parked", { until: "2099-01-01" }) }];
  const added = changeStep(story(withParked), { add: "The 10th open one", type: "task", serves: 1 }, { now: NOW, by: "you" });
  assert.equal(added.error, undefined, "9 open and 1 parked: one more fits");
  assert.equal(added.item.steps.length, 11);
  const full = changeStep(story(open(10)), { add: "One too many", type: "task", serves: 1 }, { now: NOW, by: "you" });
  assert.equal(full.status, 400);
  assert.match(full.error, /split/i);
  assert.match(full.error, /park/i);
});

test("extras.clearNote: removes the note, marks a story in progress changed by you as saveNote does; no note: 409 #<id> has no note", { timeout: 120000 }, () => {
  const { clearNote, saveNote } = lib("story", "extras.js");
  assert.equal(typeof clearNote, "function", "extras exports clearNote");
  const noted = saveNote(story([]), "Look at the pill", { by: "claude", now: NOW }).item;
  const cleared = clearNote(noted, { by: "you", now: NOW });
  assert.equal(cleared.error, undefined);
  assert.equal("note" in cleared.item, false);
  assert.equal(cleared.item.changedByYou, true);
  assert.equal(clearNote({ ...noted, stage: "todo" }, { by: "you", now: NOW }).item.changedByYou, undefined, "To do: not marked, as saveNote");
  const none = clearNote(story([]), { by: "you", now: NOW });
  assert.deepEqual([none.status, none.error], [409, "#7 has no note"]);
});
