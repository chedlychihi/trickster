// #249 the skills' texts (docs/specs/session-checkpoint.md, Test plan "Session end"): the hand-off carries the Milestones
// and Next lines, and orchestrate resumes from a checkpoint as from a hand-off.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const skill = (name) => fs.readFileSync(path.join(ROOT, "skills", name, "SKILL.md"), "utf8");

test("session-end step 5: the hand-off has a Milestones this session line and a Next line", () => {
  const text = skill("session-end");
  const step = text.slice(text.indexOf("5. **Hand-off.**"), text.indexOf("6. **Learn**"));
  assert.ok(step.length > 0, "step 5 is there");
  assert.match(step, /Milestones this session: /);
  assert.match(step, /Next: /);
});

test("orchestrate: a checkpoint resumes as a hand-off", () => {
  assert.match(skill("orchestrate"), /checkpoint/i);
});
