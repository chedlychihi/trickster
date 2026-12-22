// #1151 part A (docs/specs/board-keeps-itself.md values 1 to 3, journey hook-questions): a question the hook wrote closes
// when a verdict or the story's merge settles it, and a round cap's open findings become stories first. The seeded
// questions are made by round-cap.js itself, so their shape is the hook's.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { rounding } = require("../helpers/guardrails");
const { inbox, story } = require("../helpers/inbox-work");
const RC = require("../../scripts/story/round-cap");

const SHA = "a".repeat(40);
const BEFORE = Date.parse("2026-11-20T10:00:00.000Z");
const LATER = Date.parse("2999-01-01T00:00:00.000Z");
const FINDINGS = ["src/a.js:3 total not rounded", "src/b.js:4 stale badge"];

const noVerdict = (item, role = "security-reviewer", now = BEFORE) => RC.askNoVerdict(item, { role, now });
const roundCap = (item) => RC.ask(item, { sha: SHA, findings: FINDINGS, fixRounds: 2, more: "handoffs/1.json", now: BEFORE });
const linked = (id, pr, fields = {}) => story(id, { link: { pr, branch: `feature/s${id}` }, ...fields });
const open = (p, id) => p.item(id).steps.filter((step) => !step.done);
const factsOf = (p, kind) => p.facts().split("\n").filter(Boolean).map(JSON.parse).filter((one) => one.kind === kind);
const merged = (p, id, pr) => p.record(id, "merged", { pr, base: "main", sha: SHA });
/** the stories that did not exist before the merge */
const made = (p, known) => p.saved().items.filter((item) => !known.includes(item.id));

test("a recorded verdict closes that role's No verdict question and needs line, another role's stays", { timeout: 240000 }, (t) => {
  const p = rounding(t);
  for (const role of ["security-reviewer", "card-reviewer"]) { p.say(role, "waiting"); p.say(role, "waiting"); }
  const asked = () => p.item().steps.filter((step) => !step.done && /^No verdict: /.test(step.text));
  assert.equal(asked().length, 2);
  p.verdict("security-reviewer", "APPROVED");
  assert.deepEqual(asked().map((step) => step.text.includes("card-reviewer")), [true], JSON.stringify(p.item().steps));
  assert.ok(!String(p.item().needs).includes("security-reviewer"), p.item().needs);
  assert.match(p.item().needs, /card-reviewer/);
});

test("the story's merge turns each open finding into a story and closes both questions with the merge's note", { timeout: 120000 }, (t) => {
  const p = inbox(t, [roundCap(noVerdict(linked(1, 5)))]);
  merged(p, 1, 5);
  assert.deepEqual(open(p, 1), [], JSON.stringify(p.item(1).steps));
  assert.ok(!p.item(1).needs, p.item(1).needs);
  assert.match(JSON.stringify(p.item(1)), /closed by the merge of PR #5/);
  const stories = made(p, [1]);
  assert.equal(stories.length, 2, JSON.stringify(stories));
  assert.ok(stories.every((item) => !item.inbox), "each is an accepted story");
  for (const file of ["src/a.js", "src/b.js"]) assert.ok(JSON.stringify(stories).includes(file), file);
  assert.deepEqual(factsOf(p, "low").map((one) => Boolean(one.data.risk)), [true, true]);
  assert.equal(factsOf(p, "low-answer").length, 2);
  assert.deepEqual(factsOf(p, "approved"), [], "a merge records no approval");
  assert.ok(!p.item(1).log.some((entry) => /^Step home/.test(entry.text)), "Step home does not name them");
});

test("a merge outside the gate, seen by the watcher, closes the question and says no verdict was recorded", { timeout: 120000 }, (t) => {
  const p = inbox(t, [noVerdict(linked(1, 5))]);
  fs.writeFileSync(p.ghFile, JSON.stringify([{ number: 5, state: "MERGED", title: "Story 1", body: "", headRefName: "feature/s1", baseRefName: "main", headRefOid: SHA, mergedAt: new Date().toISOString(), mergeCommit: { oid: SHA }, files: [] }]));
  p.tick();
  assert.equal(p.stage(1), "done", p.facts());
  assert.deepEqual(open(p, 1), [], JSON.stringify(p.item(1).steps));
  assert.match(JSON.stringify(p.item(1)), /closed by the merge of PR #5[^"]*no verdict was recorded/);
});

test("a merge closes only its own story's hook questions asked before it", { timeout: 120000 }, (t) => {
  const person = { id: 9, type: "question", text: "Which colour?", done: false, at: null, addedAt: new Date(BEFORE).toISOString() };
  const items = [noVerdict(story(10, { level: "main", mainState: "active" })), noVerdict(linked(11, 6, { parent: 10 })),
    noVerdict(linked(12, 7, { reopenedPr: 7 })), noVerdict(linked(13, 8), "security-reviewer", LATER),
    { ...noVerdict(linked(14, 9)), nextStep: 10 }];
  items[4].steps.push(person);
  const p = inbox(t, items);
  for (const [id, pr] of [[11, 6], [12, 7], [13, 8], [14, 9]]) merged(p, id, pr);
  assert.deepEqual(open(p, 11), [], "the part's question");
  assert.equal(open(p, 10).length, 1, "the main story's");
  assert.equal(open(p, 12).length, 1, "a reopened story's");
  assert.equal(open(p, 13).length, 1, "asked after the merge");
  assert.deepEqual(open(p, 14).map((step) => step.text), ["Which colour?"], "a person's step");
});

test("a finding that cannot be recorded keeps the question open, and orchestrate --fix later makes each story once", { timeout: 180000 }, (t) => {
  const line = { ts: new Date().toISOString(), story: "1", kind: "merged", by: "hook", via: "tool", data: { pr: 5, base: "main", sha: SHA } };
  const p = inbox(t, [roundCap(linked(1, 5))], { facts: [line], unseen: true });
  fs.chmodSync(p.factsFile, 0o444);
  t.after(() => { try { fs.chmodSync(p.factsFile, 0o644); } catch { /* gone with the folder */ } });
  const stuck = p.cli(["orchestrate", "--fix", "--no-status"]);
  assert.equal(p.stage(1), "done", stuck.stdout + stuck.stderr);
  assert.equal(open(p, 1).length, 1, "the question waits for its findings");
  assert.match(stuck.stdout + stuck.stderr, /finding[\s\S]*#1\b|#1\b[\s\S]*finding/i, "it is named");
  fs.chmodSync(p.factsFile, 0o644);
  for (const run of [1, 2]) assert.equal(p.cli(["orchestrate", "--fix", "--no-status"]).status, 0, `run ${run}`);
  assert.deepEqual(open(p, 1), []);
  assert.equal(made(p, [1]).length, 2);
  assert.equal(factsOf(p, "low").length, 2);
});
