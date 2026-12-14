// #339 (docs/specs/short-messages.md, Spec value 6 and Test plan "Rules"): work.profiles.<name>.messageLines is 6 in every
// profile, 0 to 30 (0 turns the limit and the reminder off), read from the profile in force and changed per clone; a config
// without it gets the 6; the doctor prints it. Modelled on test/journeys/ux-round-knob.test.js.
// Choices (the spec leaves them open): a refusal names the knob's key path; the doctor's line holds the word messageLines
// and the number (the spec names no format); the config is checked as a whole (`validateConfig`).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, project, minimalConfig } = require("../helpers/project");

const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const valid = (extra = {}) => ({ version: lib("config").FORMAT, trickster: PIN, ...extra });
const errors = (value) => lib("config").validateConfig(valid({ work: value }));
const NAMES = ["light", "normal", "turbo", "night"];
const KEY = "work.profiles.normal.messageLines";
// a refusal only counts when the knob exists: its good value passes first
const knobExists = () => assert.deepEqual(errors({ profiles: { normal: { messageLines: 6 } } }), []);

test("defaults: 6 in every profile, also when the config does not name it (no migration)", { timeout: 120000 }, () => {
  const { profiles } = lib("config").withDefaults(valid()).work;
  for (const name of NAMES) assert.equal(profiles[name].messageLines, 6, name);
  const own = lib("config").withDefaults(valid({ work: { profiles: { light: { builders: 0 } } } })).work.profiles;
  assert.equal(own.light.messageLines, 6);
});

test("0 and 30 and values between pass, in each profile", { timeout: 120000 }, () => {
  for (const name of NAMES) for (const messageLines of [0, 1, 6, 30]) assert.deepEqual(errors({ profiles: { [name]: { messageLines } } }), [], `${name} ${messageLines}`);
});

test("-1, 31, a fraction, a word and null are refused naming the knob", { timeout: 120000 }, () => {
  knobExists();
  for (const bad of [-1, 31, 1.5, "six", null]) {
    const found = errors({ profiles: { normal: { messageLines: bad } } });
    assert.ok(found.some((line) => line.startsWith(KEY)), `${JSON.stringify(bad)}: ${found.join(" | ")}`);
  }
});

test("a clone's own value wins in the profile the clone chose; other profiles keep theirs", { timeout: 120000 }, (t) => {
  const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" } }) });
  const config = lib("config").withDefaults(valid({ work: { profiles: { turbo: { messageLines: 12 }, light: { messageLines: 0 } } } }));
  const { profileOf } = lib("workflow-mode.js");
  p.git("config", "--local", "trickster.work", "turbo");
  assert.equal(profileOf(p.main, config).messageLines, 12);
  p.git("config", "--local", "trickster.work", "light");
  assert.equal(profileOf(p.main, config).messageLines, 0);
  p.git("config", "--local", "trickster.work", "normal");
  assert.equal(profileOf(p.main, config).messageLines, 6);
});

test("the doctor prints it: the default 6, and the number the config sets", { timeout: 120000 }, (t) => {
  const doctor = (work) => {
    const p = project(t, { config: minimalConfig({ branches: { base: "main" }, ...(work ? { work } : {}) }) });
    const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "doctor"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000 });
    return done.stdout + done.stderr;
  };
  assert.match(doctor(), /messageLines\W+6\b/);
  assert.match(doctor({ profiles: { normal: { messageLines: 4 } } }), /messageLines\W+4\b/);
});
