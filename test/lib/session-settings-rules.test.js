// #631 (docs/specs/session-settings.md, values 3 and 4): the pure rules of scripts/lib/settings.js and the settings rules.
// Choices of these tests (the spec leaves them): parseValue(text) -> value; resolve(key, { profile }) -> { key } (the full key path) or
// { refusal } (the whole `<key>: not tunable: <reason>` line); apply(config, entries) -> a new config (never mutates `config`), where
// entries = { "<full key>": { value, at, by } } as read from the file, an entry for an untunable key ignored.
const test = require("node:test");
const assert = require("node:assert/strict");
const { minimalConfig } = require("../helpers/project");
const { parseConfig } = require("../../scripts/lib/config");
const { entry } = require("../helpers/session-settings");
const { ASK, DENY } = require("../../scripts/install/plugin-settings");

const load = () => require("../../scripts/lib/settings");
const config = (extra = {}) => parseConfig(minimalConfig({ heavySlots: 2, work: { profiles: { normal: { codexNever: ["screen"], stories: 5 } } }, ...extra }));

test("parseValue reads JSON first, else the bare word as a string", { timeout: 20000 }, () => {
  const { parseValue } = load();
  assert.deepEqual([parseValue("60"), parseValue("true"), parseValue("[]"), parseValue('"60"'), parseValue("risky"), parseValue('["risky"]')], [60, true, [], "60", "risky", ["risky"]]);
  assert.equal(parseValue("fast and loose"), "fast and loose");
});

test("resolve names every profile knob and heavySlots, and work.<knob> means the current profile", { timeout: 20000 }, () => {
  const { resolve } = load();
  for (const profile of ["light", "normal", "turbo", "night"]) for (const knob of ["codexNever", "stories", "builderCheckOn", "codexReviews"]) {
    assert.deepEqual(resolve(`work.profiles.${profile}.${knob}`), { key: `work.profiles.${profile}.${knob}` });
  }
  assert.deepEqual(resolve("heavySlots"), { key: "heavySlots" });
  assert.deepEqual(resolve("work.stories", { profile: "turbo" }), { key: "work.profiles.turbo.stories" });
  assert.deepEqual(resolve("work.stories", { profile: "night" }), { key: "work.profiles.night.stories" });
});

test("resolve refuses a key no knob row names, with the reason in the line", { timeout: 20000 }, () => {
  const { resolve } = load();
  for (const [key, reason] of [["prGate.requiredChecks", /gate/i], ["prGate.ci", /gate/i], ["branches.protected", /safety/i], ["version", /format/i], ["bogus.thing", /unknown/i],
    ["work.profiles.normal.nope", /unknown/i], ["work.profiles.nobody.stories", /unknown/i], ["work.default", /./], ["work.awayMerge", /./], ["lanes", /./]]) {
    const { refusal, key: found } = resolve(key);
    assert.equal(found, undefined, key);
    assert.ok(refusal.startsWith(`${key}: not tunable: `), refusal);
    assert.match(refusal.slice(`${key}: not tunable: `.length), reason, key);
  }
});

test("apply puts the clone entry over the committed value, a list replaces, and the input stays", { timeout: 20000 }, () => {
  const { apply } = load();
  const base = config();
  const next = apply(base, { "work.profiles.normal.codexNever": entry(["risky"]), "work.profiles.normal.stories": entry(4), heavySlots: entry(3) });
  assert.deepEqual(next.work.profiles.normal.codexNever, ["risky"], "a list replaces, never merges with [screen]");
  assert.equal(next.work.profiles.normal.stories, 4);
  assert.equal(next.heavySlots, 3);
  assert.deepEqual([base.work.profiles.normal.codexNever, base.work.profiles.normal.stories, base.heavySlots], [["screen"], 5, 2], "the input config is not mutated");
  assert.equal(next.work.profiles.normal.builders, base.work.profiles.normal.builders, "an untouched knob keeps its value");
});

test("apply without an entry leaves the committed value, and a built-in default stays a default", { timeout: 20000 }, () => {
  const { apply } = load();
  const next = apply(config(), {});
  assert.deepEqual([next.work.profiles.normal.codexNever, next.work.profiles.turbo.stories], [["screen"], 8]);
});

test("apply ignores an entry for a key that is not tunable and one with a bad value", { timeout: 20000 }, () => {
  const { apply } = load();
  const next = apply(config(), { "prGate.ci": entry("github"), "bogus.thing": entry(1), "work.profiles.normal.stories": entry(99), "work.profiles.normal.builders": entry("two") });
  assert.equal(next.prGate.ci, config().prGate.ci);
  assert.equal(next.work.profiles.normal.stories, 5);
  assert.equal(next.work.profiles.normal.builders, config().work.profiles.normal.builders);
});

test("apply marks a clone's builderCheckOn as set for its profile", { timeout: 20000 }, () => {
  const { apply } = load();
  const next = apply(config(), { "work.profiles.turbo.builderCheckOn": entry("github") });
  assert.equal(next.work.profiles.turbo.builderCheckOn, "github");
  assert.deepEqual(next.work.builderCheckOnSet, ["turbo"]);
});

test("the settings rules: ask on `trickster set` in both shells and forms, deny Edit of the layer file", { timeout: 20000 }, () => {
  for (const shell of ["Bash", "PowerShell"]) for (const form of ["trickster", "trickster.cmd"]) assert.ok(ASK.includes(`${shell}(${form} set:*)`), `${shell}(${form} set:*)`);
  assert.ok(DENY.includes("Edit(.git/trickster/settings.json)"));
  assert.ok(!ASK.some((rule) => /trickster settings/.test(rule)), "printing the settings asks nothing");
});

test("the settings rules come from the shared switch-rules list, which the update repair reads, and sit in this repo's .claude/settings.json", { timeout: 20000 }, () => {
  const { SWITCH_ASK, SWITCH_DENY } = require("../../scripts/lib/switch-rules");
  for (const rule of ["Bash(trickster set:*)", "PowerShell(trickster.cmd unset:*)", "Bash(node *trickster* set*)"]) assert.ok(SWITCH_ASK.includes(rule), rule);
  for (const rule of ["Edit(.git/trickster/settings.json)", "Edit(**/trickster/settings.json)"]) assert.ok(SWITCH_DENY.includes(rule), rule);
  for (const rule of SWITCH_ASK) assert.ok(ASK.includes(rule), rule);
  for (const rule of SWITCH_DENY) assert.ok(DENY.includes(rule), rule);
  const repo = JSON.parse(require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "..", ".claude", "settings.json"), "utf8"));
  for (const rule of SWITCH_ASK) assert.ok(repo.permissions.ask.includes(rule), `.claude/settings.json asks: ${rule}`);
  for (const rule of SWITCH_DENY) assert.ok(repo.permissions.deny.includes(rule), `.claude/settings.json denies: ${rule}`);
});

test("trust-guard refuses a shell redirect into the clone settings file, and lets a read pass", { timeout: 20000 }, () => {
  const call = require("../../scripts/hooks/trust-guard").refusal;
  assert.ok(call("echo x > /main/.git/trickster/settings.json"), "redirect into the layer");
  assert.ok(call("echo x > C:/main/trickster/settings.json"), "redirect into a trickster/settings.json path");
  assert.ok(!call("cat /main/.git/trickster/settings.json"), "a read passes");
});
