// #996 (docs/specs/mechanical-check.md, Test plan: journeys end-check-step, no-requirement, not-applicable, and the rule "ship runs the
// step only without a green row at the head"): the mechanical step is part of the builder's end check (#904); a red is a red end
// check (no green row, so the hand-back refuses as for any red). The four source tests are stubs (test/helpers/mechanical.js).
// The hand-back's own refusal is test/unit/builder-end-check-hook.test.js; here the row it reads is the proof.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { templateSet } = require("../helpers/project");
const { mechanical, ARGS, rows, greenAtHead, lanesRun } = require("../helpers/mechanical");

const templates = templateSet();
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });


const FIX = /stub problem docs[^]*fix: stub-fix-docs\.js: entry docs/;

/** the branch's work: one line in the declared file and a skill, which the docs check touches */
const work = (p) => { p.commit("B/only.txt", "story work é\n"); p.commit("skills/a/SKILL.md", "Run `trickster check`.\n"); };

test("a clean branch: the end check runs the step and its row is green at the head", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates);
  work(p);
  const run = p.check();
  assert.equal(run.status, 0, run.out);
  assert.ok(p.mech().some((call) => call.check === "docs"), "the step ran inside the end check");
  assert.ok(greenAtHead(p), JSON.stringify(rows(p)));
});

test("a mechanical red is a red end check: fix line printed, no lane started, no green row at the head", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates);
  work(p);
  p.red("docs");
  const run = p.check();
  assert.equal(run.status, 1, run.out);
  assert.match(run.out, FIX);
  assert.match(run.out, /^Check stopped: End check red before any lane: .*stub problem docs/m, "no lane ran: stopped, not red"); // #1246
  assert.deepEqual(lanesRun(p), [], "no lane started");
  assert.ok(!greenAtHead(p), "the hand-back finds no green row");
  fs.rmSync(`${p.wt}/RED-docs`);
  assert.equal(p.check().status, 0, "fixed: green again");
  assert.ok(greenAtHead(p));
});

test("another project (none of the four source tests): the end check is green and asks nothing for the step", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates, { stubs: false });
  work(p);
  const run = p.check();
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, /not applicable/i);
  assert.ok(greenAtHead(p));
});

test("--light never runs the step: a red there is no refusal", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates);
  work(p);
  p.red("docs");
  p.check(["--light", "--story", "1"]);
  assert.deepEqual(p.mech(), [], "no check ran under --light");
});

test("ship runs the step as a precheck when no green row exists at the head: a red stops it with the fix line, nothing pushed", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates);
  work(p);
  p.red("docs");
  const run = p.run("ship", [...p.args, "--story", "1"]);
  assert.notEqual(run.status, 0, p.say(run));
  assert.match(p.say(run), FIX);
  assert.ok(p.mech().length > 0, "the precheck called the checks");
  assert.ok(!p.calls().some((args) => args[0] === "pr" && args[1] === "create"), "no PR was opened");
});

test("ship reuses the green row at the head: it does not run the step again, a red after the row does not stop it", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates);
  work(p);
  assert.equal(p.check().status, 0);
  fs.rmSync(p.log, { force: true });
  p.red("docs"); // the row is the proof: ship does not look again
  const run = p.run("ship", [...p.args, "--story", "1"]);
  assert.deepEqual(p.mech(), [], "the step did not run");
  assert.doesNotMatch(p.say(run), /stub problem docs/);
});

test("builderCheck new runs the step too: a red is a red end check", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates, { builderCheck: "new" });
  work(p);
  p.red("docs");
  const run = p.check();
  assert.equal(run.status, 1, run.out);
  assert.match(run.out, FIX);
  assert.ok(!greenAtHead(p));
});

test("builderCheck related asks nothing: a red there runs no check", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates, { builderCheck: "related" });
  work(p);
  p.red("docs");
  p.check();
  assert.deepEqual(p.mech(), [], "the step did not run");
});
