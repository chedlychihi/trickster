// #987 (docs/specs/faster-changes.md values 4 and 6): the ready check knobs. Their defaults: work-profiles.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT, PIN } = require("../helpers/project");

const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const valid = (extra = {}) => ({ version: lib("config").FORMAT, trickster: PIN, ...extra });

test("config: partItems is a whole number per profile, 0 is off; a negative, fraction or word is refused naming its key", { timeout: 120000 }, () => {
  const { validateConfig, withDefaults } = lib("config");
  for (const value of [0, 1, 4, 6]) {
    const raw = valid({ work: { profiles: { normal: { partItems: value } } } });
    assert.deepEqual(validateConfig(raw), [], String(value));
    assert.equal(withDefaults(raw).work.profiles.normal.partItems, value);
  }
  for (const bad of [-1, 1.5, "4"]) {
    const found = validateConfig(valid({ work: { profiles: { normal: { partItems: bad } } } }));
    assert.ok(found.some((line) => line.startsWith("work.profiles.normal.partItems: ")), `${bad}: ${found}`);
  }
});

test("config: quietMinutes (#983) is 0 to 240 whole minutes per profile, default 10, 0 is off; a negative, 241, a fraction or a word is refused naming its key", { timeout: 120000 }, () => {
  const { validateConfig, withDefaults } = lib("config");
  assert.equal(withDefaults(valid()).work.profiles.normal.quietMinutes, 10);
  for (const value of [0, 1, 10, 240]) {
    const raw = valid({ work: { profiles: { night: { quietMinutes: value } } } });
    assert.deepEqual(validateConfig(raw), [], String(value));
    assert.equal(withDefaults(raw).work.profiles.night.quietMinutes, value);
  }
  for (const bad of [-1, 241, 1.5, "10"]) {
    const found = validateConfig(valid({ work: { profiles: { night: { quietMinutes: bad } } } }));
    assert.ok(found.some((line) => line.startsWith("work.profiles.night.quietMinutes: ")), `${bad}: ${found}`);
  }
});
