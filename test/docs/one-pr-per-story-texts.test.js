// The texts of "one PR per story", in the lane that runs when a rule or skill changes: in the story lane they turned
// main red after a green pull request (26-12). Journeys: test/story/one-pr-per-story-after.test.js.
const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs"), path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");

test("one-pr-per-story: the texts name one PR for a story with parts and no removed split flag", { timeout: 300000 }, () => {
  const read = (...names) => fs.readFileSync(path.join(ROOT, ...names), "utf8").replace(/\r\n/g, "\n"); // line ends as LF: the same size on Windows
  assert.doesNotMatch(read("skills", "orchestrate", "plan.md"), /one branch and PR per part/);
  const [spec, skill] = [read("rules", "feature-spec.md"), read("skills", "feature-build", "SKILL.md")];
  for (const text of [spec, skill, read("skills", "orchestrate", "plan.md")]) assert.doesNotMatch(text, /--split/);
  assert.ok(Buffer.byteLength(spec) <= 15757 + 400 && Buffer.byteLength(skill) <= 7067 + 400, `net-zero size: at most 400 bytes more (doc-growth): spec ${Buffer.byteLength(spec)}, skill ${Buffer.byteLength(skill)}`);
  assert.ok(fs.existsSync(path.join(ROOT, "docs", "changes", "1164-one-pr-per-story.md")), "the changes note");
});
