// #438 Fix 2 and Fix 3, the state migration (docs/specs/workflow-simplify.md, config format 8 `state(dir)`): on an open
// story `todo` becomes `task` serving line 1 (a story with no line gets one from its title; a live child of Fix 1 serves
// its main's line 1) and no step keeps a `stage`; the open steps of a Done story go to the Inbox as ideas with a 14-day
// expiry, each one a fact; an idea already in the Inbox gets the same grace expiry; a second run changes no byte.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { migrating, story, AT } = require("../helpers/simplify");

const T = { timeout: 120000 };
const DAY = 86400000;
const old = (id, fields = {}) => story(id, { stage: "todo", stageLog: [{ stage: "todo", at: AT, by: "you" }], ...fields });
const step = (id, text, extra = {}) => ({ id, type: "todo", text, done: false, at: AT, addedAt: AT, stage: "building", ...extra });
const isIdea = (one) => one.inbox === true || one.stage === "inbox";
const facts = (p) => fs.readFileSync(path.join(p.state, "facts.jsonl"), "utf8").split("\n").filter(Boolean).map(JSON.parse);
const near = (iso, days) => Math.abs(Date.parse(iso) - (Date.now() + days * DAY)) < DAY;

const LIST = () => [
  old(1, { title: "Open é", stage: "building", doneWhen: ["it works"], nextStep: 4,
    steps: [step(1, "Write it"), step(2, "Which colour?", { type: "question", answer: null }), step(3, "Done already", { done: true, doneAt: AT, doneBy: "you" })] }),
  old(2, { title: "No line ü", doneWhen: [], steps: [step(1, "Do the thing")], nextStep: 2 }),
  old(3, { title: "Finished", stage: "done", resolution: { kind: "done", by: "you", at: AT }, doneAt: AT, doneWhen: ["shipped"],
    steps: [step(1, "Left over idea é"), step(2, "Another left over ü"), step(3, "Ticked", { done: true, doneAt: AT, doneBy: "you" })], nextStep: 4 }),
  old(4, { title: "A plain idea ü", stage: "inbox", doneWhen: [] }),
  old(6, { title: "Live part", stage: "building", parts: 2, mergedPrs: [9], link: { pr: 12, branch: "feature/live", part: true }, doneWhen: ["both parts ship"],
    steps: [step(1, "Part one work")], nextStep: 2 }),
];

test("an open story's todo becomes a task serving line 1; a question stays one; no step keeps a stage", T, (t) => {
  const p = migrating(t, LIST());
  p.migrate();
  const list = p.list();
  const [write, question] = list.items.find((one) => one.id === 1).steps;
  assert.deepEqual([write.type, write.serves, question.type], ["task", 1, "question"]);
  for (const one of list.items) for (const s of one.steps) assert.equal("stage" in s, false, `#${one.id}.${s.id} has no stage`);
});

test("a story with no Done-when line gets one from its title when its todo becomes a task", T, (t) => {
  const p = migrating(t, LIST());
  p.migrate();
  const bare = p.list().items.find((one) => one.id === 2);
  assert.deepEqual(bare.doneWhen, ["No line ü"]);
  assert.deepEqual([bare.steps[0].type, bare.steps[0].serves], ["task", 1]);
});

test("the live child of a parts story serves its new main's line 1", T, (t) => {
  const p = migrating(t, LIST());
  p.migrate();
  const list = p.list();
  const live = list.items.find((one) => one.id === 6);
  const main = list.items.find((one) => one.id === live.parent);
  assert.equal(main.level, "main");
  assert.deepEqual(main.doneWhen, ["both parts ship"]);
  assert.deepEqual([live.steps[0].type, live.steps[0].serves], ["task", 1]);
});

test("the open steps of a Done story go to the Inbox as ideas expiring in 14 days, each one a fact; the ticked step stays", T, (t) => {
  const p = migrating(t, LIST());
  const before = facts(p).length;
  p.migrate();
  const list = p.list();
  const ideas = ["Left over idea é", "Another left over ü"].map((text) => list.items.find((one) => isIdea(one) && `${one.title} ${one.details || ""}`.includes(text)));
  for (const idea of ideas) { assert.ok(idea, "an idea per open step"); assert.ok(near(idea.expiresAt, 14), `expiresAt ${idea.expiresAt}`); }
  const finished = list.items.find((one) => one.id === 3);
  assert.deepEqual(finished.steps.filter((s) => !s.done && !s.resolution), [], "no open step is left on the Done story");
  assert.equal(finished.steps.some((s) => s.done), true, "the ticked step stays");
  assert.ok(facts(p).length - before >= 2, "a fact per moved step");
});

test("an idea already in the Inbox gets the grace expiry, migration day plus 14", T, (t) => {
  const p = migrating(t, LIST());
  p.migrate();
  const idea = p.list().items.find((one) => one.id === 4);
  assert.ok(near(idea.expiresAt, 14), String(idea.expiresAt));
});

test("a second run changes no byte of the list and adds no fact", T, (t) => {
  const p = migrating(t, LIST());
  p.migrate();
  const once = [p.raw(), facts(p).length];
  p.migrate();
  assert.deepEqual([p.raw(), facts(p).length], once);
});
