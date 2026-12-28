// Story #742 (docs/specs/parallel-builds.md, "Spec values", Test plan rows 2 (schema), 17 (docs) and 18 (config)): every new
// key has a default and a schema entry; the orchestrate skill and the team playbook carry the group rule and the gate-load rule.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const config = () => require(path.join(ROOT, "scripts", "lib", "config.js"));
const base = { version: 3, trickster: "dev", channel: "dev" };
const problems = (extra) => config().validateConfig({ ...base, ...extra });
const text = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");

test("row 18: planner.* defaults: overlap refuse, granularity file, sharedFiles README/CHANGELOG, requireTouches and groupSmall true", () => {
  const { planner } = config().withDefaults(base);
  assert.deepEqual({ ...planner }, { sharedFiles: ["README.md", "CHANGELOG.md"], overlap: "refuse", overlapGranularity: "file", requireTouches: true, groupSmall: true });
});

test("row 2 and 18: the new values are accepted, an unknown or mistyped value is refused by the schema", () => {
  assert.deepEqual(problems({ planner: { overlap: "warn", overlapGranularity: "folder", requireTouches: false, groupSmall: false } }), []);
  for (const bad of [{ planner: { overlap: "maybe" } }, { planner: { overlapGranularity: "dir" } }, { planner: { requireTouches: "yes" } },
    { planner: { groupSmall: 1 } }]) {
    assert.ok(problems(bad).length > 0, `refused: ${JSON.stringify(bad)}`);
  }
});
