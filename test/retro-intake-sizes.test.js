// Retro intake (#395, docs/specs/retro-intake-tests.md test 21): the files the feature touches stay within 260 lines
// (CLAUDE.md "Code rules"; no audit script counts lines, so this is the size assertion), and the new writer exists.
// Pure file reading, no process.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const TOUCHED = ["scripts/story/retro-log.js", "scripts/story/log-types.js", "scripts/story/retro.js", "scripts/story/store.js", "scripts/story/cli.js",
  "scripts/story/cli-more.js", "scripts/story/handoffs.js", "scripts/lib/runs.js", "scripts/lanes/check.js", "scripts/ship/train.js",
  "scripts/ship/merge-gate.js", "scripts/ship/ship.js", "scripts/hooks/agents-status.js", "scripts/hooks/guided-collab.js", "scripts/hooks/known-errors.js",
  "bin/trickster.js", "test/helpers/retro-intake.js",
  ...["writer", "close", "signals", "hooks", "run", "threats"].map((area) => `test/journeys/retro-intake-${area}.test.js`),
  "test/retro-intake-parity.test.js", "test/retro-intake-sizes.test.js"];
const linesOf = (file) => { const text = fs.readFileSync(path.join(ROOT, file), "utf8"); return text.split("\n").length - (text.endsWith("\n") ? 1 : 0); };

test("the writer scripts/story/retro-log.js exists", () => {
  assert.ok(fs.existsSync(path.join(ROOT, "scripts", "story", "retro-log.js")));
});

test("every file the feature touches is at most 260 lines", () => {
  const long = TOUCHED.filter((file) => fs.existsSync(path.join(ROOT, file)) && linesOf(file) > 260).map((file) => `${file}: ${linesOf(file)}`);
  assert.deepEqual(long, []);
});
