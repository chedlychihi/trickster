// #892 (docs/specs/ux-round.md, Spec value 2 and Test plan "Journey ux-round-knob"): the knob work.profiles.<name>.uxFindings is
// { big, small }, each an integer from 0 to 20, per profile and per clone. Choices (the spec leaves them open): the knob is read as
// `profileOf(root, config).uxFindings` (scripts/lib/workflow-mode.js); a refusal names the knob's key path, with or without the
// inner key after it; the config is checked as a whole (`validateConfig`), the way test/unit/work-profiles.test.js does. A
// half-given object ({ big } alone) is not tested: the spec does not say whether `small` then takes its default.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT, PIN, project, minimalConfig } = require("../helpers/project");

const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const valid = (extra = {}) => ({ version: lib("config").FORMAT, trickster: PIN, ...extra });
const errors = (value) => lib("config").validateConfig(valid({ work: value }));
const KEY = "work.profiles.normal.uxFindings";
// a refusal only counts when the knob exists: its good value passes first
const knobExists = () => assert.deepEqual(errors({ profiles: { normal: { uxFindings: { big: 10, small: 5 } } } }), []);

test("defaults: 10 and 5 for normal, turbo and night; 3 and 3 for light", { timeout: 120000 }, () => {
  const { profiles } = lib("config").withDefaults(valid()).work;
  assert.deepEqual(profiles.normal.uxFindings, { big: 10, small: 5 });
  assert.deepEqual(profiles.turbo.uxFindings, { big: 10, small: 5 });
  assert.deepEqual(profiles.night.uxFindings, { big: 10, small: 5 });
  assert.deepEqual(profiles.light.uxFindings, { big: 3, small: 3 });
});

test("0 and 20 pass for both sizes", { timeout: 120000 }, () => {
  for (const uxFindings of [{ big: 0, small: 0 }, { big: 20, small: 20 }, { big: 0, small: 20 }]) {
    assert.deepEqual(errors({ profiles: { normal: { uxFindings } } }), [], JSON.stringify(uxFindings));
  }
});

test("-1, 21, a fraction and a word are refused naming the knob", { timeout: 120000 }, () => {
  knobExists();
  for (const bad of [-1, 21, 1.5, "ten"]) {
    for (const size of ["big", "small"]) {
      const found = errors({ profiles: { normal: { uxFindings: { big: 10, small: 5, [size]: bad } } } });
      assert.ok(found.some((line) => line.startsWith(KEY)), `${size} ${JSON.stringify(bad)}: ${found.join(" | ")}`);
    }
  }
});

test("an unknown key inside the knob, and a knob that is no object, are refused naming the knob", { timeout: 120000 }, () => {
  knobExists();
  for (const uxFindings of [{ big: 10, small: 5, huge: 3 }, 7, "5", null]) {
    const found = errors({ profiles: { normal: { uxFindings } } });
    assert.ok(found.some((line) => line.startsWith(KEY)), `${JSON.stringify(uxFindings)}: ${found.join(" | ")}`);
  }
});

test("a clone's own value wins over the profile's default, in the profile the clone chose; other profiles keep theirs", { timeout: 120000 }, (t) => {
  const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" } }) });
  const config = lib("config").withDefaults(valid({ work: { profiles: { turbo: { uxFindings: { big: 7, small: 2 } } } } }));
  const { profileOf } = lib("workflow-mode.js");
  p.git("config", "--local", "trickster.work", "turbo");
  assert.deepEqual(profileOf(p.main, config).uxFindings, { big: 7, small: 2 });
  p.git("config", "--local", "trickster.work", "light");
  assert.deepEqual(profileOf(p.main, config).uxFindings, { big: 3, small: 3 });
  p.git("config", "--local", "trickster.work", "normal");
  assert.deepEqual(profileOf(p.main, config).uxFindings, { big: 10, small: 5 });
});
