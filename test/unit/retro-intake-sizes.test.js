// Retro intake (#395, docs/features/how-trickster-learns.md test 21): the files the feature touches stay within 260 lines
// (CLAUDE.md "Code rules"; the limit is lintFile in scripts/checks/cheap-gates.js, #438 Fix 5), and the new writer exists.
// Pure file reading, no process.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const TOUCHED = ["scripts/story/retro-log.js", "scripts/story/log-types.js", "scripts/story/retro.js", "scripts/story/store.js", "scripts/story/cli.js",
  "scripts/story/cli-more.js", "scripts/story/handoffs.js", "scripts/lib/runs.js", "scripts/lanes/check.js", "scripts/ship/train.js",
  "scripts/ship/merge-gate.js", "scripts/ship/ship.js", "scripts/hooks/agents-status.js", "scripts/hooks/guided-collab.js", "scripts/hooks/known-errors.js",
  "bin/trickster.js", "test/helpers/retro-intake.js",
  ...[["story", "writer"], ["story", "close"], ["ship", "signals"], ["unit", "hooks"], ["unit", "run"], ["unit", "threats"]].map(([lane, area]) => `test/${lane}/retro-intake-${area}.test.js`),
  "test/docs/retro-intake-parity.test.js", "test/unit/retro-intake-sizes.test.js"];
const { lintFile } = require("../../scripts/checks/cheap-gates");
const problemsOf = (file) => [].concat(lintFile(file, fs.readFileSync(path.join(ROOT, file), "utf8"), { maxLines: 260 }) || []);

test("the writer scripts/story/retro-log.js exists", () => {
  assert.ok(fs.existsSync(path.join(ROOT, "scripts", "story", "retro-log.js")));
});

test("every file the feature touches is at most 260 lines", () => {
  assert.deepEqual(TOUCHED.filter((file) => !fs.existsSync(path.join(ROOT, file))), [], "every listed file exists");
  const long = TOUCHED.flatMap(problemsOf);
  assert.deepEqual(long, []);
});
