// prGate.ciJobMinutes (docs/specs/ci-job-minutes.md, #751): the generated workflow's timeout-minutes is a setting.
const test = require("node:test");
const assert = require("node:assert/strict");
const { project, gitIn, PIN } = require("./helpers/project");
const { put } = require("./helpers/ship");
const { NAMES } = require("./helpers/ci-clock");
const { FLOW, savedPin, flowText } = require("./helpers/ci-flow");
const { context } = require("../scripts/ship/context");
const { validateConfig, withDefaults } = require("../scripts/lib/config");
const { generate } = require("../scripts/install/ci-workflow");

const COMMIT = "a".repeat(40);
const errorsOf = (prGate) => validateConfig({ trickster: "1.0.0", prGate }).join("\n");

test("the generated workflow carries timeout-minutes 30 by default and the configured value otherwise", { timeout: 20000 }, () => {
  assert.match(generate(COMMIT), /^    timeout-minutes: 30$/m);
  for (const minutes of [5, 45, 120]) assert.match(generate(COMMIT, minutes), new RegExp(`^    timeout-minutes: ${minutes}$`, "m"));
  assert.equal(generate(COMMIT, 45).replace("timeout-minutes: 45", "timeout-minutes: 30"), generate(COMMIT), "only that line differs");
});

test("the generator refuses a value outside 5 to 120", { timeout: 20000 }, () => {
  for (const minutes of [4, 121, 1.5, "30"]) assert.throws(() => generate(COMMIT, minutes), /ciJobMinutes/, String(minutes));
});

test("config: prGate.ciJobMinutes reads as 30 and is an integer from 5 to 120", { timeout: 20000 }, () => {
  assert.equal(withDefaults({ trickster: "1.0.0" }).prGate.ciJobMinutes, 30);
  for (const ciJobMinutes of [5, 120]) assert.equal(errorsOf({ ciJobMinutes }), "", String(ciJobMinutes));
  for (const ciJobMinutes of [4, 121, 1.5, "30"]) assert.match(errorsOf({ ciJobMinutes }), /prGate\.ciJobMinutes: must be an integer from 5 to 120/, String(ciJobMinutes));
});

// The merge gate: a base holding a real generated workflow, a head that may change the config key and the file.
function gate(t, { base, baseFile = base ?? 30, head = {}, headMinutes }) {
  const prGate = { ci: "github", requiredChecks: NAMES, ...(base && { ciJobMinutes: base }) };
  const config = { version: 1, trickster: PIN, branches: { base: "main" }, prGate };
  const p = project(t, { config: JSON.stringify(config) });
  savedPin(p.main);
  const at = (minutes) => flowText().replace("timeout-minutes: 30", `timeout-minutes: ${minutes}`);
  put(p.main, FLOW, at(baseFile));
  p.git("add", "-A"); p.git("commit", "-qm", "base workflow");
  p.git("update-ref", "refs/remotes/origin/main", "main");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  if (head.file) put(p.wt, FLOW, at(head.file));
  if (head.raw) put(p.wt, FLOW, head.raw);
  if (headMinutes) put(p.wt, "trickster.config.json", JSON.stringify({ ...config, prGate: { ...prGate, ciJobMinutes: headMinutes } }));
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "head", "--allow-empty");
  const pr = { baseRefName: "main", headRefOid: gitIn(p.wt, "rev-parse", "HEAD").trim() };
  return () => require("../scripts/ship/ci-workflow").workflowCheck(context(p.wt), { config: withDefaults(config) }, pr, []);
}

test("merge gate: the base file matches the base config's value, default or set", { timeout: 240000 }, (t) => {
  assert.doesNotThrow(gate(t, {}));
  assert.doesNotThrow(gate(t, { base: 45 }));
});

test("merge gate: a base file with another value than its config is refused", { timeout: 240000 }, (t) => {
  assert.throws(gate(t, { base: 45, baseFile: 60 }), /differs from the generated one/);
  assert.throws(gate(t, { baseFile: 45 }), /differs from the generated one/);
});

test("merge gate: a PR changing the key and the file together passes; the file alone is refused", { timeout: 240000 }, (t) => {
  assert.doesNotThrow(gate(t, { head: { file: 45 }, headMinutes: 45 }));
  assert.throws(gate(t, { head: { file: 45 } }), /differs from the generated one/);
  assert.throws(gate(t, { head: { file: 45 }, headMinutes: 60 }), /differs from the generated one/);
});

test("merge gate: the legacy 15-minute base file passes without a key; its head must be exact", { timeout: 240000 }, (t) => {
  assert.doesNotThrow(gate(t, { baseFile: 15 }), "an existing project's merged workflow");
  assert.doesNotThrow(gate(t, { baseFile: 15, head: { file: 30 } }), "the update that writes the default");
  const legacy = flowText().replace("timeout-minutes: 30", "timeout-minutes: 15");
  assert.throws(gate(t, { baseFile: 15, head: { raw: `${legacy}# more\n` } }), /differs from the generated one/);
});
