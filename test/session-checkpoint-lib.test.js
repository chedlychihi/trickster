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
  assert.deepEqual(config().withDefaults(base).handoff, { warnPercent: 40, checkpoint: true });
  assert.equal(config().withDefaults({ ...base, handoff: { warnPercent: 50 } }).handoff.checkpoint, true, "a partial block keeps the other default");
  assert.ok(fs.existsSync(path.join(ROOT, "scripts", "lib", "config-handoff.js")), "the keys live in config-handoff.js");
});

test("handoff.warnPercent: 1, 40 and 100 are accepted", () => {
  for (const value of [1, 40, 100]) assert.deepEqual(config().validateConfig({ ...base, handoff: { warnPercent: value } }), [], `${value}`);
});

test("handoff.warnPercent: 0, -5, 101, 40.5 and \"40\" are refused naming the key", () => {
  for (const value of [0, -5, 101, 40.5, "40"]) {
    assert.ok(config().validateConfig({ ...base, handoff: { warnPercent: value } }).some((error) => /handoff\.warnPercent/.test(error)), `${JSON.stringify(value)} is refused`);
  }
});

test("handoff.warnTokens is gone: an unknown key", () => {
  assert.match(config().validateConfig({ ...base, handoff: { warnTokens: 120000 } }).join("\n"), /handoff\.warnTokens: unknown key/);
});

test("migration `to: 6` drops handoff.warnTokens naming it, keeps the other handoff keys, leaves a config without it alone", () => {
  const { MIGRATIONS } = require(path.join(ROOT, "scripts", "lib", "migrations.js"));
  assert.ok(config().FORMAT >= 6, "config FORMAT 6 or a later one (#377 took 7)");
  const step = MIGRATIONS.find((one) => one.to === 6);
  assert.ok(step && typeof step.config === "function", "a `to: 6` step with config");
  const old = { version: 5, trickster: PIN };
  assert.deepEqual(step.config({ ...old, handoff: { warnTokens: 90000, checkpoint: false } }), { ...old, handoff: { checkpoint: false } });
  assert.deepEqual(config().validateConfig({ ...step.config({ ...old, handoff: { warnTokens: 90000 } }), version: 6 }), [], "the migrated config is valid");
  assert.deepEqual(step.config(structuredClone(old)), old);
  const notice = typeof step.notice === "function" ? step.notice({ ...old, handoff: { warnTokens: 90000 } }) : step.notice;
  assert.match(String(notice), /handoff\.warnTokens/);
  assert.match(String(notice), /handoff\.warnPercent/);
  if (typeof step.notice === "function") assert.equal(step.notice(structuredClone(old)), null, "no notice without the key");
});

test("handoff.checkpoint: a non-boolean is refused naming the key, false is accepted", () => {
  assert.deepEqual(config().validateConfig({ ...base, handoff: { checkpoint: false } }), []);
  assert.ok(config().validateConfig({ ...base, handoff: { checkpoint: "no" } }).some((error) => /handoff\.checkpoint/.test(error)));
});

test("the checkpoint text and its save are gone; what the context warning reads stays", () => {
  const story = (name) => require(path.join(ROOT, "scripts", "story", name));
  assert.deepEqual(Object.keys(story("checkpoint.js")).sort(), ["LIVE_STAGES", "isLive", "runningAgents"]);
  assert.equal(story("handoffs.js").saveCheckpoint, undefined);
});

test("hooks.json: PreCompact runs `pinned.js checkpoint`", () => {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8"));
  const commands = (hooks.PreCompact || []).flatMap((entry) => entry.hooks.map((one) => one.command));
  assert.ok(commands.some((command) => /pinned\.js" checkpoint$/.test(command)), JSON.stringify(commands));
});
