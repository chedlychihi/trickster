// #84 Part 0 (docs/specs/orchestrator-guardrails-parts.md, work-router Part 3 "Rounds" journey 4): the owner's four answers
// to the round-cap question, `trickster story answer <id>.<step> "more|accept|split|drop[: <reason>]"`, refused under
// TRICKSTER_AGENT; the dashboard's answer button as the same ruling. The question and the rounds: guardrails-rounds.test.js.
// GitHub is the fake gh (it learns `pr close` in test/helpers/fake-gh.js); the branch is kept, the PR closed.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, gitIn } = require("../helpers/project");
const { put } = require("../helpers/ship");
const { rounding } = require("../helpers/guardrails");

const T = { timeout: 180000 };
const say = (run) => `${run.stdout}\n${run.stderr}`;
const LAST = ["src/f3.js:3 problem 3", "src/s.js:4 security finding"];

/** story #1 asked at the round cap: three CHANGES heads, the last with two findings, PR #7 linked and open */
function asked(t) {
  const p = rounding(t);
  p.rounds(2);
  p.fix();
  p.changes([LAST[0]]);
  p.changes([LAST[1]], "security-reviewer");
  assert.equal(p.open().length, 1, "the question is open");
  put(p.dir, "github.json", JSON.stringify([{ number: 7, state: "OPEN", title: "A change", headRefName: "feature/x", headRefOid: p.head(), baseRefName: "main" }]));
  const linked = p.story(["fact", "1", "pr", "--force", "test setup: no tool wrote it", "--by", "ship", "--data", JSON.stringify({ pr: 7, branch: "feature/x" })]);
  assert.equal(linked.status, 0, say(linked));
  p.step = p.open()[0];
  p.items = () => JSON.parse(fs.readFileSync(path.join(p.state, "stories.json"), "utf8")).items;
  p.ideas = () => p.items().filter((one) => one.stage === "inbox");
  return p;
}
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
  const made = p.items().find((one) => one.id !== 1 && one.stage !== "inbox");
  assert.ok(made, JSON.stringify(p.items().map((one) => [one.id, one.stage])));
  for (const finding of LAST) assert.ok(JSON.stringify(made).includes(finding), finding);
  assert.equal(stepOf(p).done, true);
  assert.equal(p.factsOf("approved")[0]?.via, "forced");
});

test("answer drop: the reason closes the PR through gh, resolves the story wont-do and keeps the branch", T, (t) => {
  const p = asked(t);
  const done = p.answer("drop: not worth it é");
  assert.equal(done.status, 0, say(done));
  const close = p.calls().find((args) => args[0] === "pr" && args[1] === "close");
  assert.ok(close, JSON.stringify(p.calls()));
  assert.equal(close[2], "7");
  assert.equal(close[close.indexOf("--comment") + 1], "not worth it é");
  assert.equal(stepOf(p).done, true);
  assert.deepEqual([p.item().stage, p.item().resolution.kind, p.item().resolution.reason], ["done", "wont-do", "not worth it é"]);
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
