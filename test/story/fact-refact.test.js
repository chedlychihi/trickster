// #1001 Part B (docs/features/reviews-and-building.md, Spec value 5, Use case "the agent is gone"): `trickster story refact <id>` re-reads the
// evidence the stop kept (.git/trickster/report-lines.jsonl) and records the lines that now pass the validator, `via: "refact"`, only
// from the main conversation, never from input. The real hook writes the evidence (test/helpers/fact-refusals.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { gating } = require("../helpers/review-gate");
const { refusedLine, stopOf, evidence, evidenceFile, refact } = require("../helpers/fact-refusals");
const { loggedCmd } = require("../helpers/story-facts-setup");

/** the line was refused (its branch missing); then the branch exists at its commit: the line is valid now */
function nowValid(p) {
  const made = refusedLine(p);
  assert.equal(p.factsOf("tests-written").length, 0);
  p.branch("feature/t", made.sha);
  return made;
}

test("refact records a tests-written line that is valid now: via refact, the line's own commit", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const { sha } = nowValid(p);
  const done = refact(p);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  const [one, ...rest] = p.factsOf("tests-written");
  assert.equal(rest.length, 0);
  assert.equal(one.via, "refact");
  assert.equal(one.data.commit, sha);
});

test("refact twice records the line once", { timeout: 180000 }, (t) => {
  const p = gating(t);
  nowValid(p);
  assert.equal(refact(p).status, 0);
  refact(p);
  assert.equal(p.factsOf("tests-written").length, 1);
});

test("refact records nothing for a line that still fails the validator", { timeout: 180000 }, (t) => {
  const p = gating(t);
  refusedLine(p); // the branch is still missing
  const done = refact(p);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /feature\/t not found/);
  assert.equal(p.factsOf("tests-written").length, 0);
});

test("refact re-validates: a forged evidence row naming a commit that is no first commit records nothing", { timeout: 180000 }, (t) => {
  const p = gating(t);
  fs.mkdirSync(p.trust, { recursive: true });
  fs.writeFileSync(evidenceFile(p), `${JSON.stringify({ story: "1", agentId: "forger", at: new Date().toISOString(), line: "fact: tests-written branch=feature/x commit=deadbee failing=2" })}\n`);
  const done = refact(p);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /commit/);
  assert.equal(p.factsOf("tests-written").length, 0);
});

test("refact with no evidence says so and records nothing", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const done = refact(p);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /no evidence/i);
});

test("refact reads the evidence of the story named, never another story's", { timeout: 180000 }, (t) => {
  const p = gating(t);
  nowValid(p);
  assert.equal(p.run("story", ["add", "Other é", "--kind", "chore"], { cwd: p.main }).status, 0);
  const done = refact(p, ["2"]);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /no evidence/i);
  assert.equal(p.factsOf("tests-written").length + p.factsOf("tests-written", 2).length, 0);
});

test("refact takes no --data", { timeout: 180000 }, (t) => {
  const p = gating(t);
  nowValid(p);
  const done = refact(p, ["1", "--data", '{"commit":"abc1234"}']);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /--data/);
  assert.equal(p.factsOf("tests-written").length, 0);
});

test("refact refuses a built line when the branch head moved since the report", { timeout: 180000 }, (t) => {
  const p = gating(t);
  assert.equal(p.start("builder").status, 0);
  const old = p.head();
  assert.equal(stopOf(p, `DONE: built é\nProcesses left: none\nfact: built branch=feature/x commit=${old}`, "builder-1", "builder").status, 0);
  assert.equal(p.factsOf("built").length, 0, "no green check yet: the line was refused");
  assert.ok(evidence(p).length > 0);
  p.commit("A/later.txt", "later\n");
  p.addRuns([p.checkRow({ sha: old }), p.checkRow()]);
  const done = refact(p);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /moved/i);
  assert.equal(p.factsOf("built").length, 0);
});

test("refact records a built line when the head did not move and its check is green now", { timeout: 180000 }, (t) => {
  const p = gating(t);
  assert.equal(p.start("builder").status, 0);
  assert.equal(stopOf(p, `DONE: built é\nProcesses left: none\nfact: built branch=feature/x commit=${p.head()}`, "builder-1", "builder").status, 0);
  assert.equal(p.factsOf("built").length, 0);
  p.addRuns([p.checkRow()]);
  const done = refact(p);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.equal(p.factsOf("built").length, 1);
  assert.equal(p.factsOf("built")[0].via, "refact");
});

test("a subagent (TRICKSTER_AGENT set) is refused, also for its own evidence line", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const { id } = nowValid(p);
  for (const agent of ["builder", id]) {
    const done = refact(p, ["1"], { TRICKSTER_AGENT: agent });
    assert.notEqual(done.status, 0);
    assert.match(done.stderr, /subagent/i);
  }
  assert.equal(p.factsOf("tests-written").length, 0);
});

test("a subagent with TRICKSTER_AGENT unset is refused through the call log", { timeout: 180000 }, (t) => {
  const p = gating(t);
  nowValid(p);
  loggedCmd(p, "test-writer", 1000, "story refact 1");
  const done = refact(p);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /subagent/i);
  assert.equal(p.factsOf("tests-written").length, 0);
});

test("the main conversation's own logged refact call wins over an agent's call 3 s earlier", { timeout: 180000 }, (t) => {
  const p = gating(t);
  nowValid(p);
  loggedCmd(p, "builder", 4000, null);
  loggedCmd(p, null, 1000, "story refact 1");
  const done = refact(p);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.equal(p.factsOf("tests-written").length, 1);
});

test("refact keeps the report's open problem: the built line records with concerns", { timeout: 180000 }, (t) => {
  const p = gating(t);
  assert.equal(p.start("builder").status, 0);
  const many = Array.from({ length: 9 }, (_, n) => `remark ${n}`).join("\n");
  assert.equal(stopOf(p, `DONE: built é\n- **open:** a red lane\n${many}\nProcesses left: none\nfact: built branch=feature/x commit=${p.head()}`, "builder-1", "builder").status, 0);
  p.addRuns([p.checkRow()]);
  const done = refact(p);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.equal(p.factsOf("built")[0].data.concerns, true);
});
