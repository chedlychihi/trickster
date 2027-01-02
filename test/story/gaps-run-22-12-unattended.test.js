// #1172 value 16 (workflow-gaps-run-22-12 spec, folded, Test plan): unattended (Away, #1491: also past its time, for running work) the
// orchestrator answers a round cap with `story answer <id>.<step> <answer> --unattended`: more, accept or split, once per story
// and Away, named `orchestrator`. The question and the owner's four answers: guardrails-answers.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { templateSet } = require("../helpers/project");
const { rounding, asking } = require("../helpers/guardrails");
const { seedAway, HOUR } = require("../helpers/switch");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const say = (run) => `${run.stdout}\n${run.stderr}`;
/** Away since an hour ago, ending in an hour, or (`over`) started 10 hours ago with its time up 5 hours ago */
const away = (p, over = false, since = Date.now() - (over ? 10 : 1) * HOUR) => seedAway(p.main, { since, until: Date.now() + (over ? -5 : 1) * HOUR });
const unattended = (p, word, step = p.open()[0].id, env = p.env) => p.run("story", ["answer", `1.${step}`, word, "--unattended"], { cwd: p.main, env });

/** story #1 asked at the round cap with only the card-reviewer's CHANGES open */
function capped(t) {
  const p = rounding(t, { template: tpls });
  p.rounds(2);
  p.fix();
  p.changes(["src/f3.js:3 problem 3"]);
  assert.equal(p.open().length, 1, "the question is open");
  p.step = p.open()[0];
  return p;
}
const stepOf = (p, id = p.step.id) => p.item().steps.find((one) => one.id === id);

/** the answer passed and every record of it names the orchestrator */
function byOrchestrator(p, run, word) {
  assert.equal(run.status, 0, say(run));
  assert.deepEqual([stepOf(p).done, stepOf(p).answer, stepOf(p).doneBy], [true, word, "orchestrator"]);
  const decision = p.item().log.findLast((one) => one.type === "decision");
  assert.match(JSON.stringify(decision), /orchestrator/);
  assert.doesNotMatch(decision.text, /You:/, "never in the owner's name");
  if (word !== "more") assert.deepEqual(p.factsOf("approved").map((one) => one.by), ["orchestrator"]);
}
const refused = (p, run, step = p.step.id) => {
  assert.notEqual(run.status, 0, say(run));
  assert.equal(stepOf(p, step).done ?? false, false, "the question stays open");
  assert.equal(p.factsOf("approved").filter((one) => one.via === "forced").length, 0);
};

for (const word of ["more", "accept", "split"]) {
  test(`in Away --unattended answers ${word} in the orchestrator's name`, { timeout: 120000 }, (t) => {
    const p = capped(t);
    away(p);
    byOrchestrator(p, unattended(p, word), word);
  });
}

test("after an unattended more the rounds count from the answer, and a second unattended answer in the same run is refused", { timeout: 120000 }, (t) => {
  const p = capped(t);
  away(p);
  byOrchestrator(p, unattended(p, "more"), "more");
  assert.equal(p.open().length, 0, "no new question yet");
  p.fix();
  p.changes(["src/f4.js:4 problem 4"]);
  assert.equal(p.open().length, 1, "one more fix round, then asked again");
  const second = p.open()[0].id;
  refused(p, unattended(p, "more"), second);
});

test("--unattended is refused when not away", { timeout: 120000 }, (t) => {
  const p = capped(t);
  refused(p, unattended(p, "more"));
});

// value 5: running work is finished past the time, its fix rounds too
test("past Away's time --unattended still answers the running story's round cap", { timeout: 120000 }, (t) => {
  const p = capped(t);
  away(p, true);
  byOrchestrator(p, unattended(p, "more"), "more");
});

test("--unattended is refused to a subagent", { timeout: 120000 }, (t) => {
  const p = capped(t);
  away(p);
  refused(p, unattended(p, "more", p.step.id, { ...p.env, TRICKSTER_AGENT: "builder" }));
});

test("--unattended never drops a story", { timeout: 120000 }, (t) => {
  const p = capped(t);
  away(p);
  refused(p, unattended(p, "drop: not worth it é"));
  assert.equal(p.item().resolution, undefined);
});

test("--unattended answers no other question step", { timeout: 120000 }, (t) => {
  const p = capped(t);
  away(p);
  assert.equal(p.story(["step", "add", "1", "question", "Which colour é?"]).status, 0);
  const other = p.item().steps.at(-1).id;
  refused(p, unattended(p, "more", other), other);
});

// #1491: Away may give one more round over a security finding (the merge still needs the approval), never accept or split
test("over an open security-reviewer CHANGES --unattended allows more in Away, never accept or split, once", { timeout: 120000 }, (t) => {
  const p = asking(t);
  refused(p, unattended(p, "more")); // not away
  away(p);
  for (const word of ["accept", "split"]) refused(p, unattended(p, word));
  byOrchestrator(p, unattended(p, "more"), "more");
  assert.equal(p.factsOf("approved").length, 0, "no approval is written");
});

test("in Away --unattended allows more over an open security CHANGES", { timeout: 120000 }, (t) => {
  const p = capped(t);
  p.verdict("security-reviewer", "CHANGES", { findings: ["src/p.js:1 too open"] });
  away(p);
  for (const word of ["accept", "split"]) refused(p, unattended(p, word));
  byOrchestrator(p, unattended(p, "more"), "more");
});

test("with an open ux-reviewer CHANGES --unattended refuses accept and split and allows more", { timeout: 120000 }, (t) => {
  const p = capped(t);
  p.changes(["web/a.html:1 the head sits wrong"], "ux-reviewer");
  away(p);
  for (const word of ["accept", "split"]) refused(p, unattended(p, word));
  byOrchestrator(p, unattended(p, "more"), "more");
});

for (const word of ["accept", "split"]) {
  test(`--unattended ${word} names the question's sha in the approval`, { timeout: 120000 }, (t) => {
    const p = capped(t);
    away(p);
    byOrchestrator(p, unattended(p, word), word);
    assert.equal(p.factsOf("approved")[0].data.sha, p.step.sha);
  });
}

test("--unattended refuses accept and split once the head moved past the question's sha, and allows more", { timeout: 120000 }, (t) => {
  const p = capped(t);
  away(p);
  p.fix();
  for (const word of ["accept", "split"]) refused(p, unattended(p, word));
  byOrchestrator(p, unattended(p, "more"), "more");
});

// one answer per Away run: a second start phrase only moves the end (value 2), a run after "back" allows one more
test("a new Away after an answer allows one more; a moved end does not", { timeout: 120000 }, (t) => {
  const p = capped(t), since = Date.now() - HOUR;
  away(p, false, since);
  byOrchestrator(p, unattended(p, "more"), "more");
  p.fix();
  p.changes(["src/f4.js:4 problem 4"]);
  const second = p.open()[0].id;
  away(p, false, since);
  refused(p, unattended(p, "more"), second);
  away(p, false, Date.now());
  const again = unattended(p, "more", second);
  assert.equal(again.status, 0, say(again));
});

test("in Away an answer from inside Claude Code without the flag is refused and names it", { timeout: 120000 }, (t) => {
  const p = capped(t);
  away(p);
  const done = p.answer("accept", { ...p.env, CLAUDECODE: "1" });
  refused(p, done);
  assert.match(say(done), /--unattended/);
});

test("in Away the owner's own terminal answers without the flag", { timeout: 120000 }, (t) => {
  const p = capped(t);
  away(p);
  const done = p.answer("accept", { ...p.env, CLAUDECODE: "" });
  assert.equal(done.status, 0, say(done));
  assert.equal(stepOf(p).doneBy, "owner");
});

test("a security CHANGES written while the unattended answer waits for the store refuses it", { timeout: 120000 }, (t) => {
  const p = capped(t);
  away(p);
  const late = path.join(p.dir, "late verdict é.js");
  const fact = { ts: new Date().toISOString(), story: "1", kind: "verdict", by: "security-reviewer", data: { role: "security-reviewer", verdict: "CHANGES", sha: p.step.sha } };
  fs.writeFileSync(late, `const fs = require("node:fs");
const cap = require(${JSON.stringify(path.join(ROOT, "scripts", "story", "round-cap.js"))});
const real = cap.unattendedRefusal;
let written = false;
cap.unattendedRefusal = (store, ...rest) => {
  const out = real(store, ...rest);
  if (!written) { written = true; fs.appendFileSync(store.factsFile, ${JSON.stringify(`${JSON.stringify(fact)}\n`)}); }
  return out;
};`);
  refused(p, unattended(p, "accept", p.step.id, { ...p.env, NODE_OPTIONS: `--require "${late.replace(/\\/g, "/")}"` }));
});
