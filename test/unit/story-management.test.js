// Story management, PR 1 (docs/specs/story-management.md, Test plan): the journey of an idea through the Inbox's four
// exits, the resolutions and their refusals, snooze, and an agent's decline as a proposal. Effects on stories.json and
// the facts log are checked, never wording (but the one refusal text the spec fixes). Part 2: story-management-mains.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");

const refused = (done, pattern) => { assert.equal(done.status, 1, `expected a refusal, got exit ${done.status}: ${done.stdout}`); if (pattern) assert.match(done.stderr, pattern); };

test("journey: an idea lands in the Inbox, then leaves by accept, put into a story, or dropped with a reason", (t) => {
  const p = storyProject(t);
  p.ok("add", "Ship login", "--done-when", "Users can sign in");
  const login = p.id("Ship login");
  p.ok("idea", "Add logout", "--why", "Why and what");
  const logout = p.id("Add logout");
  assert.deepEqual([p.item(logout).stage, p.item(logout).steps.length, p.item(login).steps.length], ["inbox", 0, 0], "an idea is an Inbox item, never a step");
  p.ok("put", String(logout), "into", String(login));
  assert.deepEqual([p.item(logout).stage, p.item(logout).resolution.kind, p.item(logout).resolution.to], ["done", "put into", login]);
  assert.match(p.item(login).steps.map((step) => step.text).join(), /Add logout/, "one line in the story");

  p.ok("idea", "Rewrite it in Rust", "--why", "Why and what");
  const rust = p.id("Rewrite it in Rust");
  refused(p.run("end", String(rust), "dropped"), /why/i);
  assert.equal(p.item(rust).stage, "inbox", "a drop without a reason changes nothing");
  p.ok("end", String(rust), "dropped", "--why", "not our stack");
  assert.equal(p.item(rust).stage, "done");

  p.ok("idea", "Dark mode", "--why", "Why and what");
  const dark = p.id("Dark mode");
  p.ok("accept", String(dark));
  assert.equal(p.item(dark).stage, "todo");
  refused(p.run("put", String(dark), "into", "99"), /99/);
});

test("journey: closing a story with an open step is refused naming it; move and drop the steps, then the merge closes it with its PR", (t) => {
  const p = storyProject(t);
  p.ok("add", "Build the cart", "--done-when", "The cart works");
  p.ok("add", "Other story", "--done-when", "it works");
  p.ok("step", "add", "1", "task", "wire the form", "--serves", "1");
  p.ok("step", "add", "1", "task", "write the tests", "--serves", "1");
  p.ok("step", "move", "1.1", "--to", "2");
  assert.deepEqual([p.item(1).steps[0].resolution.kind, p.item(1).steps[0].resolution.to], ["moved", 2]);
  refused(p.run("step", "drop", "1.2"), /--why/);
  p.ok("step", "drop", "1.2", "--why", "the form does it");
  assert.notEqual(p.item(1).stage, "done", "done needs the story's merge fact");
  p.ok("fact", "1", "merged", "--force", "test setup: no tool wrote it", "--data", '{"pr":9}');
  const { resolution } = p.item(1);
  assert.deepEqual([p.item(1).stage, resolution.kind, resolution.pr], ["done", "done", 9], "the merge writes the resolution");
  assert.ok(resolution.by && resolution.at);
  assert.equal(p.item(1).steps[1].resolution.reason, "the form does it", "the trail reads back");
});

test("journey (#276): an agent's report line is refused as a step, pointing at the story log; a to-do still lands", (t) => {
  const p = storyProject(t);
  p.ok("add", "Ship the cart", "--done-when", "it works");
  for (const report of ["pr-shipper: PR #9 opened, checks green", "builder: tests pass, ready for review", "card-reviewer: card approved"]) {
    refused(p.run("step", "add", "1", "task", report, "--serves", "1"), /story log 1 --kind report/);
  }
  assert.equal(p.item(1).steps.length, 0, "no report became a step");
  p.ok("step", "add", "1", "task", "wire the form", "--serves", "1");
  assert.deepEqual(p.item(1).steps.map((step) => step.text), ["wire the form"]);
});

test("journey (#276): a merged story whose only open steps are reports ends Done; the reports join its log", (t) => {
  const p = storyProject(t);
  p.ok("add", "Ship the cart", "--done-when", "it works");
  const list = p.list(); // a report step written before the refusal existed
  const report = "pr-shipper: PR #9 opened, checks green";
  list.items[0] = { ...list.items[0], steps: [{ id: 1, text: report, done: false, at: list.items[0].addedAt, addedAt: list.items[0].addedAt, type: "task", serves: 1 }], nextStep: 2 };
  fs.writeFileSync(path.join(p.state, "stories.json"), JSON.stringify(list, null, 2));
  p.ok("fact", "1", "merged", "--force", "test setup: no tool wrote it", "--data", '{"pr":9}');
  const item = p.item(1);
  assert.deepEqual([item.stage, item.resolution?.kind, item.resolution?.pr], ["done", "done", 9], "the merge closes it");
  assert.equal(item.steps.filter((step) => !step.done && !step.resolution).length, 0, "no open step is left");
  assert.ok(item.log.some((entry) => entry.kind === "report" && entry.text.includes(report)), "the report is in the log");
});

test("journey (#276): only an agent-name prefix is refused as a step; other report-like words are to-dos", (t) => {
  const p = storyProject(t);
  p.ok("add", "Ship the cart", "--done-when", "it works");
  for (const text of ["builder: tests pass", "trickster:builder: tests pass", "auto: checks green"]) refused(p.run("step", "add", "1", "task", text, "--serves", "1"), /story log 1 --kind report/);
  const todos = ["Session hand-off: read it back", "Codex job to collect", "Reference page to read", "cause of the red lane"];
  for (const text of todos) p.ok("step", "add", "1", "task", text, "--serves", "1");
  assert.deepEqual(p.item(1).steps.map((step) => step.text), todos);
});

test("journey (#276): a merge left pending by a to-do closes on the next fact once only reports are open", (t) => {
  const p = storyProject(t);
  p.ok("add", "Ship the cart", "--done-when", "it works");
  const list = p.list(); // the merge was refused while a to-do was open; the to-do is resolved since, a report step is left
  const at = list.items[0].addedAt;
  const report = "pr-shipper: PR #9 opened, checks green";
  list.items[0] = { ...list.items[0], stage: "merge", steps: [{ id: 1, text: report, done: false, at, addedAt: at, type: "task", serves: 1 }], nextStep: 2,
    pendingMerge: { story: "1", kind: "merged", by: "watcher", ts: at, data: { pr: 9 } } };
  fs.writeFileSync(path.join(p.state, "stories.json"), JSON.stringify(list, null, 2));
  p.ok("fact", "1", "agent-stopped", "--force", "test setup: no tool wrote it", "--data", '{"role":"pr-shipper"}');
  const item = p.item(1);
  assert.deepEqual([item.stage, item.resolution?.kind, item.resolution?.pr, item.pendingMerge], ["done", "done", 9, undefined], "the pending merge closes it");
  assert.ok(item.log.some((entry) => entry.kind === "report" && entry.text.includes(report)), "the report is in the log");
});

test("journey: end takes answered or dropped with a reason of at most 200 characters; done and resolve are gone", (t) => {
  const p = storyProject(t);
  for (const title of ["Docs page", "Skip me"]) p.ok("add", title);
  refused(p.run("done", "1"), /story end/);
  refused(p.run("resolve", "1", "done"), /story end/);
  refused(p.run("end", "1", "finished", "--why", "x"), /answered\|dropped/);
  refused(p.run("end", "1", "answered"), /--why/);
  refused(p.run("end", "2", "dropped", "--why", "x".repeat(201)), /200/);
  p.ok("end", "1", "answered", "--why", "docs only");
  p.ok("end", "2", "dropped", "--why", "not needed");
  assert.deepEqual([1, 2].map((id) => [p.item(id).stage, p.item(id).resolution.kind, p.item(id).resolution.reason]), [["done", "answered", "docs only"], ["done", "dropped", "not needed"]]);
});

test("journey: a merge writes resolution done with the PR; story done and story undo are gone", (t) => {
  const p = storyProject(t);
  p.ok("add", "Typed done", "--pr", "7");
  refused(p.run("done", "1"), /story end/);
  p.ok("fact", "1", "merged", "--force", "test setup: no tool wrote it", "--data", '{"pr":7}');
  assert.deepEqual([p.item(1).resolution.kind, p.item(1).resolution.pr, p.item(1).stage], ["done", 7, "done"]);
  const gone = p.run("undo", "1");
  assert.equal(gone.status, 1, "the command is gone");
  assert.match(gone.stderr, /unknown command undo/);
  assert.equal(p.item(1).stage, "done", "nothing was changed");
});

test("journey: an agent may add an idea, and ends no story", (t) => {
  const p = storyProject(t, {}, { TRICKSTER_AGENT: "builder" });
  p.ok("add", "A story");
  p.ok("idea", "Agent finding", "--why", "Why and what");
  assert.equal(p.item(2).by, "builder");
  for (const id of ["1", "2"]) refused(p.run("end", id, "dropped", "--why", "skip"), /subagent/);
  assert.deepEqual([p.item(1).stage === "done", p.item(2).stage], [false, "inbox"]);
});

// #1192 part E: work has one size, a story; a hand-written `parent` or `level` counts for nothing.
const { heldBy } = require("../../scripts/story/one-list");
const { storyDrift } = require("../../scripts/story/drift");
const { countOf } = require("../../scripts/story/one-list");
const { whatChanged, changeLines } = require("../../scripts/story/changes");

const story = (id, fields = {}) => ({ id, title: `Story ${id}`, details: "why", stage: "todo", order: id, steps: [], ...fields });

test("the limit counts stories: a hand-written parent and inFlightPerMain hold no start", () => {
  const list = { items: [story(1, { stage: "building", parent: 9 }), story(2, { stage: "building", parent: 9 }), story(3, { parent: 9 }), story(9, { level: "main" })] };
  const work = { default: "normal", profiles: { normal: { stories: 3 } } };
  assert.equal(heldBy(list, list.items[2], { work, stories: { caps: { inFlightPerMain: 1 } } }), null);
});

test("a story with several lines running counts once in the limit", () => {
  const lines = [1, 2].map((id) => ({ id, type: "task", text: `line ${id}`, done: false }));
  const list = { items: [story(1, { stage: "building", agent: "builder", steps: lines }), story(2)] };
  const work = { default: "normal", profiles: { normal: { stories: 2 } } };
  assert.equal(heldBy(list, list.items[1], { work }), null);
});

test("no track and General are no gap", () => {
  const plan = { tracks: [{ id: "general", name: "General", stories: [2] }] };
  assert.deepEqual(storyDrift({ list: { items: [story(1), story(2)] }, plan }), []);
});

test("above the line each story counts once, also one with a hand-written parent", () => {
  const list = { line: { order: 9, at: "2026-01-01T00:00:00.000Z" }, items: [story(1, { level: "main" }), story(2, { parent: 1 })], facts: [] };
  assert.deepEqual(countOf(list), { done: 0, all: 2 });
});

test("what changed names no main story", () => {
  const items = [story(1, { level: "main", title: "Theme" }), story(2, { parent: 1, kind: "feature" })];
  const facts = [{ kind: "merged", story: "2", ts: "2026-01-02T00:00:00.000Z", data: { pr: 5 } }];
  assert.deepEqual(changeLines(whatChanged({ items, facts })), ["  - Story 2 (PR #5; #2)"]);
});
