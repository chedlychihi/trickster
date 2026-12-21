// #641 part b1 (docs/specs/check-profiles.md, value 4 and "Schema"): prGate.profiles = { default, quick|standard|strict:
// { local, ci: { runs, required }, review } }, every key optional, defaults from the value 4 table, refusals of the config
// check, read through the base-config loader (parseConfig). Choices of these tests (the spec leaves them): ci runs and
// required name systems "linux" and "windows"; off is runs []; the refusals name `prGate.profiles`.
const test = require("node:test");
const assert = require("node:assert/strict");
const { validateConfig, withDefaults, parseConfig } = require("../../scripts/lib/config");

const TABLE = {
  default: "standard",
  quick: { proof: "ci", local: "none", ci: { runs: ["linux"], required: ["linux"], parallel: false }, review: "none" },
  standard: { proof: "ci", local: "affected", ci: { runs: ["linux", "windows"], required: ["linux"], parallel: true }, review: "one" },
  strict: { proof: "ci", local: "full", ci: { runs: ["linux", "windows"], required: ["linux", "windows"], parallel: true }, review: "risky" }, // #677 C2: both systems
};
const config = (profiles) => ({ version: 9, trickster: "1.0.0", prGate: { profiles } });
const errorsOf = (profiles) => validateConfig(config(profiles)).join("\n");

test("defaults: a config with no profile keys reads as the value 4 table with standard the default", () => {
  assert.deepEqual(withDefaults({ trickster: "1.0.0" }).prGate.profiles, TABLE);
  assert.deepEqual(withDefaults({ trickster: "1.0.0", prGate: { status: "x" } }).prGate.profiles, TABLE);
});

test("defaults: a key written for one profile keeps the table's other keys of that profile", () => {
  const { profiles } = withDefaults(config({ quick: { review: "one" }, strict: { ci: { required: ["linux"] } } })).prGate;
  assert.deepEqual(profiles.quick, { ...TABLE.quick, review: "one" });
  assert.deepEqual(profiles.strict, { ...TABLE.strict, ci: { runs: ["linux", "windows"], required: ["linux"], parallel: true } });
  assert.deepEqual(profiles.standard, TABLE.standard);
});

test("strict: a stored ci.required of both systems stays valid and an update leaves it (#673 A9, guard)", () => {
  const both = { strict: { ci: { required: ["linux", "windows"] } } };
  assert.equal(errorsOf(both), "");
  assert.deepEqual(withDefaults(config(both)).prGate.profiles.strict.ci.required, ["linux", "windows"]);
  const { MIGRATIONS, REPAIRS } = require("../../scripts/lib/migrations");
  const raw = { version: 9, trickster: "1.0.0", prGate: { profiles: both } };
  const after = [...MIGRATIONS, ...REPAIRS].reduce((next, step) => (typeof step.config === "function" ? step.config(next) : next), structuredClone(raw));
  assert.deepEqual(after.prGate.profiles, {
    quick: { proof: "ci", ci: { parallel: false } }, standard: { proof: "ci", ci: { parallel: true } },
    strict: { proof: "ci", ci: { required: ["linux", "windows"], parallel: true } },
  }); // #870 adds only the proof and shape; the entire stored profile block is still checked
});

test("strict: with no stored ci.required the default is clamped to the stored runs, so the config loads (#677 C2)", () => {
  for (const runs of [["linux"], ["windows"]]) {
    assert.equal(errorsOf({ strict: { ci: { runs } } }), "", String(runs));
    assert.deepEqual(withDefaults(config({ strict: { ci: { runs } } })).prGate.profiles.strict.ci.required, runs);
  }
});

test("strict: a stored ci.required of one system is kept (#677 C2, guard)", () => {
  assert.deepEqual(withDefaults(config({ strict: { ci: { required: ["linux"] } } })).prGate.profiles.strict.ci.required, ["linux"]);
});

test("config check: every strict ci the format allowed before still loads (#677 C2, guard)", () => {
  for (const runs of [undefined, ["linux"], ["linux", "windows"]]) {
    for (const required of [undefined, ["linux"], []]) {
      const ci = { ...(runs && { runs }), ...(required && { required }) };
      assert.equal(errorsOf({ strict: { ci } }), "", JSON.stringify(ci));
    }
  }
  assert.equal(errorsOf({ strict: { ci: { runs: ["windows"], required: ["windows"] } } }), "");
});

test("config check: the value 4 table written out in full is valid", () => {
  assert.equal(errorsOf(TABLE), "");
});

test("config check: refuses a profile that is not quick, standard or strict, naming it", () => {
  assert.match(errorsOf({ turbo: { local: "full" } }), /prGate\.profiles[^]*turbo/);
});

test("config check: refuses a default that names no profile", () => {
  assert.match(errorsOf({ default: "turbo" }), /prGate\.profiles\.default/);
});

test("config check: refuses a local run that is not full, affected or none", () => {
  assert.match(errorsOf({ standard: { local: "some" } }), /prGate\.profiles\.standard\.local/);
});

test("config check: refuses a review that is not none, one or risky", () => {
  assert.match(errorsOf({ strict: { review: "two" } }), /prGate\.profiles\.strict\.review/);
});

test("config check: refuses a required system that is not in runs", () => {
  assert.match(errorsOf({ standard: { ci: { runs: ["linux"], required: ["windows"] } } }), /prGate\.profiles\.standard\.ci[^]*windows/);
});

test("config check: refuses a CI system the generated workflow does not run", () => {
  assert.match(errorsOf({ standard: { ci: { runs: ["linux", "macos"], required: ["linux"] } } }), /prGate\.profiles\.standard\.ci[^]*macos/);
});

test("config check: refuses a profile with CI off and local none (value 5: one real run decides)", () => {
  assert.match(errorsOf({ quick: { local: "none", ci: { runs: [], required: [] } } }), /prGate\.profiles\.quick[^]*(?:local|CI)/i);
  assert.equal(errorsOf({ quick: { local: "affected", ci: { runs: [], required: [] } } }), "");
});

// #870 values 3, 7: route local proves with a full merge run, whatever the profile's shipping local knob says.
const local = (profiles) => validateConfig({ version: 9, trickster: "1.0.0", prGate: { ci: "local", ...(profiles ? { profiles } : {}) } }).join("\n");

test("config check: prGate.ci local with the default quick is accepted", () => {
  assert.equal(local({ default: "quick" }), "");
});

test("config check: prGate.ci local accepts a default profile whose shipping local run is none", () => {
  assert.equal(local({ standard: { local: "none" } }), "");
  assert.equal(local({ default: "strict", strict: { local: "none" } }), "");
});

test("config check: prGate.ci local with a default that runs a local test is valid, also with quick defined", () => {
  assert.equal(local(), "");
  assert.equal(local(TABLE), "");
  assert.equal(local({ default: "strict" }), "");
});

test("config check: quick as the default is valid when CI is GitHub's", () => {
  assert.deepEqual(validateConfig({ version: 9, trickster: "1.0.0", prGate: { ci: "github", requiredChecks: ["check (ubuntu-latest)", "check (windows-latest)"], profiles: { default: "quick" } } }), []);
});

test("base-config loader: an older config text without profile keys reads as the table", () => {
  const older = JSON.stringify({ version: 8, trickster: "1.0.0" });
  assert.deepEqual(parseConfig(older, "origin/main:trickster.config.json").prGate.profiles, TABLE);
});

test("base-config loader: a config text with a bad profile is refused naming the file and the key", () => {
  const bad = JSON.stringify(config({ default: "turbo" }));
  assert.throws(() => parseConfig(bad, "origin/main:trickster.config.json"), /origin\/main:trickster\.config\.json[^]*prGate\.profiles\.default/);
});
