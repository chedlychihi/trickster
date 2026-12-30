// #84 Part 0 (docs/specs/orchestrator-guardrails-parts.md, work-router Part 3 "Rounds" journey 4): the owner's four answers
// to the round-cap question, `trickster story answer <id>.<step> "more|accept|split|drop[: <reason>]"`, refused under
// TRICKSTER_AGENT; the dashboard's answer button as the same ruling. The question and the rounds: guardrails-rounds.test.js.
// GitHub is the fake gh (it learns `pr close` in test/helpers/fake-gh.js); the branch is kept, the PR closed.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, gitIn } = require("../helpers/project");
const { asking: asked, LAST } = require("../helpers/guardrails");
const { stageOf } = require("../../scripts/story/stages"); // the stage is derived since #438 Fix 7: the file holds flags and a resolution

const T = { timeout: 180000 };
const say = (run) => `${run.stdout}\n${run.stderr}`;
const stepOf = (p) => p.item().steps.find((one) => one.id === p.step.id);

test("answer more: the question step is resolved by the owner with a decision entry, and no new question is open yet", T, (t) => {
  const p = asked(t);
  const done = p.answer("more");
  assert.equal(done.status, 0, say(done));
  assert.deepEqual([stepOf(p).done, stepOf(p).answer, stepOf(p).doneBy], [true, "more", "owner"]);
  assert.ok(p.item().log.some((one) => one.type === "decision" && one.source === "owner"), JSON.stringify(p.item().log));
  assert.equal(p.item().needs ?? "", "");
  assert.equal(p.open().length, 0);
});

test("answer more: exactly one more fix round, the next CHANGES asks again", T, (t) => {
  const p = asked(t);
  assert.equal(p.answer("more").status, 0);
  p.fix();
  p.changes(["src/f4.js:4 problem 4"]);
  assert.equal(p.questions().length, 2, "a second question");
  assert.equal(p.open().length, 1, "only the second is open");
});

test("#1490: every CHANGES role approves a later head: the question closes by itself, with no ruling, and the round count stays", T, (t) => {
  const p = asked(t);
  p.fix();
  p.verdict("card-reviewer", "APPROVED");
  assert.equal(p.open().length, 1, "one of two CHANGES roles: still open");
  p.verdict("security-reviewer", "APPROVED");
  assert.equal(p.open().length, 0, "closed");
  assert.equal(p.item().needs ?? "", "");
  assert.deepEqual(p.factsOf("approved").filter((one) => one.via === "forced"), []);
  p.fix();
  p.changes(["src/f4.js:4 problem 4"]);
  assert.equal(p.open().length, 1, "the next CHANGES asks at once");
});

test("#1490: the question stays open on an APPROVED at the asked head, and on one of a role that never said CHANGES", T, (t) => {
  const p = asked(t);
  p.verdict("card-reviewer", "APPROVED");
  p.verdict("security-reviewer", "APPROVED");
  assert.equal(p.open().length, 1, "the head the question was asked on");
  p.fix();
  p.verdict("ux-reviewer", "APPROVED");
  assert.equal(p.open().length, 1, "a role that said no CHANGES");
});

test("#1490: the question stays open over approvals at two heads and over a later CHANGES; once closed, a further APPROVED asks nothing", T, (t) => {
  const p = asked(t);
  p.fix();
  p.verdict("card-reviewer", "APPROVED");
  p.fix();
  p.verdict("security-reviewer", "APPROVED");
  assert.equal(p.open().length, 1, "two heads");
  p.fix();
  p.verdict("card-reviewer", "APPROVED");
  p.changes(["src/f4.js:4 problem 4"]);
  p.verdict("security-reviewer", "APPROVED");
  assert.equal(p.open().length, 1, "CHANGES again before the other approved");
  p.fix();
  p.verdict("card-reviewer", "APPROVED");
  p.verdict("security-reviewer", "APPROVED");
  p.verdict("ux-reviewer", "APPROVED");
  assert.deepEqual([p.open().length, p.questions().length], [0, 1]);
});

test("answer accept: each open finding is one Inbox idea, the step resolved, approved via forced", T, (t) => {
  const p = asked(t);
  const done = p.answer("accept");
  assert.equal(done.status, 0, say(done));
  assert.equal(stepOf(p).done, true);
  assert.deepEqual(p.ideas().map((one) => one.title).sort(), LAST.map((finding) => `from #1: ${finding}`).sort());
  const [approved] = p.factsOf("approved");
  assert.equal(approved?.via, "forced", JSON.stringify(p.factsOf("approved")));
  assert.ok(approved.data.reason, "the reason is kept");
});

test("answer split: the open findings go to a new story and the round counts as accepted", T, (t) => {
  const p = asked(t);
  const done = p.answer("split");
  assert.equal(done.status, 0, say(done));
  const made = p.items().find((one) => one.id !== 1 && !one.inbox);
  assert.ok(made, JSON.stringify(p.items().map((one) => [one.id, one.stage])));
  for (const finding of LAST) assert.ok(JSON.stringify(made).includes(finding), finding);
  assert.equal(stepOf(p).done, true);
  assert.equal(p.factsOf("approved")[0]?.via, "forced");
});

test("answer drop: the reason closes the PR through gh, ends the story as dropped and keeps the branch", T, (t) => {
  const p = asked(t);
  const done = p.answer("drop: not worth it é");
  assert.equal(done.status, 0, say(done));
  const close = p.calls().find((args) => args[0] === "pr" && args[1] === "close");
  assert.ok(close, JSON.stringify(p.calls()));
  assert.equal(close[2], "7");
  assert.equal(close.find((arg) => arg.startsWith("--comment=")).slice("--comment=".length), "not worth it é");
  assert.equal(stepOf(p).done, true);
  assert.deepEqual([stageOf(p.item()), p.item().resolution.kind, p.item().resolution.reason], ["done", "dropped", "not worth it é"]);
  assert.equal(gitIn(p.main, "rev-parse", "--verify", "--quiet", "refs/heads/feature/x").trim(), p.head(), "the branch is kept");
});

test("answer drop with no reason, or a reason over 200 characters, is refused: the question stays open, no PR call", T, (t) => {
  const p = asked(t);
  for (const text of ["drop", "drop:", `drop: ${"x".repeat(201)}`]) {
    const done = p.answer(text);
    assert.notEqual(done.status, 0, text.slice(0, 20));
    assert.equal(p.open().length, 1, text.slice(0, 20));
  }
  assert.equal(p.calls().filter((args) => args[1] === "close").length, 0);
  assert.equal(p.item().resolution, undefined);
});

test("answers under TRICKSTER_AGENT are refused: all four, the question stays open, nothing written", T, (t) => {
  const p = asked(t);
  for (const text of ["more", "accept", "split", "drop: because"]) {
    const done = p.answer(text, { ...p.env, TRICKSTER_AGENT: "builder" });
    assert.notEqual(done.status, 0, text);
    assert.equal(p.open().length, 1, text);
  }
  assert.equal(p.ideas().length, 0);
  assert.equal(p.factsOf("approved").length, 0);
  assert.equal(p.calls().filter((args) => args[1] === "close").length, 0);
});

// ---------- the dashboard's answer button: the same ruling, only the four answers

const board = (p) => {
  const { openStore } = require(path.join(ROOT, "scripts", "story", "store.js"));
  const { action } = require(path.join(ROOT, "scripts", "dashboard", "actions.js"));
  const store = openStore(p.main);
  return (text) => action(store, ["api", "stories", "1", "answer"], { text, expect: store.read().items.find((one) => one.id === 1).updatedAt }, Date.now());
};

test("dashboard answer more on a round-cap question answers the step, source owner (dashboard …)", T, (t) => {
  const p = asked(t);
  const done = board(p)("more");
  assert.equal(done.status, 200, JSON.stringify(done));
  assert.deepEqual([stepOf(p).done, stepOf(p).answer], [true, "more"]);
  assert.ok(p.item().log.some((one) => one.type === "decision" && /^owner \(dashboard /.test(one.source)), JSON.stringify(p.item().log));
  assert.equal(p.item().needs ?? "", "");
});

test("dashboard answer maybe on a round-cap question is refused 400 naming the four answers; the question stays open", T, (t) => {
  const p = asked(t);
  const done = board(p)("maybe");
  assert.equal(done.status, 400, JSON.stringify(done));
  for (const word of ["more", "accept", "split", "drop"]) assert.ok(done.body.error.includes(word), done.body.error);
  assert.equal(p.open().length, 1);
});
