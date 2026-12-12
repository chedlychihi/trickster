// #893 (docs/specs/root-cause-first.md): a problem that holds work up states its root cause first.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const text = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\s+/g, " ");

test("orchestrate skill: the playbook loop says root cause first", { timeout: 120000 }, () => {
  assert.match(text("skills", "orchestrate", "SKILL.md"), /root cause/i);
});

test("rule playbook-loop: root cause first, then the fix of today's case", { timeout: 120000 }, () => {
  assert.match(text("rules", "playbook-loop.md"), /root cause.{0,300}(rule, gate, prompt or code).{0,200}today's case/i);
});

test("rule story-writing: a problem story starts Root cause, Improve, Fix", { timeout: 120000 }, () => {
  assert.match(text("rules", "story-writing.md"), /Root cause:.{0,200}Improve:.{0,200}Fix:/);
});

test("the lesson goes where agents read it, in rule playbook-loop, the one home of the words", { timeout: 120000 }, () => {
  for (const f of [["rules", "playbook-loop.md"]]) {
    assert.match(text(...f), /the lesson goes where agents read it: a line in the project's team playbook \(or the owner playbook\), or a trap that stops the mistake.{0,120}in the same PR as the fix/i, f.join("/"));
  }
});

test("skill and story-writing rule each point at playbook-loop and name the four topics", { timeout: 120000 }, () => {
  for (const f of [["skills", "orchestrate", "SKILL.md"], ["rules", "story-writing.md"]]) {
    assert.match(text(...f), /scope.{0,40}order.{0,60}lesson.{0,20}home.{0,40}Q&A round.{0,80}rule `playbook-loop`/i, f.join("/"));
  }
});

test("team playbook points at rule playbook-loop", { timeout: 120000 }, () => {
  assert.match(text("docs", "rules", "team-playbook.md"), /root cause.{0,400}playbook-loop/i);
});

// The words live once, in rule playbook-loop (fewer-tokens: no 8+ word sentence in 2 product files); the others point at it.
const PRODUCT = [["rules", "playbook-loop.md"]];
const each = (pattern) => { for (const f of PRODUCT) assert.match(text(...f), pattern, f.join("/")); };

test("scope: anything that held work up, and a plain feature request is not in scope", { timeout: 120000 }, () => {
  each(/held work up.{0,300}(gate refusal|review round|stuck agent|redundant step).{0,300}plain feature request.{0,40}not in scope/i);
});

test("order: a blocker gets the smallest unblock now; its story stays open until the lesson is recorded", { timeout: 120000 }, () => {
  each(/smallest unblock now.{0,300}stays open until the root cause is found, improved and the lesson (is )?recorded/i);
});

test("lesson home: a trap if a script can detect it, else one playbook line; the owner says yes", { timeout: 120000 }, () => {
  each(/(script can detect|detectable by a script).{0,200}trap.{0,200}(else|otherwise|anything else).{0,100}(one )?playbook line.{0,300}owner('s)? (yes|says yes|approves)/i);
});

test("one Q&A round before the test-writer for every new story or behaviour change", { timeout: 120000 }, () => {
  each(/(new story or behaviou?r change|owner-dictated rule).{0,300}one Q&A round.{0,120}(before|ahead of).{0,40}test-writer/i);
});

test("story shape: Root cause, Improve (names the rule, gate, prompt or code and the lesson's home), Fix; no close on an empty Root cause", { timeout: 120000 }, () => {
  assert.match(text("rules", "story-writing.md"), /Improve.{0,200}(rule, gate, prompt or code).{0,200}lesson'?s? home.{0,300}(does not close|never closes|cannot close).{0,80}Root cause.{0,40}empty/i);
});

test("close guard: story resolve done on a problem story with an empty Root cause is refused, naming the heading", { timeout: 120000 }, (t) => {
  const { storyProject } = require("../helpers/story-mgmt");
  const p = storyProject(t);
  const shape = (cause) => `Root cause: ${cause}\nImprove: the playbook-loop rule\nFix: unblock the gate`;
  p.ok("add", "Gate held work up", "--details", shape(""));
  const empty = p.run("resolve", String(p.id("Gate held work up")), "done", "--no-pr", "--reason", "docs only");
  assert.equal(empty.status, 1, `expected a refusal: ${empty.stdout}`);
  assert.match(empty.stderr, /Root cause/);
  assert.equal(p.item(p.id("Gate held work up")).stage === "done", false, "the story stays open");
  p.ok("add", "Gate held work up again", "--details", shape("the gate read a stale file"));
  p.ok("resolve", String(p.id("Gate held work up again")), "done", "--no-pr", "--reason", "docs only");
});
