// #877 part 1 (docs/specs/own-cleanup.md, value 9): the knob of the cleanup. The other knobs: work-profiles.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT, PIN } = require("../helpers/project");

const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const valid = (extra = {}) => ({ version: lib("config").FORMAT, trickster: PIN, ...extra });

// #877 part 1 (docs/specs/own-cleanup.md, value 9): the cleanup knob is on | local | off per profile, on by default
test("config: cleanup reads on, local or off per profile; any other value is refused naming its key", { timeout: 120000 }, () => {
  const { validateConfig, withDefaults } = lib("config");
  assert.equal(withDefaults(valid()).work.profiles.night.cleanup, "on");
  for (const value of ["on", "local", "off"]) {
    const raw = valid({ work: { profiles: { normal: { cleanup: value } } } });
    assert.deepEqual(validateConfig(raw), [], value);
    assert.equal(withDefaults(raw).work.profiles.normal.cleanup, value);
  }
  const found = validateConfig(valid({ work: { profiles: { normal: { cleanup: "sometimes" } } } }));
  assert.ok(found.some((line) => line.startsWith("work.profiles.normal.cleanup: ")), found.join(" | "));
});
