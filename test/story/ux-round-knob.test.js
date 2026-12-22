// #892 and #1181 (docs/specs/design-polish.md, Spec value 3): the knob work.profiles.<name>.uxFindings is { proposals (1 to 10),
// rounds (0 to 3) }, 3 and 1 in all four profiles, per profile and per clone. Read as `profileOf(root, config).uxFindings`; a
// refusal names the knob's key path; the config is checked as a whole (`validateConfig`).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT, PIN, project, minimalConfig } = require("../helpers/project");

const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const valid = (extra = {}) => ({ version: lib("config").FORMAT, trickster: PIN, ...extra });
const errors = (value) => lib("config").validateConfig(valid({ work: value }));
const KEY = "work.profiles.normal.uxFindings";
// a refusal only counts when the knob exists: its good value passes first
const knobExists = () => assert.deepEqual(errors({ profiles: { normal: { uxFindings: { proposals: 3, rounds: 1 } } } }), []);

test("defaults: 3 proposals and 1 round in all four profiles", { timeout: 120000 }, () => {
  const { profiles } = lib("config").withDefaults(valid()).work;
  for (const name of ["light", "normal", "turbo", "night"]) assert.deepEqual(profiles[name].uxFindings, { proposals: 3, rounds: 1 }, name);
});

test("the ends of both ranges pass", { timeout: 120000 }, () => {
  for (const uxFindings of [{ proposals: 1, rounds: 0 }, { proposals: 10, rounds: 3 }]) {
    assert.deepEqual(errors({ profiles: { normal: { uxFindings } } }), [], JSON.stringify(uxFindings));
  }
});

test("a value outside its range, a fraction, a word and the old keys are refused naming the knob", { timeout: 120000 }, () => {
  knobExists();
  for (const bad of [{ proposals: 0 }, { proposals: 11 }, { rounds: -1 }, { rounds: 4 }, { proposals: 1.5 }, { rounds: "one" }, { big: 3 }, { small: 3 }]) {
    const found = errors({ profiles: { normal: { uxFindings: { proposals: 3, rounds: 1, ...bad } } } });
    assert.ok(found.some((line) => line.startsWith(KEY)), `${JSON.stringify(bad)}: ${found.join(" | ")}`);
  }
});

test("an unknown key inside the knob, and a knob that is no object, are refused naming the knob", { timeout: 120000 }, () => {
  knobExists();
  for (const uxFindings of [{ proposals: 3, rounds: 1, huge: 3 }, 7, "5", null]) {
    const found = errors({ profiles: { normal: { uxFindings } } });
    assert.ok(found.some((line) => line.startsWith(KEY)), `${JSON.stringify(uxFindings)}: ${found.join(" | ")}`);
  }
});

test("a clone's own value wins over the profile's default, in the profile the clone chose; other profiles keep theirs", { timeout: 120000 }, (t) => {
  const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" } }) });
  const config = lib("config").withDefaults(valid({ work: { profiles: { turbo: { uxFindings: { proposals: 7, rounds: 2 } } } } }));
  const { profileOf } = lib("workflow-mode.js");
  p.git("config", "--local", "trickster.work", "turbo");
  assert.deepEqual(profileOf(p.main, config).uxFindings, { proposals: 7, rounds: 2 });
  p.git("config", "--local", "trickster.work", "light");
  assert.deepEqual(profileOf(p.main, config).uxFindings, { proposals: 3, rounds: 1 });
  p.git("config", "--local", "trickster.work", "normal");
  assert.deepEqual(profileOf(p.main, config).uxFindings, { proposals: 3, rounds: 1 });
});
