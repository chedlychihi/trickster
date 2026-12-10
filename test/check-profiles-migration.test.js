// #641 part b1 (docs/specs/check-profiles.md, value 12 and "Migration"): one MIGRATIONS step `to: 9` writes the profile keys
// with the value 4 defaults and names, in plain words, what got looser and the key that restores it. Pure functions; no process.
const test = require("node:test");
const assert = require("node:assert/strict");
const { MIGRATIONS } = require("../scripts/lib/migrations");
const { FORMAT, validateConfig } = require("../scripts/lib/config");

const TABLE = {
  default: "standard",
  quick: { proof: "ci", local: "none", ci: { runs: ["linux"], required: ["linux"], parallel: false }, review: "none" },
  standard: { proof: "ci", local: "affected", ci: { runs: ["linux", "windows"], required: ["linux"], parallel: true }, review: "one" },
  strict: { proof: "ci", local: "full", ci: { runs: ["linux", "windows"], required: ["linux", "windows"], parallel: true }, review: "risky" }, // step 9 writes current defaults
};
const step9 = () => { const step = MIGRATIONS.find((one) => one.to === 9); assert.ok(step, "MIGRATIONS has no step `to: 9`"); return step; };
const noticeOf = (raw) => (typeof step9().notice === "function" ? step9().notice(raw) : step9().notice);
const OLD = () => ({ version: 8, trickster: "1.0.0", prGate: { requiredChecks: ["x"], ci: "local" } });

test("format: the config format is at least 9 and MIGRATIONS has one `to: 9` step with config and a notice", () => {
  assert.ok(FORMAT >= 9);
  assert.equal(MIGRATIONS.filter((one) => one.to === 9).length, 1);
  assert.equal(typeof step9().config, "function");
  assert.ok(step9().notice);
});

test("config(raw): writes prGate.profiles as the value 4 table and keeps every other prGate key", () => {
  const next = step9().config(OLD());
  assert.deepEqual(next.prGate.profiles, TABLE);
  assert.equal(next.prGate.ci, "local", "prGate.ci stays: CI off for a local-route project");
  assert.deepEqual(next.prGate.requiredChecks, ["x"]);
});

test("config(raw): a config with no prGate gets one holding only the profiles", () => {
  assert.deepEqual(step9().config({ version: 8, trickster: "1.0.0" }).prGate, { profiles: TABLE });
});

test("config(raw): the migrated config passes the config check", () => {
  assert.deepEqual(validateConfig({ ...step9().config(OLD()), version: 9 }), []);
});

test("config(raw): profiles already written are left as they are, and run twice changes nothing", () => {
  const own = { default: "strict", quick: { review: "one" } };
  const raw = { version: 8, trickster: "1.0.0", prGate: { profiles: own } };
  assert.deepEqual(step9().config(structuredClone(raw)).prGate.profiles, own);
  const once = step9().config(OLD());
  assert.deepEqual(step9().config(structuredClone(once)), once);
});

test("notice: says the project now runs standard, what got looser, and the key that restores the full run", () => {
  const says = noticeOf(OLD());
  assert.match(says, /standard/);
  assert.match(says, /affected/);
  assert.match(says, /full/);
  assert.match(says, /prGate\.profiles\.default/);
  assert.match(says, /strict/);
});

test("notice: a config that has profiles already prints nothing", () => {
  assert.equal(noticeOf({ version: 8, trickster: "1.0.0", prGate: { profiles: { default: "strict" } } }), null);
});
