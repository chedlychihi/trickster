// #904 (docs/specs/builder-end-check.md, Test plan 7, values 7 and 8): one report order in the agent files and the rules (the summary,
// the `probe:` line, `Processes left: none`, then the `fact:` line last), and the `lib` lane selects on a workflow change.
// Choice of these tests: the rule agent-reports names the order on one line holding probe:, Processes left and fact: in that order.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const T = { timeout: 60000 };
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n?/g, "\n");
const WORKFLOW = ".github/workflows/trickster-ci.yml";

test("no agent file or rule says the probe line ends the report", T, () => {
  const files = [...fs.readdirSync(path.join(ROOT, "agents")).map((name) => ["agents", name]), ...fs.readdirSync(path.join(ROOT, "rules")).map((name) => ["rules", name])]
    .filter(([, name]) => name.endsWith(".md"));
  const ends = files.flatMap((file) => read(...file).split("\n").filter((line) => /end with the probe line|probe line[^.\n]{0,30}\b(?:last|ends? the report)\b/i.test(line)).map((line) => `${file.join("/")}: ${line.trim().slice(0, 80)}`));
  assert.deepEqual(ends, []);
});

test("the rule agent-reports gives the one order: summary, probe: line, Processes left: none, fact: line last", T, () => {
  assert.ok(read("rules", "agent-reports.md").split("\n").some((line) => /probe:[\s\S]*Processes left[\s\S]*fact:/.test(line)));
});

test("hooks.json has a PreToolUse matcher for SubagentHandback that runs agents-status", T, () => {
  const entries = JSON.parse(read("hooks", "hooks.json")).hooks.PreToolUse;
  const found = entries.find((entry) => String(entry.matcher || "").split("|").includes("SubagentHandback"));
  assert.ok(found, "a matcher naming SubagentHandback");
  assert.ok(found.hooks.some((one) => /agents-status/.test(one.command)));
});

test("the builder's agent file names --story <id> for the all form too", T, () => {
  const text = read("agents", "builder.md");
  assert.ok(/--all --no-post/.test(text));
  assert.doesNotMatch(text, /--all --no-post(?! --story)/);
});

test("a change to the CI workflow selects the lib lane (its test reads that file)", T, () => {
  const config = JSON.parse(read("trickster.config.json"));
  const lib = config.lanes.find((lane) => lane.name === "lib");
  assert.ok(lib.files.includes(WORKFLOW), `lane lib files: ${WORKFLOW}`);
  const plan = require(path.join(ROOT, "scripts", "lanes", "plan")).makePlan(config, [WORKFLOW], {});
  assert.ok(plan.lanes.some((lane) => lane.name === "lib"), plan.lanes.map((lane) => lane.name).join(","));
});
