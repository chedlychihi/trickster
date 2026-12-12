// #870 (docs/specs/profile-proof.md, Test plan 1, 2, 3, 3b and values 1, 3, 7, 8): the two new profile keys `proof` and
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
const ALL = (proof) => ({ quick: { proof }, standard: { proof }, strict: { proof } });
const shape = ({ proof, local, ci }) => ({ proof, local, parallel: ci.parallel, runs: ci.runs, required: ci.required });

test("defaults: every profile proves by ci; parallel is off for quick, on for standard and strict; the other keys keep their values", { timeout: 30000 }, () => {
  const table = withDefaults({ trickster: "1.0.0" }).prGate.profiles;
  assert.deepEqual(shape(table.quick), { proof: "ci", local: "none", parallel: false, runs: ["linux"], required: ["linux"] });
  assert.deepEqual(shape(table.standard), { proof: "ci", local: "affected", parallel: true, runs: ["linux", "windows"], required: ["linux"] });
  assert.deepEqual(shape(table.strict), { proof: "ci", local: "full", parallel: true, runs: ["linux", "windows"], required: ["linux", "windows"] });
});

test("defaults: a stored parallel or proof keeps the other keys of that profile", { timeout: 30000 }, () => {
  const { quick, standard } = withDefaults(config({ quick: { proof: "local", ci: { parallel: true } } })).prGate.profiles;
  assert.deepEqual(shape(quick), { proof: "local", local: "none", parallel: true, runs: ["linux"], required: ["linux"] });
  assert.deepEqual(shape(standard), { proof: "ci", local: "affected", parallel: true, runs: ["linux", "windows"], required: ["linux"] }, "another profile keeps the defaults");
});

test("check: proof ci, local and train and a boolean parallel are accepted; an unknown proof or a non-boolean parallel is refused naming the key", { timeout: 30000 }, () => {
  for (const proof of ["ci", "local", "train"]) assert.equal(errorsOf({ quick: { proof } }), "", proof);
  assert.equal(errorsOf({ standard: { ci: { parallel: false } } }), "");
  assert.match(errorsOf({ quick: { proof: "sometimes" } }), /prGate\.profiles\.quick\.proof/);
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

test("check: with proof local or train a profile may run no CI and no local lane (the proof is a full run); with proof ci it may not", { timeout: 30000 }, () => {
  const none = (proof) => ({ quick: { proof, local: "none", ci: { runs: [], required: [] } } });
  for (const proof of ["local", "train"]) assert.equal(errorsOf(none(proof)), "", proof);
  assert.match(errorsOf(none("ci")), /no real test run/);
});

test("check: prGate.ciParallel is gone from the defaults and a stored one is refused, naming the profile key", { timeout: 30000 }, () => {
  assert.equal(Object.hasOwn(withDefaults({ trickster: "1.0.0" }).prGate, "ciParallel"), false);
  const refused = validateConfig({ version: FORMAT, trickster: "1.0.0", prGate: { ciParallel: true } }).join("\n");
  assert.match(refused, /prGate\.profiles\.(<name>|\w+)\.ci\.parallel/);
});

test("check: github with no generated name in requiredChecks is refused while any profile proves by ci, and accepted when every profile is local or train", { timeout: 30000 }, () => {
  const gate = { ci: "github", requiredChecks: ["lint"] };
  assert.equal(errorsOf(ALL("local"), gate), "");
  assert.equal(errorsOf(ALL("train"), gate), "");
  assert.match(errorsOf({ ...ALL("local"), quick: { proof: "ci" } }, gate), /requiredChecks/);
  assert.match(errorsOf({}, gate), /requiredChecks/);
});

const github = (requiredChecks, profiles) => ({ prGate: { ci: "github", requiredChecks, profiles } });

test("route: with prGate.ci local the effective proof is local whatever the profile says, and it prints why", { timeout: 180000 }, (t) => {
  const p = profileProject(t, { prGate: { profiles: { standard: { proof: "train" } } } });
  assert.match(p.run([]).stdout, /^proof: local \(route local\)$/m);
});

test("route: on the GitHub route with no requiredChecks the profile's own proof applies and is printed with its source", { timeout: 180000 }, (t) => {
  const p = profileProject(t, github([], ALL("train")));
  assert.match(p.run([]).stdout, /^proof: train \(profile\)$/m);
});

test("requiredChecks naming the generated check keeps a local or train profile on ci and prints the mismatch, for the profile and for --proof", { timeout: 180000 }, (t) => {
  const mismatch = /^proof: ci \(requiredChecks names check \(ubuntu-latest\)\)$/m;
  const p = profileProject(t, github([UBUNTU], { standard: { proof: "local" } }));
  assert.match(p.run([]).stdout, mismatch);
  const set = p.run(["--proof", "train"]);
  assert.equal(set.status, 0, set.stderr);
  assert.match(set.stdout, mismatch);
});

test("any named requiredChecks entry (Windows, a custom name) keeps a local profile on ci", { timeout: 180000 }, (t) => {
  for (const name of [WINDOWS, "codeql"]) {
    const p = profileProject(t, github([name], { standard: { proof: "local" } }));
    assert.ok(p.run([]).stdout.includes(`proof: ci (requiredChecks names ${name})`), name);
  }
});
