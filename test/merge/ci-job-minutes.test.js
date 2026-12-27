// The CI job time limit is a setting (docs/specs/ci-job-minutes.md, #751), per system since #699
// (docs/specs/windows-run-result.md, values 1 to 3): config, the generated workflow and the merge gate.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { gitIn, PIN, templateSet } = require("../helpers/project");
const { put } = require("../helpers/ship");
const { NAMES } = require("../helpers/ci-clock");
const { FLOW, savedPin, setup, configured, flowText, withLine, withLimits } = require("../helpers/ci-flow");
const { context } = require("../../scripts/ship/context");
const { validateConfig, withDefaults } = require("../../scripts/lib/config");

const slow = { timeout: 240000 };
// the git fixture built once per file and copied per test (#711); a test that wrote into a template fails the file
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const errorsOf = (prGate) => validateConfig({ trickster: "1.0.0", prGate }).join("\n");
const minutes = (value, name = "standard") => ({ profiles: { [name]: { ci: { minutes: value } } } });

test("config: prGate.ciJobMinutes is an integer from 5 to 120 and has no built-in default", { timeout: 20000 }, () => {
  assert.equal(withDefaults({ trickster: "1.0.0" }).prGate.ciJobMinutes, undefined);
  for (const ciJobMinutes of [5, 120]) assert.equal(errorsOf({ ciJobMinutes }), "", String(ciJobMinutes));
  for (const ciJobMinutes of [4, 121, 1.5, "30"]) assert.match(errorsOf({ ciJobMinutes }), /prGate\.ciJobMinutes: must be an integer from 5 to 120/, String(ciJobMinutes));
});

test("config: every profile's ci.minutes takes linux and windows, one or both", { timeout: 20000 }, () => {
  for (const name of ["quick", "standard", "strict"]) {
    for (const value of [{ linux: 5, windows: 120 }, { windows: 90 }, { linux: 20 }]) assert.equal(errorsOf(minutes(value, name)), "", `${name} ${JSON.stringify(value)}`);
  }
});

test("config: ci.minutes refuses a bad number and an unknown system, naming the key", { timeout: 20000 }, () => {
  for (const system of ["linux", "windows"]) {
    for (const bad of [4, 121, 1.5, "30"]) assert.match(errorsOf(minutes({ [system]: bad })), new RegExp(`prGate\\.profiles\\.standard\\.ci\\.minutes\\.${system}`), `${system} ${bad}`);
  }
  assert.match(errorsOf(minutes({ macos: 30 })), /prGate\.profiles\.standard\.ci\.minutes\.macos/);
});

test("config: every profile's ci.partMinutes stands beside ci.minutes and takes whole minutes from 0", { timeout: 20000 }, () => {
  for (const name of ["quick", "standard", "strict"]) {
    for (const partMinutes of [0, 1, 3, 10]) assert.equal(errorsOf({ profiles: { [name]: { ci: { partMinutes, minutes: { linux: 30 } } } } }), "", `${name} ${partMinutes}`);
  }
  for (const partMinutes of [-1, 1.5, "3"]) assert.match(errorsOf({ profiles: { standard: { ci: { partMinutes } } } }), /prGate\.profiles\.standard\.ci\.partMinutes/, String(partMinutes));
});

/** setup on a github-route project holding `extra` in prGate (and `file` as its workflow before): the workflow after */
function written(t, extra = {}, file) {
  const p = configured(t, { ci: "github", requiredChecks: NAMES, ...extra }, { template: tpls });
  if (file) put(p.main, FLOW, file);
  const done = setup(p);
  assert.equal(done.status, 0, done.text);
  return fs.readFileSync(p.flow, "utf8").replace(/\r\n/g, "\n");
}
/** the whole file is the default one with only the limit line changed */
const limits = (text, linux, windows) => assert.equal(text, withLimits(flowText(), linux, windows));

test("setup writes linux 30 and windows 60 when the project sets nothing", slow, (t) => {
  const yml = written(t);
  assert.match(yml, /^  lanes-ubuntu:\n[\s\S]*?^    timeout-minutes: 30$/m);
  assert.match(yml, /^  lanes-windows:\n[\s\S]*?^    timeout-minutes: 60$/m);
});

test("setup writes a set prGate.ciJobMinutes for both systems", slow, (t) => {
  limits(written(t, { ciJobMinutes: 45 }), 45, 45);
});

test("setup takes the default profile's value per system, before ciJobMinutes and the built-in one", slow, (t) => {
  const profiles = { default: "strict", strict: { ci: { minutes: { windows: 90 } } }, standard: { ci: { minutes: { linux: 20, windows: 20 } } } };
  limits(written(t, { ciJobMinutes: 45, profiles }), 45, 90);
  limits(written(t, minutes({ linux: 20 })), 20, 60);
});

test("setup rewrites a one-number workflow with both numbers", slow, (t) => {
  limits(written(t, {}, withLine(flowText(), 30)), 30, 60);
});

// The merge gate: a base holding a generated workflow, a head that may change the config and the file.
function gate(t, { prGate: extra = {}, base, head, headGate }) {
  const prGate = { ci: "github", requiredChecks: NAMES, ...extra };
  const config = { version: 1, trickster: PIN, branches: { base: "main" }, prGate };
  const p = tpls.copy(t, { config: JSON.stringify(config) });
  savedPin(p.main);
  put(p.main, FLOW, base);
  p.git("add", "-A"); p.git("commit", "-qm", "base workflow");
  p.git("update-ref", "refs/remotes/origin/main", "main");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  if (head) put(p.wt, FLOW, head);
  if (headGate) put(p.wt, "trickster.config.json", JSON.stringify({ ...config, prGate: { ...prGate, ...headGate } }));
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "head", "--allow-empty");
  const pr = { baseRefName: "main", headRefOid: gitIn(p.wt, "rev-parse", "HEAD").trim() };
  return () => require("../../scripts/ship/ci-workflow").workflowCheck(context(p.wt), { config: withDefaults(config) }, pr, []);
}
const two = (linux, windows) => withLimits(flowText(), linux, windows);
const one = (value) => withLine(flowText(), value);
const DIFFERS = /differs from the generated one/;

test("merge gate: the base file matches both numbers of the base config; another number is refused", slow, (t) => {
  assert.doesNotThrow(gate(t, { base: two(30, 60) }));
  assert.doesNotThrow(gate(t, { prGate: { ciJobMinutes: 45, ...minutes({ windows: 90 }) }, base: two(45, 90) }));
  assert.throws(gate(t, { base: two(30, 45) }), DIFFERS);
  assert.throws(gate(t, { base: two(60, 30) }), DIFFERS);
  assert.throws(gate(t, { base: one(60) }), DIFFERS);
});

test("merge gate: a one-number base file with the base's own ciJobMinutes passes", slow, (t) => {
  assert.doesNotThrow(gate(t, { prGate: { ciJobMinutes: 45 }, base: one(45) }));
});

test("merge gate: the one-number base files of 30 and 15 pass, unchanged or rewritten with both numbers", slow, (t) => {
  for (const value of [30, 15]) {
    assert.doesNotThrow(gate(t, { base: one(value) }), `unchanged ${value}`);
    assert.doesNotThrow(gate(t, { base: one(value), head: two(30, 60) }), `rewritten ${value}`);
  }
  assert.throws(gate(t, { base: one(15), head: `${one(15)}# more\n` }), DIFFERS);
});

test("merge gate: a PR changing a profile's minutes and the file together passes; the file alone is refused", slow, (t) => {
  const change = { base: two(30, 60), head: two(30, 90) };
  assert.doesNotThrow(gate(t, { ...change, headGate: minutes({ windows: 90 }) }));
  assert.throws(gate(t, change), DIFFERS);
  assert.throws(gate(t, { ...change, headGate: minutes({ windows: 100 }) }), DIFFERS);
  assert.throws(gate(t, { base: two(30, 60), head: one(30) }), DIFFERS, "a PR never goes back to one number");
});
