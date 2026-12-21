// #870 (docs/specs/profile-proof.md, Test plan 16 and 17, value 10): TRANSITIONAL. Format step 16 moves the repo-wide
// `prGate.ciParallel` into each profile's `ci.parallel` (with `proof: ci`), and a REPAIRS step fills the empty CI keys of a
// `proof: ci` profile. These prove the migration only; delete this file after the pin chore (the format is then history).
// Pure functions through MIGRATIONS and REPAIRS (the interface of test/unit/check-profiles-migration.test.js); no process.
const test = require("node:test");
const assert = require("node:assert/strict");
const { MIGRATIONS, REPAIRS } = require("../../scripts/lib/migrations");
const { FORMAT, validateConfig } = require("../../scripts/lib/config");

const NAMES = ["quick", "standard", "strict"];
const step16 = () => { const step = MIGRATIONS.find((one) => one.to === 16); assert.ok(step, "MIGRATIONS has no step `to: 16`"); return step; };
const OLD = (gate = {}, extra = {}) => ({ version: 15, trickster: "1.0.0", prGate: gate, ...extra });
const parallelOf = (raw) => NAMES.map((name) => raw.prGate.profiles[name].ci.parallel);
const proofOf = (raw) => NAMES.map((name) => raw.prGate.profiles[name].proof);

test("format: the config format is 16 or newer and MIGRATIONS has one `to: 16` step with config and a notice", { timeout: 30000 }, () => {
  assert.ok(FORMAT >= 16);
  assert.equal(MIGRATIONS.filter((one) => one.to === 16).length, 1);
  assert.equal(typeof step16().config, "function");
  assert.ok(step16().notice);
});

test("step 16: a stored ciParallel true or false lands in all three profiles with proof ci, and the key is gone", { timeout: 30000 }, () => {
  for (const value of [true, false]) {
    const next = step16().config(OLD({ ciParallel: value, requiredChecks: ["x"] }));
    assert.deepEqual(parallelOf(next), [value, value, value], String(value));
    assert.deepEqual(proofOf(next), ["ci", "ci", "ci"]);
    assert.equal(Object.hasOwn(next.prGate, "ciParallel"), false);
    assert.deepEqual(next.prGate.requiredChecks, ["x"], "other keys stay");
  }
});

test("step 16: a stored ciParallel with a partial profiles block fills the other profiles and keeps what the block says", { timeout: 30000 }, () => {
  const raw = OLD({ ciParallel: true, profiles: { default: "strict", quick: { review: "one", ci: { parallel: false } } } });
  const next = step16().config(raw);
  assert.deepEqual(parallelOf(next), [false, true, true], "a stored parallel is kept, the others take ciParallel");
  assert.equal(next.prGate.profiles.quick.review, "one");
  assert.equal(next.prGate.profiles.default, "strict");
});

test("step 16: with no ciParallel a profiles block gets the defaults; with neither, no block is written", { timeout: 30000 }, () => {
  const next = step16().config(OLD({ profiles: { default: "strict" } }));
  assert.deepEqual(proofOf(next), ["ci", "ci", "ci"]);
  assert.deepEqual(parallelOf(next), [false, true, true]);
  assert.equal(Object.hasOwn(step16().config(OLD({ requiredChecks: ["x"] })).prGate, "profiles"), false);
  assert.equal(Object.hasOwn(step16().config({ version: 15, trickster: "1.0.0" }), "prGate"), false);
});

test("step 16: a config with a custom localCheck or a screenshot lane gets parallel false, stored ciParallel or not", { timeout: 30000 }, () => {
  const custom = step16().config(OLD({ ciParallel: true, localCheck: "node custom-check.js" }));
  assert.deepEqual(parallelOf(custom), [false, false, false]);
  const shots = { ui: { screenshotLane: { command: "node shots.js", url: "http://localhost:1" } } };
  assert.deepEqual(parallelOf(step16().config(OLD({ profiles: { default: "strict" } }, shots))), [false, false, false]);
});

test("step 16: the migrated config passes the config check, and a second run changes nothing", { timeout: 30000 }, () => {
  const once = step16().config(OLD({ ciParallel: true, requiredChecks: ["x"] }));
  assert.deepEqual(validateConfig({ ...once, version: FORMAT }), []);
  assert.deepEqual(step16().config(structuredClone(once)), once);
});

test("step 16 notice: names the proof, the parallel change, both ways back, and that prGate.ciParallel is gone", { timeout: 30000 }, () => {
  const step = step16();
  const says = typeof step.notice === "function" ? step.notice(OLD({ ciParallel: true })) : step.notice;
  assert.match(says, /proof/);
  assert.match(says, /parallel/);
  assert.match(says, /prGate\.profiles\.<name>\.ci\.parallel false/);
  assert.match(says, /trickster profile --ci-parallel off/);
  assert.match(says, /prGate\.ciParallel is gone/);
});

// --- 17: the REPAIRS step ----------------------------------------------------------------------------------------------
const repaired = (raw) => REPAIRS.reduce((next, step) => (typeof step.config === "function" ? step.config(next) : next), structuredClone(raw));
const EMPTY = { version: 16, trickster: "1.0.0", prGate: { profiles: {
  standard: { proof: "ci", ci: { runs: [], required: [] } },
  strict: { proof: "ci", ci: { runs: [], required: [] } },
  quick: { proof: "local", local: "none", ci: { runs: [], required: [] } },
} } };

test("repair: empty ci.runs and ci.required of a proof ci profile are filled from its defaults; a local profile's stay empty", { timeout: 30000 }, () => {
  const { profiles } = repaired(EMPTY).prGate;
  assert.deepEqual(profiles.standard.ci, { runs: ["linux", "windows"], required: ["linux"] });
  assert.deepEqual(profiles.strict.ci, { runs: ["linux", "windows"], required: ["linux", "windows"] });
  assert.deepEqual(profiles.quick.ci, { runs: [], required: [] });
});

test("repair: a second run changes nothing, and a profile that names its CI runs is left alone", { timeout: 30000 }, () => {
  const once = repaired(EMPTY);
  assert.deepEqual(once.prGate.profiles.standard.ci.runs, ["linux", "windows"], "the first run filled it");
  assert.deepEqual(repaired(once), once);
  const own = { version: 16, trickster: "1.0.0", prGate: { profiles: { standard: { proof: "ci", ci: { runs: ["linux"], required: ["linux"] } } } } };
  assert.deepEqual(repaired(own).prGate.profiles.standard.ci, { runs: ["linux"], required: ["linux"] });
});
