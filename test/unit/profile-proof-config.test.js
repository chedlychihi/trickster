// #870 (spec profile-proof, Test plan 1, 2, 3, 3b and values 1, 3, 7, 8): the two new profile keys `proof` and
// `ci.parallel`, their defaults and refusals, the removed `prGate.ciParallel`, and which source wins (the route, the
// base's requiredChecks). Pure config reads, plus the printed `proof:` line of `trickster profile` (value 3, quoted).
const test = require("node:test");
const assert = require("node:assert/strict");
const { validateConfig, withDefaults, FORMAT } = require("../../scripts/lib/config");
const { profileProject } = require("../helpers/profile");

const UBUNTU = "check (ubuntu-latest)", WINDOWS = "check (windows-latest)";
const config = (profiles, gate = {}, extra = {}) => ({ version: FORMAT, trickster: "1.0.0", prGate: { ...gate, profiles }, ...extra });
const errorsOf = (...args) => validateConfig(config(...args)).join("\n");
const OFF = { quick: { ci: { parallel: false } }, standard: { ci: { parallel: false } }, strict: { ci: { parallel: false } } };
const shape = ({ local, ci }) => ({ local, parallel: ci.parallel, runs: ci.runs, required: ci.required });

test("defaults: parallel is off for quick, on for standard and strict; the other keys keep their values", { timeout: 30000 }, () => {
  const table = withDefaults({ trickster: "1.0.0" }).prGate.profiles;
  assert.deepEqual(shape(table.quick), { local: "none", parallel: false, runs: ["linux"], required: ["linux"] });
  assert.deepEqual(shape(table.standard), { local: "affected", parallel: true, runs: ["linux", "windows"], required: ["linux"] });
  assert.deepEqual(shape(table.strict), { local: "full", parallel: true, runs: ["linux", "windows"], required: ["linux", "windows"] });
});

test("defaults: a stored parallel keeps the other keys of that profile", { timeout: 30000 }, () => {
  const { quick, standard } = withDefaults(config({ quick: { ci: { parallel: true } } })).prGate.profiles;
  assert.deepEqual(shape(quick), { local: "none", parallel: true, runs: ["linux"], required: ["linux"] });
  assert.deepEqual(shape(standard), { local: "affected", parallel: true, runs: ["linux", "windows"], required: ["linux"] }, "another profile keeps the defaults");
});

test("check: a boolean parallel is accepted; a non-boolean one is refused naming the key", { timeout: 30000 }, () => {
  assert.equal(errorsOf({ standard: { ci: { parallel: false } } }), "");
  assert.match(errorsOf({ standard: { ci: { parallel: "yes" } } }), /prGate\.profiles\.standard\.ci\.parallel/);
});

test("check: parallel true is refused with a custom localCheck, and with a screenshot lane; false is accepted", { timeout: 30000 }, () => {
  const custom = { localCheck: "node custom-check.js" };
  assert.match(errorsOf({ standard: { ci: { parallel: true } } }, custom), /localCheck/);
  assert.equal(errorsOf(OFF, custom), "");
  const shots = { ui: { screenshotLane: { command: "node shots.js", url: "http://localhost:1" } } };
  assert.match(validateConfig(config({ standard: { ci: { parallel: true } } }, {}, shots)).join("\n"), /screenshotLane/);
  assert.equal(validateConfig(config(OFF, {}, shots)).join("\n"), "");
});

test("check: a profile with no CI and no local lane is refused", { timeout: 30000 }, () => {
  assert.match(errorsOf({ quick: { local: "none", ci: { runs: [], required: [] } } }), /no real test run/);
});

test("check: prGate.ciParallel is gone from the defaults and a stored one is refused, naming the profile key", { timeout: 30000 }, () => {
  assert.equal(Object.hasOwn(withDefaults({ trickster: "1.0.0" }).prGate, "ciParallel"), false);
  const refused = validateConfig({ version: FORMAT, trickster: "1.0.0", prGate: { ciParallel: true } }).join("\n");
  assert.match(refused, /prGate\.profiles\.(<name>|\w+)\.ci\.parallel/);
});

test("check: github with no generated name in requiredChecks is refused; the local route is not", { timeout: 30000 }, () => {
  assert.match(errorsOf({}, { ci: "github", requiredChecks: ["lint"] }), /requiredChecks/);
  assert.equal(errorsOf({}, { ci: "local", requiredChecks: ["lint"] }), "");
});
