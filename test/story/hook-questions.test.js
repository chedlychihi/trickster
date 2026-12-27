// #1151 part A (docs/specs/board-keeps-itself.md values 1 to 3, journey hook-questions): a question the hook wrote closes
// when the story's merge settles it (#1273: no new "No verdict" question, old ones close at session start); a round cap's open findings stay readable in it. The seeded
// questions are made by round-cap.js itself, so their shape is the hook's.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { inbox, story } = require("../helpers/inbox-work");
const RC = require("../../scripts/story/round-cap");

const WELCOME = path.join(ROOT, "scripts", "hooks", "welcome.js");
const SHA = "a".repeat(40);
const BEFORE = Date.parse("2026-11-20T10:00:00.000Z");
const LATER = Date.parse("2999-01-01T00:00:00.000Z");
const FINDINGS = ["src/a.js:3 total not rounded", "src/b.js:4 stale badge"];

/** a "No verdict" question as an older version wrote it (#1273: none is written any more) */
const noVerdict = (item, role = "security-reviewer", now = BEFORE) => {
  const id = item.nextStep || 1, text = `No verdict: #${item.id} ${role} stopped twice without a verdict line`, at = new Date(now).toISOString();
  const step = { id, type: "question", text, answer: null, done: false, at, addedAt: at, by: "hook" };
  return { ...item, steps: [...(item.steps || []), step], nextStep: id + 1, needs: [item.needs, `Answer step ${id}: ${text}`].filter(Boolean).join("\n") };
};
const roundCap = (item) => RC.ask(item, { sha: SHA, findings: FINDINGS, fixRounds: 2, more: "handoffs/1.json", now: BEFORE });
const linked = (id, pr, fields = {}) => story(id, { link: { pr, branch: `feature/s${id}` }, ...fields });
const open = (p, id) => p.item(id).steps.filter((step) => !step.done);
const factsOf = (p, kind) => p.facts().split("\n").filter(Boolean).map(JSON.parse).filter((one) => one.kind === kind);
const merged = (p, id, pr) => p.record(id, "merged", { pr, base: "main", sha: SHA });
/** the stories that did not exist before the merge */
const made = (p, known) => p.saved().items.filter((item) => !known.includes(item.id));

test("a No verdict question left by an older version closes at the next session start; the round cap stays", { timeout: 180000 }, (t) => {
  const p = inbox(t, [roundCap(noVerdict(linked(1, 5)))]);
  const input = JSON.stringify({ cwd: p.main, hook_event_name: "SessionStart", session_id: "s1", source: "startup" });
  const done = spawnSync(process.execPath, [WELCOME], { input, cwd: p.main, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main }, encoding: "utf8", windowsHide: true, timeout: 90000 });
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual(open(p, 1).map((step) => step.text.split(":")[0]), ["Round cap"], JSON.stringify(p.item(1).steps));
  assert.doesNotMatch(String(p.item(1).needs), /No verdict/);
});

test("the story's merge closes both questions with the merge's note, the findings stay readable, no idea is made", { timeout: 120000 }, (t) => {
  const p = inbox(t, [roundCap(noVerdict(linked(1, 5)))]);
  merged(p, 1, 5);
  assert.deepEqual(open(p, 1), [], JSON.stringify(p.item(1).steps));
  assert.ok(!p.item(1).needs, p.item(1).needs);
  assert.match(JSON.stringify(p.item(1)), /closed by the merge of PR #5/);
  assert.deepEqual(made(p, [1]), []);
  const cap = p.item(1).steps.find((step) => /^Round cap: /.test(step.text));
  for (const finding of FINDINGS) assert.ok(cap.text.includes(finding), finding);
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

test("orchestrate --fix closes the questions of a story merged before this version, and files nothing", { timeout: 180000 }, (t) => {
  const at = new Date(BEFORE + 1).toISOString();
  const fact = { ts: at, story: "1", kind: "merged", by: "hook", via: "tool", data: { pr: 5, base: "main", sha: SHA } };
  const old = { ...roundCap(noVerdict(linked(1, 5))), stage: "done", doneAt: at, resolution: { kind: "done", pr: 5, by: "hook", at, merged: true } };
  const p = inbox(t, [old], { facts: [fact] });
  assert.equal(open(p, 1).length, 2, "an older version left both open");
  for (const run of [1, 2]) assert.equal(p.cli(["orchestrate", "--fix", "--no-status"]).status, 0, `run ${run}`);
  assert.deepEqual(open(p, 1), []);
  assert.match(JSON.stringify(p.item(1)), /closed by the merge of PR #5/);
  assert.deepEqual(made(p, [1]), []);
  assert.ok(JSON.stringify(p.item(1).steps).includes(FINDINGS[0]), "the findings stay readable");
});

test("a merge applied later (an Inbox repair, a merge left pending) sees the verdict that was recorded", () => {
  const Sync = require("../../scripts/story/sync");
  const verdict = { ts: new Date(LATER).toISOString(), story: "1", kind: "verdict", by: "hook", via: "tool", data: { role: "security-reviewer", verdict: "APPROVED", sha: SHA } };
  const fact = { ts: new Date(LATER).toISOString(), story: "1", kind: "merged", by: "hook", via: "tool", data: { pr: 5, base: "main", sha: SHA } };
  const item = () => noVerdict(linked(1, 5));
  const repaired = Sync.repairInbox({ items: [{ ...item(), inbox: true, factsSeen: 2 }] }, [verdict, fact]);
  const pending = Sync.applyFacts({ items: [{ ...item(), factsSeen: 2, pendingMerge: fact }] }, [verdict, fact]);
  for (const [name, list] of Object.entries({ repair: repaired, pending: pending.list })) {
    const step = list.items[0].steps[0];
    assert.equal(step.answer, "closed by the merge of PR #5", name);
  }
});
