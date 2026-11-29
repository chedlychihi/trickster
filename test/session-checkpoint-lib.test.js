// #249 the config keys and the hook registration (docs/specs/session-checkpoint.md, Settings and Test plan "Config",
// "Hooks file"): `handoff` lives in scripts/lib/config-handoff.js; hooks/hooks.json runs `checkpoint` on PreCompact.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, PIN } = require("./helpers/project");

const config = () => require(path.join(ROOT, "scripts", "lib", "config.js"));
const base = { version: 1, trickster: PIN };

test("handoff keys: a config without `handoff` gets the defaults", () => {
  assert.deepEqual(config().withDefaults(base).handoff, { warnTokens: 120000, checkpoint: true });
  assert.equal(config().withDefaults({ ...base, handoff: { warnTokens: 5000 } }).handoff.checkpoint, true, "a partial block keeps the other default");
  assert.ok(fs.existsSync(path.join(ROOT, "scripts", "lib", "config-handoff.js")), "the keys live in config-handoff.js");
});

test("handoff.warnTokens: 1000 and 120000 are accepted", () => {
  for (const value of [1000, 120000]) assert.deepEqual(config().validateConfig({ ...base, handoff: { warnTokens: value } }), [], `${value}`);
});

test("handoff.warnTokens: 0, -5, 120k and 999 are refused naming the key", () => {
  for (const value of [0, -5, "120k", 999]) {
    assert.ok(config().validateConfig({ ...base, handoff: { warnTokens: value } }).some((error) => /handoff\.warnTokens/.test(error)), `${JSON.stringify(value)} is refused`);
  }
});

test("handoff.checkpoint: a non-boolean is refused naming the key, false is accepted", () => {
  assert.deepEqual(config().validateConfig({ ...base, handoff: { checkpoint: false } }), []);
  assert.ok(config().validateConfig({ ...base, handoff: { checkpoint: "no" } }).some((error) => /handoff\.checkpoint/.test(error)));
});

test("hooks.json: PreCompact runs `pinned.js checkpoint`", () => {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8"));
  const commands = (hooks.PreCompact || []).flatMap((entry) => entry.hooks.map((one) => one.command));
  assert.ok(commands.some((command) => /pinned\.js" checkpoint$/.test(command)), JSON.stringify(commands));
});
