// #84 Part 0 (docs/specs/orchestrator-guardrails-parts.md, work-router Part 3 "Rounds" journeys 1, 2, 5, 7 and the
// fail-closed verdict rule, owner decision 17): reviewers report through the real agents-status hook (a fake node
// `codex` and a fake `gh` are the only outside programs); one round is the verdicts on one head; the third CHANGES round
// writes one `question` step and its needs-you line; a stop with no valid verdict line writes a CHANGES verdict fact
// on the head. The answers, the dashboard button and Away: guardrails-answers.test.js; rounds() itself: work-router.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { rounding } = require("../helpers/guardrails");

const T = { timeout: 180000 };
const WHY = "no valid verdict line";

test("CHANGES rounds on three heads write one question step with the findings and a needs-you line, the third round only", T, (t) => {
  const p = rounding(t);
  p.rounds(2);
  assert.equal(p.questions().length, 0, "two fix rounds are allowed");
  p.fix();
  p.changes(["src/f3.js:3 problem 3"]);
  assert.equal(p.questions().length, 1);
  const [step] = p.open();
  assert.match(step.text, /^Round cap: #1 still CHANGES after 2 fix rounds\. Open findings: .*src\/f3\.js:3 problem 3/);
  assert.ok(p.item().needs.includes(`Answer step ${step.id}:`), p.item().needs);
});

test("two roles' CHANGES on one head are one round: two heads with two reviewers each write no question", T, (t) => {
  const p = rounding(t);
  p.changes(["src/a.js:1 one"]);
  p.changes(["src/b.js:2 two"], "security-reviewer");
  p.fix();
  p.changes(["src/a.js:1 one"]);
  p.changes(["src/b.js:2 two"], "security-reviewer");
  assert.equal(p.questions().length, 0, "four CHANGES reports, two rounds");
  p.fix();
  p.changes(["src/a.js:1 one"]);
  assert.equal(p.questions().length, 1, "the third head is the third round");
});

test("two reviewers' CHANGES on the question's head write one question: the second reviewer's finding joins it", T, (t) => {
  const p = rounding(t);
  p.rounds(2);
  p.fix();
  p.changes(["src/c.js:3 card finding"]);
  p.changes(["src/s.js:4 security finding"], "security-reviewer");
  assert.equal(p.questions().length, 1, JSON.stringify(p.item().steps));
  assert.match(p.open()[0].text, /src\/c\.js:3 card finding.*src\/s\.js:4 security finding/s);
});

test("BLOCKED, CHANGES, BLOCKED, CHANGES write no question: BLOCKED rounds are not counted; one more CHANGES writes it", T, (t) => {
  const p = rounding(t);
  p.verdict("card-reviewer", "BLOCKED");
  p.fix();
  p.changes(["src/a.js:1 one"]);
  p.fix();
  p.verdict("card-reviewer", "BLOCKED");
  p.fix();
  p.changes(["src/b.js:2 two"]);
  assert.equal(p.questions().length, 0);
  p.fix();
  p.changes(["src/c.js:3 three"]);
  assert.equal(p.questions().length, 1);
});

test("a question over 2000 code points is cut under the limit and ends with the more: pointer to the hand-off", T, (t) => {
  const p = rounding(t);
  p.rounds(2);
  p.fix();
  p.changes(Array.from({ length: 40 }, (_, at) => `src/long${at}.js:${at + 1} ${"é".repeat(120)}`));
  assert.equal(p.questions().length, 1);
  const { text } = p.open()[0];
  assert.ok([...text].length <= 2000, `${[...text].length} code points`);
  assert.match(text, /more: \S+$/);
});

// ---------- fail closed (decision 17): a reviewer stop with no valid verdict line is a CHANGES round on the head

/** two valid CHANGES rounds, then `bad(p)` on the third head: a CHANGES verdict fact on that head, counted, the question written */
function failsClosed(name, bad) {
  test(`fail closed: ${name} writes a CHANGES verdict fact on the head, counts as a round and never approves`, T, (t) => {
    const p = rounding(t);
    p.rounds(2);
    const old = p.head();
    p.fix();
    bad(p, old);
    const fact = p.verdicts().findLast((one) => one.data.sha === p.head());
    assert.ok(fact, JSON.stringify(p.verdicts()));
    assert.deepEqual([fact.data.role, fact.data.verdict, fact.data.why], ["card-reviewer", "CHANGES", WHY]);
    assert.equal(p.factsOf("approved").length, 0);
    assert.equal(p.questions().length, 1, "the third round, counted");
  });
}
failsClosed("a report with no verdict line", (p) => p.verdict("card-reviewer", "APPROVED", { line: "" }));
failsClosed("a malformed verdict line", (p) => p.verdict("card-reviewer", "APPROVED", { line: `verdict: LGTM sha=${p.head()}` }));
failsClosed("a short sha", (p) => p.verdict("card-reviewer", "APPROVED", { sha: p.head().slice(0, 7) }));
failsClosed("a sha of an older head", (p, old) => p.verdict("card-reviewer", "APPROVED", { sha: old }));

test("fail closed: a bare APPROVED first line is no longer an approval: no approved fact, a CHANGES verdict fact", T, (t) => {
  const p = rounding(t);
  p.say("card-reviewer", "APPROVED: spec and quality");
  assert.equal(p.factsOf("approved").length, 0);
  assert.deepEqual(p.verdicts().map((one) => [one.data.role, one.data.verdict, one.data.sha, one.data.why]), [["card-reviewer", "CHANGES", p.head(), WHY]]);
});

test("fail closed: a stop of a reviewer started on a branch that does not resolve writes a CHANGES fact on sha unknown", T, (t) => {
  const p = rounding(t);
  p.say("card-reviewer", `APPROVED: reviewed\nverdict: APPROVED sha=${p.head()}`, { branch: "feature/gone" });
  assert.deepEqual(p.verdicts().map((one) => [one.data.verdict, one.data.sha]), [["CHANGES", "unknown"]]);
  assert.equal(p.factsOf("approved").length, 0);
});

test("fail closed: a builder's report with no verdict line writes no verdict fact (only reviewer roles)", T, (t) => {
  const p = rounding(t);
  p.say("builder", "DONE: built it");
  assert.equal(p.verdicts().length, 0);
});

// ---------- the [lens=] parse

test("a verdict line with lens=performance records the role card-reviewer/performance in the verdict fact and the report", T, (t) => {
  const p = rounding(t);
  p.verdict("card-reviewer", "CHANGES", { lens: "performance", brief: "performance", findings: ["src/a.js:1 slow"] });
  const [fact] = p.verdicts();
  assert.deepEqual([fact.data.role, fact.data.verdict, fact.data.sha], ["card-reviewer/performance", "CHANGES", p.head()]);
  assert.ok(p.item().log.some((one) => one.type === "report" && one.role === "card-reviewer/performance"), JSON.stringify(p.item().log));
});

test("a bad lens name logs a finding and writes the fail-closed CHANGES fact for the reviewer's own role", T, (t) => {
  const p = rounding(t);
  p.verdict("card-reviewer", "APPROVED", { lens: "../evil" });
  assert.ok(p.item().log.some((one) => one.type === "finding" && /lens/i.test(one.text)), JSON.stringify(p.item().log));
  assert.deepEqual(p.verdicts().map((one) => [one.data.role, one.data.verdict, one.data.sha, one.data.why]), [["card-reviewer", "CHANGES", p.head(), WHY]]);
  assert.equal(p.factsOf("approved").length, 0);
});

// #452: Windows CI's TEMP is an 8.3 name (RUNNER~1) while git gives the long one; a link to the project stands in for it
test("the more: pointer stays inside the project when the project folder is reached under another name", T, (t) => {
  const p = rounding(t);
  const other = require("node:path").join(p.dir, "other name é");
  require("node:fs").symlinkSync(p.main, other, "junction"); // a junction needs no right on Windows; ignored elsewhere
  p.main = other;
  p.rounds(2);
  p.fix();
  p.changes(Array.from({ length: 40 }, (_, at) => `src/long${at}.js:${at + 1} ${"é".repeat(120)}`)); // cut: the pointer shows
  assert.match(p.open()[0].text, /more: (?!\.\.)\S+handoffs\/1\.json$/);
});
