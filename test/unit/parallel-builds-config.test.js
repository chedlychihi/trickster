// Story #742 (docs/specs/parallel-builds.md, "Spec values", Test plan rows 2 (schema), 17 (docs) and 18 (config)): every new
// key has a default and a schema entry; scripts/lib/config-merge.js keeps trainMax and trainWaitMinutes; the orchestrate
// skill and the team playbook carry the catch-up step, the delta brief, the group rule and the gate-load rule.
// Fails today: the keys and config-merge.js do not exist, the docs do not name the step.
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

test("row 18: merge.* defaults: syncMax 6, syncScope touching, syncTimeoutSeconds 60, trainMax and trainWaitMinutes unchanged", () => {
  assert.deepEqual({ ...config().withDefaults(base).merge }, { trainMax: 6, trainWaitMinutes: 15, trainRebuilds: 2, syncMax: 6, syncScope: "touching", syncTimeoutSeconds: 60, behindOk: "off" });
});

test("row 18: config-merge.js owns the merge schema and defaults, trainMax and trainWaitMinutes included", () => {
  const merge = require(path.join(ROOT, "scripts", "lib", "config-merge.js"));
  assert.ok(merge.SCHEMA && merge.DEFAULTS, "exports SCHEMA and DEFAULTS like config-planner.js");
  assert.equal(merge.DEFAULTS.merge.trainMax, 6);
  assert.equal(merge.DEFAULTS.merge.trainWaitMinutes, 15);
  assert.ok(text("scripts", "lib", "config.js").includes("config-merge"), "config.js requires it");
  assert.ok(text("scripts", "lib", "config.js").split("\n").length <= 260, "config.js stays under 260 lines");
});

test("row 2 and 18: the new values are accepted, an unknown or mistyped value is refused by the schema", () => {
  assert.deepEqual(problems({ planner: { overlap: "warn", overlapGranularity: "folder", requireTouches: false, groupSmall: false } }), []);
  assert.deepEqual(problems({ merge: { syncMax: 3, syncScope: "all", syncTimeoutSeconds: 10, trainMax: 2 } }), []);
  assert.deepEqual(problems({ merge: { syncScope: "none", behindOk: "clean" } }), []); // #866
  for (const bad of [{ planner: { overlap: "maybe" } }, { planner: { overlapGranularity: "dir" } }, { planner: { requireTouches: "yes" } },
    { planner: { groupSmall: 1 } }, { merge: { syncScope: "some" } }, { merge: { behindOk: "always" } }, { merge: { syncMax: "6" } }, { merge: { syncTimeoutSeconds: "60" } }]) {
    assert.ok(problems(bad).length > 0, `refused: ${JSON.stringify(bad)}`);
  }
});

test("row 17: the orchestrate skill carries the catch-up step and the delta brief with the risky route's two verdicts", () => {
  const skill = ["SKILL.md", "notice.md"].map((name) => text("skills", "orchestrate", name)).join("\n");
  assert.match(skill, /story catch-up/);
  assert.ok(skill.includes("git diff <new>^1 <new>"), "the delta brief's diff");
  assert.match(skill, /security-reviewer[^\n]*(both|two)|(both|two)[^\n]*security-reviewer/i);});

test("row 17: the team playbook carries the catch-up step, the group rule, the gate-load rule and the merge order line", () => {
  const playbook = text("docs", "rules", "team-playbook.md");
  assert.match(playbook, /story catch-up/);
  assert.match(playbook, /ordered parts|one PR/i, "related small stories on one PR in ordered parts");
  assert.match(playbook, /[^\n]*gate[^\n]*(builder|test-writer)[^\n]*|[^\n]*(builder|test-writer)[^\n]*gate[^\n]*/i, "no builder or test-writer runs tests while a gate runs");
  assert.match(playbook, /most[- ]clashing/i);
});
