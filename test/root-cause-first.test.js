// #893 (docs/specs/root-cause-first.md): a problem that holds work up states its root cause first.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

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

test("the lesson goes where agents read it, in the same words in skill and both rules", { timeout: 120000 }, () => {
  for (const f of [["skills", "orchestrate", "SKILL.md"], ["rules", "playbook-loop.md"], ["rules", "story-writing.md"]]) {
    assert.match(text(...f), /the lesson goes where agents read it: a line in the project's team playbook \(or the owner playbook\), or a trap that stops the mistake.{0,120}in the same PR as the fix/i, f.join("/"));
  }
});

test("team playbook points at rule playbook-loop", { timeout: 120000 }, () => {
  assert.match(text("docs", "rules", "team-playbook.md"), /root cause.{0,400}playbook-loop/i);
});
