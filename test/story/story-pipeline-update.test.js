// docs/specs/story-pipeline.md part A (#1116), the update: it drops stories.caps.mains. What it did with main stories is
// converted by step 23 (#1192, test/install/three-things-update.test.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { MIGRATIONS } = require("../../scripts/lib/migrations");
const { FORMAT } = require("../../scripts/lib/config");

const steps = () => MIGRATIONS.filter((one) => one.to > 19 && one.to <= 22);

test("the update drops stories.caps.mains from the config, once, and keeps the other caps", { timeout: 180000 }, () => {
  assert.ok(FORMAT >= 20, "a new config format");
  const run = (raw) => steps().filter((one) => one.config).reduce((next, step) => step.config(next), structuredClone(raw));
  const once = run({ version: 19, trickster: "0.1.4", stories: { staleDays: 9, caps: { mains: 3, inFlightPerMain: 1 } } });
  assert.deepEqual(once.stories, { staleDays: 9, caps: { inFlightPerMain: 1 } });
  assert.deepEqual(run(once), once);
});

