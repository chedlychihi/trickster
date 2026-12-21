// Story management, PR 1 (docs/specs/story-management.md, Test plan): the journey of an idea through the Inbox's four
// exits, the resolutions and their refusals, snooze, and an agent's decline as a proposal. Effects on stories.json and
// the facts log are checked, never wording (but the one refusal text the spec fixes). Part 2: story-management-mains.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");

const refused = (done, pattern) => { assert.equal(done.status, 1, `expected a refusal, got exit ${done.status}: ${done.stdout}`); if (pattern) assert.match(done.stderr, pattern); };

test("journey: an idea lands in the Inbox, then leaves by accept (as a step, or as a story), duplicate or decline", (t) => {
  const p = storyProject(t);
  p.ok("main", "add", "Core");
  const main = p.id("Core");
  assert.equal(p.item(main).level, "main");
  p.ok("add", "Ship login", "--parent", String(main), "--done-when", "Users can sign in");
  const login = p.id("Ship login");
  assert.deepEqual([p.item(login).level, p.item(login).doneWhen, p.item(login).milestone], ["story", ["Users can sign in"], null]);

  p.ok("idea", "Add logout", "--why", "Why and what");
  const idea = p.item(p.id("Add logout"));
  assert.deepEqual([idea.stage, idea.level, idea.steps.length], ["inbox", "story", 0], "an idea is an Inbox item, never a step");
  assert.equal(p.item(login).steps.length, 0);

  p.ok("triage", String(idea.id), "accept", "--story", String(login));
  assert.deepEqual(p.item(login).steps.map((step) => step.text), ["Add logout"], "accepted as a step on the story");
  assert.equal(p.item(idea.id).stage, "done");
  assert.deepEqual([p.item(idea.id).resolution.kind, p.item(idea.id).resolution.to], ["moved", login]);
  assert.ok(p.facts().some((fact) => fact.kind === "triaged" && fact.data.exit === "accept"), "a triaged fact");

  p.ok("idea", "Add logout button", "--why", "Why and what");
  const twin = p.id("Add logout button");
  p.ok("triage", String(twin), "duplicate", String(login));
  const moved = p.item(login).log.find((entry) => entry.kind === "moved-in");
  assert.match(moved.text, /Add logout button/, "the duplicate's text joins the log");
  assert.match(moved.text, /Why: Why and what/, "and its why with it (#1118)");
  assert.deepEqual([p.item(twin).stage, p.item(twin).resolution.kind, p.item(twin).resolution.to], ["done", "duplicate", login]);

  p.ok("idea", "Rewrite it in Rust", "--why", "Why and what");
  const rust = p.id("Rewrite it in Rust");
  refused(p.run("triage", String(rust), "decline"), /reason/i);
  assert.equal(p.item(rust).stage, "inbox", "a decline without a reason changes nothing");
  p.ok("triage", String(rust), "decline", "--reason", "not our stack");
  assert.deepEqual([p.item(rust).stage, p.item(rust).resolution.kind, p.item(rust).resolution.reason], ["done", "wont-do", "not our stack"]);

  p.ok("idea", "Dark mode", "--why", "Why and what");
  const dark = p.id("Dark mode");
  p.ok("triage", String(dark), "accept", "--main", String(main));
  assert.deepEqual([p.item(dark).stage, p.item(dark).parent, p.item(dark).level], ["todo", main, "story"], "accepted as a new story under a main story");
  refused(p.run("triage", String(dark), "accept", "--main", String(main)), undefined); // no longer in the Inbox
});

test("journey: a duplicate exit into a Done story still joins its log; a bad exit or target is refused", (t) => {
  const p = storyProject(t);
  p.ok("add", "Old work");
  p.ok("done", "1");
  p.ok("idea", "Old work again", "--why", "Why and what");
  p.ok("triage", "2", "duplicate", "1");
  assert.ok(p.item(1).log.some((entry) => entry.kind === "moved-in" && /Old work again/.test(entry.text)));
  assert.equal(p.item(1).stage, "done");
  p.ok("idea", "Another", "--why", "Why and what");
  refused(p.run("triage", "3", "duplicate", "99"), /99/);
  refused(p.run("triage", "3", "explode"));
  refused(p.run("triage", "1", "decline", "--reason", "x"), undefined); // a story is not in the Inbox
  assert.equal(p.item(3).stage, "inbox");
});

test("journey: closing a story with an open step is refused naming it; resolve the steps, then the merge closes it with its PR", (t) => {
  const p = storyProject(t);
  p.ok("add", "Build the cart", "--done-when", "The cart works");
  p.ok("add", "Other story", "--done-when", "it works");
  p.ok("step", "add", "1", "task", "wire the form", "--serves", "1");
  p.ok("step", "add", "1", "task", "write the tests", "--serves", "1");
  refused(p.run("resolve", "1", "done", "--pr", "9"), /\(#1\) has 2 open steps \(.+\): resolve each with trickster story resolve 1\./);
  p.ok("resolve", "1.1", "moved", "--to", "2");
  assert.deepEqual([p.item(1).steps[0].resolution.kind, p.item(1).steps[0].resolution.to], ["moved", 2]);
  refused(p.run("resolve", "1", "done", "--pr", "9"), /\(#1\) has 1 open step/);
  refused(p.run("resolve", "1.2", "wont-do"), /reason/i);
  p.ok("resolve", "1.2", "wont-do", "--reason", "the form does it");
  refused(p.run("resolve", "1", "done", "--pr", "9"), /merge/i);
  assert.notEqual(p.item(1).stage, "done", "done needs the story's merge fact");
  p.ok("fact", "1", "merged", "--force", "test setup: no tool wrote it", "--data", '{"pr":9}');
  const { resolution } = p.item(1);
  assert.deepEqual([p.item(1).stage, resolution.kind, resolution.pr], ["done", "done", 9], "the merge writes the resolution");
  assert.ok(resolution.by && resolution.at);
  assert.equal(p.item(1).steps[1].resolution.reason, "the form does it", "the trail reads back");
  assert.ok(p.facts().some((fact) => fact.kind === "resolved" && fact.data.kind === "wont-do"), "a resolved fact for the step or story");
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

test("journey: resolve kinds and their fields: done without a merge needs --no-pr and a reason; wont-do 200 characters; parked holds until a date", (t) => {
  const p = storyProject(t);
  for (const title of ["Docs page", "Skip me", "Park me", "Dup me", "Real one"]) p.ok("add", title);
  refused(p.run("resolve", "1", "done"), /merge|--no-pr/);
  refused(p.run("resolve", "1", "done", "--no-pr"), /reason/i);
  p.ok("resolve", "1", "done", "--no-pr", "--reason", "docs only");
  assert.deepEqual([p.item(1).stage, p.item(1).resolution.kind, p.item(1).resolution.reason, p.item(1).resolution.pr], ["done", "done", "docs only", undefined]);
  refused(p.run("resolve", "2", "wont-do", "--reason", "x".repeat(201)), /200/);
  p.ok("resolve", "2", "wont-do", "--reason", "not needed");
  assert.deepEqual([p.item(2).stage, p.item(2).resolution.reason], ["done", "not needed"]);
  refused(p.run("resolve", "3", "parked"), /until/i);
  p.ok("resolve", "3", "parked", "--until", "2026-12-31");
  assert.deepEqual([p.item(3).stage, p.item(3).resolution.kind, p.item(3).resolution.until], ["hold", "parked", "2026-12-31"], "parked is open, on hold");
  refused(p.run("resolve", "4", "duplicate"), /--to|#/);
  p.ok("resolve", "4", "duplicate", "--to", "5");
  assert.deepEqual([p.item(4).resolution.kind, p.item(4).resolution.to], ["duplicate", 5]);
  refused(p.run("resolve", "5", "finished"), /done|moved|duplicate|wont-do|parked/);
  refused(p.run("resolve", "5", "moved"), /--to|#/);
});

test("journey: story done and the watcher's merge write resolution done with the PR; story undo is gone (#438 Fix 7), reopening a story is a resume", (t) => {
  const p = storyProject(t);
  p.ok("add", "Typed done", "--pr", "7");
  p.ok("done", "1");
  assert.deepEqual([p.item(1).resolution.kind, p.item(1).resolution.pr], ["done", 7]);
  const gone = p.run("undo", "1");
  assert.equal(gone.status, 1, "the command is gone");
  assert.match(gone.stderr, /unknown command undo/);
  assert.equal(p.item(1).resolution.kind, "done", "nothing was changed");
  assert.equal(p.item(1).stage, "done");
});

test("journey: a snooze by date and by --on <n> comes back to the Inbox", (t) => {
  const p = storyProject(t);
  p.ok("add", "Blocker");
  for (const text of ["Far away", "Already due", "After the blocker"]) p.ok("idea", text, "--why", "Why and what");
  p.ok("triage", "2", "snooze", "--until", "2099-01-01");
  assert.deepEqual([p.item(2).stage, p.item(2).snoozeUntil], ["inbox", "2099-01-01"]);
  assert.ok(p.facts().some((fact) => fact.kind === "triaged" && fact.data.exit === "snooze"));
  p.ok("triage", "3", "snooze", "--until", "2020-01-01");
  p.ok("list");
  assert.ok(!p.item(3).snoozeUntil, "a date that has come: back in the Inbox");
  p.ok("triage", "4", "snooze", "--on", "1");
  assert.equal(p.item(4).snoozeOn, 1);
  p.ok("fact", "1", "built", "--force", "test setup: no tool wrote it");
  assert.ok(!p.item(4).snoozeOn, "#1 had a new fact: back in the Inbox");
  assert.equal(p.item(2).snoozeUntil, "2099-01-01", "the other snooze stays");
  refused(p.run("triage", "2", "snooze", "--until", "tomorrow"), /date|YYYY/i);
  refused(p.run("triage", "2", "snooze"), /until|on/i);
});

test("journey: an agent's decline, wont-do or drop is a later proposal, not a decision; its idea is allowed", (t) => {
  const p = storyProject(t, {}, { TRICKSTER_AGENT: "builder" });
  p.ok("add", "A story");
  p.ok("idea", "Agent finding", "--why", "Why and what");
  assert.equal(p.item(2).by, "builder", "an agent may add Inbox items");
  const declined = p.run("triage", "2", "decline", "--reason", "not worth it");
  assert.equal(declined.status, 0, declined.stderr);
  assert.deepEqual([p.item(2).stage, p.item(2).resolution], ["inbox", undefined], "the item is not resolved");
  const proposal = p.item(2).log.find((entry) => entry.kind === "later");
  assert.match(proposal.text, /not worth it/);
  assert.equal(proposal.by, "builder");
  assert.ok(!p.facts().some((fact) => ["resolved", "triaged"].includes(fact.kind)), "no decision fact");
  assert.equal(p.run("resolve", "1", "wont-do", "--reason", "skip").status, 0);
  assert.notEqual(p.item(1).stage, "done");
  assert.ok(p.item(1).log.some((entry) => entry.kind === "later" && /skip/.test(entry.text)));
});
