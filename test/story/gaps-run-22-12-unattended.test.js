// #1172 value 16 (docs/specs/workflow-gaps-run-22-12.md, Test plan): unattended (Away, or nightRun on and not past its end) the
// orchestrator answers a round cap with `story answer <id>.<step> <answer> --unattended`: more, accept or split, once per story
// and night, named `orchestrator`. The question and the owner's four answers: guardrails-answers.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { templateSet } = require("../helpers/project");
const { rounding, asking } = require("../helpers/guardrails");
const { seedState, HOUR } = require("../helpers/switch");
const { trustDir } = require("../../scripts/lib/main-checkout");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const say = (run) => `${run.stdout}\n${run.stderr}`;
const hhmm = (ms) => { const d = new Date(Date.now() + ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

/** the night run on (started an hour ago, ends in an hour) or lapsed (started 10 hours ago, ended 5 hours ago) */
const night = (p, on = true) => seedState(trustDir(p.main), { nightRun: { value: hhmm(on ? HOUR : -5 * HOUR), at: new Date(Date.now() - (on ? 1 : 10) * HOUR).toISOString(), by: "owner" } });
const away = (p) => { p.git("config", "--local", "trickster.mode", "away"); p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + HOUR).toISOString()); };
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
  test(`in a night run --unattended answers ${word} in the orchestrator's name`, { timeout: 120000 }, (t) => {
    const p = capped(t);
    night(p);
    byOrchestrator(p, unattended(p, word), word);
  });
}

test("Away --unattended answers in the orchestrator's name", { timeout: 120000 }, (t) => {
  const p = capped(t);
  away(p);
  byOrchestrator(p, unattended(p, "more"), "more");
});

test("after an unattended more the rounds count from the answer, and a second unattended answer that night is refused", { timeout: 120000 }, (t) => {
  const p = capped(t);
  night(p);
  byOrchestrator(p, unattended(p, "more"), "more");
  assert.equal(p.open().length, 0, "no new question yet");
  p.fix();
  p.changes(["src/f4.js:4 problem 4"]);
  assert.equal(p.open().length, 1, "one more fix round, then asked again");
  const second = p.open()[0].id;
  refused(p, unattended(p, "more"), second);
});

for (const [name, set] of [["with no night run and not Away", () => {}], ["once the night run is past its end", (p) => night(p, false)]]) {
  test(`--unattended is refused ${name}`, { timeout: 120000 }, (t) => {
    const p = capped(t);
    set(p);
    refused(p, unattended(p, "more"));
  });
}

test("--unattended is refused to a subagent", { timeout: 120000 }, (t) => {
  const p = capped(t);
  night(p);
  refused(p, unattended(p, "more", p.step.id, { ...p.env, TRICKSTER_AGENT: "builder" }));
});

test("--unattended never drops a story", { timeout: 120000 }, (t) => {
  const p = capped(t);
  night(p);
  refused(p, unattended(p, "drop: not worth it é"));
  assert.equal(p.item().resolution, undefined);
});

test("--unattended answers no other question step", { timeout: 120000 }, (t) => {
  const p = capped(t);
  night(p);
  assert.equal(p.story(["step", "add", "1", "question", "Which colour é?"]).status, 0);
  const other = p.item().steps.at(-1).id;
  refused(p, unattended(p, "more", other), other);
});

// #1289 part C: a night run may give one more round over a security finding; Away may not
test("over an open security-reviewer CHANGES --unattended allows more in a night run only, never accept or split, once", { timeout: 120000 }, (t) => {
  const p = asking(t);
  night(p);
  away(p);
  refused(p, unattended(p, "more")); // Away, the night run still on
  p.git("config", "--local", "--unset", "trickster.mode");
  p.git("config", "--local", "--unset", "trickster.awayUntil");
  for (const word of ["accept", "split"]) refused(p, unattended(p, word));
  byOrchestrator(p, unattended(p, "more"), "more");
  assert.equal(p.factsOf("approved").length, 0, "no approval is written");
});

test("in a night run --unattended allows more over an open CHANGES of a security lens", { timeout: 120000 }, (t) => {
  const p = capped(t);
  p.verdict("security-reviewer", "CHANGES", { lens: "permissions", findings: ["src/p.js:1 too open"] });
  night(p);
  for (const word of ["accept", "split"]) refused(p, unattended(p, word));
  byOrchestrator(p, unattended(p, "more"), "more");
});

test("with an open ux-reviewer CHANGES --unattended refuses accept and split and allows more", { timeout: 120000 }, (t) => {
  const p = capped(t);
  p.changes(["web/a.html:1 the head sits wrong"], "ux-reviewer");
  night(p);
  for (const word of ["accept", "split"]) refused(p, unattended(p, word));
  byOrchestrator(p, unattended(p, "more"), "more");
});

for (const word of ["accept", "split"]) {
  test(`--unattended ${word} names the question's sha in the approval`, { timeout: 120000 }, (t) => {
    const p = capped(t);
    night(p);
    byOrchestrator(p, unattended(p, word), word);
    assert.equal(p.factsOf("approved")[0].data.sha, p.step.sha);
  });
}

test("--unattended refuses accept and split once the head moved past the question's sha, and allows more", { timeout: 120000 }, (t) => {
  const p = capped(t);
  night(p);
  p.fix();
  for (const word of ["accept", "split"]) refused(p, unattended(p, word));
  byOrchestrator(p, unattended(p, "more"), "more");
});

test("a night starts at the later turn-on: Away turned on after an answer allows one more", { timeout: 120000 }, (t) => {
  const p = capped(t);
  night(p);
  byOrchestrator(p, unattended(p, "more"), "more");
  p.fix();
  p.changes(["src/f4.js:4 problem 4"]);
  const second = p.open()[0].id;
  refused(p, unattended(p, "more"), second);
  away(p);
  p.git("config", "--local", "trickster.awayStarted", new Date().toISOString());
  const again = unattended(p, "more", second);
  assert.equal(again.status, 0, say(again));
});

test("in a night run an answer from inside Claude Code without the flag is refused and names it", { timeout: 120000 }, (t) => {
  const p = capped(t);
  night(p);
  const done = p.answer("accept", { ...p.env, CLAUDECODE: "1" });
  refused(p, done);
  assert.match(say(done), /--unattended/);
});

test("in a night run the owner's own terminal answers without the flag", { timeout: 120000 }, (t) => {
  const p = capped(t);
  night(p);
  const done = p.answer("accept", { ...p.env, CLAUDECODE: "" });
  assert.equal(done.status, 0, say(done));
  assert.equal(stepOf(p).doneBy, "owner");
});

test("a security CHANGES written while the unattended answer waits for the store refuses it", { timeout: 120000 }, (t) => {
  const p = capped(t);
  night(p);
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
