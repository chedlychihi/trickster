// One branch and one PR per main story (docs/features/planning.md, story #1164, R10): what the texts say and how long they
// are. Here in test/docs/ so a change of a rule text runs it (docs/features/reviews-and-building.md, #1358).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

test("one-pr-per-story: the texts name one PR for a story with parts and no removed split flag", { timeout: 300000 }, () => {
  const read = (...names) => fs.readFileSync(path.join(ROOT, ...names), "utf8").replace(/\r\n/g, "\n"); // line ends as LF: the same size on Windows
  assert.doesNotMatch(read("skills", "orchestrate", "plan.md"), /one branch and PR per part/);
  const [spec, skill] = [read("rules", "feature-spec.md"), read("skills", "feature-build", "SKILL.md")];
  for (const text of [spec, skill, read("skills", "orchestrate", "plan.md")]) assert.doesNotMatch(text, /--split/);
  assert.ok(Buffer.byteLength(spec) <= 15757 + 1800 && // #1492: the deep rounds are the rule's own text
     Buffer.byteLength(skill) <= 7067 + 400, `doc size: spec at most 1800, skill 400 bytes more (doc-growth): spec ${Buffer.byteLength(spec)}, skill ${Buffer.byteLength(skill)}`);
  assert.ok(fs.existsSync(path.join(ROOT, "docs", "changes", "1164-one-pr-per-story.md")), "the changes note");
});
