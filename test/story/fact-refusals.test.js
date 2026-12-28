// #1001 Part B (docs/features/reviews-and-building.md, Spec values 3, 6, 7 and the evidence of 5): the hand-back refuses a bad fact line for both
// roles but at most twice per agent (the third goes through as a finding with a queue line), a cause the agent cannot fix passes at once
// with the finding, the stop keeps the report's last 8 lines under .git/trickster for `story refact`, and the last refusal cause is a note
// in the story's log. The real agents-status hook runs as Claude Code runs it (test/helpers/review-gate.js, helpers/fact-refusals.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { gating } = require("../helpers/review-gate");
const { branchOf, report, handBack, stopOf, refusedLine, evidence, evidenceFile, queueText } = require("../helpers/fact-refusals");

const texts = (p) => p.findings().map((one) => String(one.text)).join("\n");
/** a test-writer line that names the branch's second commit, no Tests first: one: the agent can fix it */
function secondCommit(p) {
  const [, second] = branchOf(p, "feature/t", [["A/first.test.js", "Tests first: first (failing)"], ["A/second.test.js", "Add second test"]]);
  assert.equal(p.start("test-writer", { branch: "feature/t" }).status, 0);
  return report(`branch=feature/t commit=${second} failing=2`);
}

test("the hand-back refuses a test-writer's line that names no Tests first: commit, naming the cause", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const hand = handBack(p, secondCommit(p));
  assert.equal(hand.status, 2, hand.stderr);
  assert.match(hand.stderr, /is not a Tests first: commit/);
});

test("the third refusal for one agent goes through: exit 0, the cause as a finding and one queue line", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const message = secondCommit(p);
  assert.deepEqual([1, 2, 3].map(() => handBack(p, message).status), [2, 2, 0]);
  assert.match(texts(p), /is not a Tests first: commit/, "the finding says why it passed");
  assert.match(queueText(p), /is not a Tests first: commit/, "the main conversation is told");
});

test("the cap counts per agent: a second agent is refused on its first try", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const message = secondCommit(p);
  assert.deepEqual([1, 2, 3].map(() => handBack(p, message, "test-writer-one").status), [2, 2, 0]);
  assert.equal(p.start("test-writer", { branch: "feature/t" }).status, 0);
  assert.equal(handBack(p, message, "test-writer-two").status, 2);
});

test("a cause the agent cannot fix (the branch is gone) passes the hand-back at once, with the finding and the queue line", { timeout: 180000 }, (t) => {
  const p = gating(t);
  assert.equal(p.start("test-writer", { branch: "feature/gone" }).status, 0);
  const hand = handBack(p, report("branch=feature/gone commit=abc1234 failing=2"));
  assert.equal(hand.status, 0, hand.stderr);
  assert.match(texts(p), /branch feature\/gone not found/);
  assert.match(queueText(p), /branch feature\/gone not found/);
});

test("the stop keeps the report's last 8 lines under .git/trickster with the story and agent, refused lines too", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const { id, message } = refusedLine(p);
  const rows = evidence(p);
  assert.ok(rows.length > 0 && rows.length <= 8, `rows: ${rows.length}`);
  assert.ok(rows.every((row) => String(row.story).replace(/^[a-z]-/, "") === "1" && row.agentId === id && row.at), JSON.stringify(rows));
  assert.ok(rows.some((row) => row.line === message.split("\n").at(-1)), "the fact line itself is kept");
});

test("a report of 12 lines keeps only its last 8", { timeout: 180000 }, (t) => {
  const p = gating(t);
  assert.equal(p.start("test-writer", { branch: "feature/gone" }).status, 0);
  const lines = Array.from({ length: 11 }, (_, at) => `note ${at} é`);
  const done = stopOf(p, `DONE: tests é\n${lines.join("\n")}\nProcesses left: none\nfact: tests-written branch=feature/gone commit=abc1234 failing=2`);
  assert.equal(done.status, 0, done.stderr);
  const kept = evidence(p).map((row) => row.line);
  assert.equal(kept.length, 8);
  assert.equal(kept.at(-1), "fact: tests-written branch=feature/gone commit=abc1234 failing=2");
});

test("the next stop prunes evidence rows older than 14 days and keeps newer ones", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const day = 24 * 3600 * 1000;
  const row = (age, line) => JSON.stringify({ story: "1", agentId: "old", at: new Date(Date.now() - age).toISOString(), line });
  fs.mkdirSync(p.trust, { recursive: true });
  fs.writeFileSync(evidenceFile(p), `${row(15 * day, "fact: tests-written old")}\n${row(13 * day, "fact: tests-written recent")}\n`);
  refusedLine(p);
  const kept = evidence(p).map((one) => one.line);
  assert.ok(!kept.includes("fact: tests-written old"), "15 days old: pruned");
  assert.ok(kept.includes("fact: tests-written recent"), "13 days old: kept");
});

test("the last refusal cause is a note in the story's log", { timeout: 180000 }, (t) => {
  const p = gating(t);
  refusedLine(p);
  const notes = p.item().log.filter((entry) => entry.type === "note" && /refused/i.test(String(entry.text)));
  assert.equal(notes.length, 1, JSON.stringify(p.item().log));
  assert.match(String(notes[0].text), /branch feature\/t not found/);
});

test("a hand-back naming a hand-off file that does not exist goes back once (#1190)", { timeout: 180000 }, (t) => {
  const p = gating(t);
  assert.equal(p.start("test-writer", { branch: "feature/x" }).status, 0);
  const path = require("node:path");
  const away = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "Hand off é "));
  t.after(() => { try { fs.rmSync(away, { recursive: true, force: true, maxRetries: 5 }); } catch { /* left in temp */ } });
  const there = path.join(away, "1-handoff.md");
  fs.writeFileSync(there, "x");
  const said = (file) => handBack(p, `DONE: tests é\nHand-off: \`${file}\`\nNot run: none\nProcesses left: none`);
  for (const file of [there, "handoffs/none.md", path.join(p.main, ".trickster", "handoffs", "none.md"), path.join(away, "notes.md")]) {
    assert.equal(said(file).status, 0, file);
  }
  const missing = path.join(away, "none-handoff.md");
  const first = said(missing);
  assert.equal(first.status, 2, first.stderr);
  assert.match(first.stderr, /none-handoff\.md does not exist/);
  assert.equal(said(missing).status, 0, "once only");
});
