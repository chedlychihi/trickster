// Updates without a chore PR (docs/features/install-and-update.md, Test plan 1-5): the config holds a channel and a
// minVersion floor, the settings follow a branch, the CI workflow is one fixed file, and the update policy is a pure
// function of the channel, this clone's version and the source's tags. Interfaces the tests fix: `pickUpdate` in
// scripts/lib/dev-version.js; `generate()` ignores any commit it is given.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { temp } = require("../helpers/dev-pin");

const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const BASE_FORMAT = 14; // main's top format when the spec was written (work profiles took 14); the new step comes after it (spec value 11)
const migrated = (raw) => lib("migrations").MIGRATIONS.filter((one) => one.to > BASE_FORMAT && one.config).reduce((now, one) => one.config(now), raw);
const SHA_A = "a".repeat(40), SHA_B = "b".repeat(40);

// ---------- 1. the config

test("config check: a stable project holds a channel and a minVersion floor and no exact version", { timeout: 30000 }, () => {
  assert.deepEqual(lib("config").validateConfig({ version: 1, channel: "stable", minVersion: "0.1.4" }), []);
});

test("config check: minVersion must be a version number", { timeout: 30000 }, () => {
  const errors = lib("config").validateConfig({ version: 1, channel: "stable", minVersion: "latest" });
  assert.ok(errors.some((one) => /minVersion: must be a version number/.test(one)), errors.join("; "));
});

test("config check: the optional pin is an exact version, never \"dev\"", { timeout: 30000 }, () => {
  const { validateConfig } = lib("config");
  assert.deepEqual(validateConfig({ version: 1, channel: "stable", minVersion: "0.1.4", pin: "0.1.4" }), []);
  const errors = validateConfig({ version: 1, channel: "stable", minVersion: "0.1.4", pin: "dev" });
  assert.ok(errors.some((one) => /pin: must be a version number/.test(one)), errors.join("; "));
});

// ---------- 2. the format step (spec value 6)

test("migration: a release project's exact pin becomes channel stable and a minVersion of that version", { timeout: 30000 }, () => {
  const next = migrated({ version: BASE_FORMAT, trickster: "0.1.4", channel: "release", branches: { base: "main" } });
  assert.equal(next.channel, "stable");
  assert.equal(next.minVersion, "0.1.4");
  assert.equal(Object.hasOwn(next, "trickster"), false, "no exact version left in the config");
  assert.equal(Object.hasOwn(next, "pin"), false, "the migration never opts a project into an exact pin");
});

test("migration: a config with no channel is a release project too", { timeout: 30000 }, () => {
  const next = migrated({ version: BASE_FORMAT, trickster: "0.1.4" });
  assert.deepEqual([next.channel, next.minVersion, Object.hasOwn(next, "trickster")], ["stable", "0.1.4", false]);
});

test("migration: a dev project keeps channel dev and loses the \"dev\" pin, with no floor", { timeout: 30000 }, () => {
  const next = migrated({ version: BASE_FORMAT, trickster: "dev", channel: "dev" });
  assert.deepEqual([next.channel, Object.hasOwn(next, "trickster"), Object.hasOwn(next, "minVersion")], ["dev", false, false]);
});

test("migration: the format number moves with the step, and the step's notice says what changed", { timeout: 30000 }, () => {
  const steps = lib("migrations").MIGRATIONS.filter((one) => one.to > BASE_FORMAT);
  assert.ok(steps.length >= 1, "a format step after 14");
  assert.equal(lib("config").FORMAT, Math.max(...steps.map((one) => one.to)));
  const notice = steps.map((one) => (typeof one.notice === "function" ? one.notice({ trickster: "0.1.4" }) : one.notice)).join(" ");
  assert.match(notice, /minVersion/);
});

// ---------- 3. the marketplace follows a branch (spec value 7)

for (const [channel, ref] of [["stable", "stable"], ["release", "stable"], ["dev", "main"]]) {
  test(`settings: on channel ${channel} the marketplace source follows branch ${ref}, never a version`, { timeout: 30000 }, (t) => {
    const top = temp(t);
    require(path.join(ROOT, "scripts", "install", "plugin-settings.js")).prepareSettings(top, "0.1.5", channel)();
    const { source } = JSON.parse(fs.readFileSync(path.join(top, ".claude", "settings.json"), "utf8")).extraKnownMarketplaces.trickster;
    assert.equal(source.ref, ref);
  });
}

// ---------- 4. the thin CI workflow (spec value 8)

test("workflow: one fixed text for any pin commit, none of it in the file", { timeout: 30000 }, () => {
  const { generate } = require(path.join(ROOT, "scripts", "install", "ci-workflow.js"));
  const one = generate(SHA_A);
  assert.equal(one, generate(SHA_B), "an update never changes the workflow");
  assert.equal(one.includes(SHA_A), false);
  assert.equal(generate().length > 0, true, "no commit needed");
});

test("workflow: on a pull request the channel, floor and pin come from the base commit, never the PR's own config", { timeout: 30000 }, () => {
  const text = require(path.join(ROOT, "scripts", "install", "ci-workflow.js")).generate();
  assert.match(text, /github\.event\.pull_request\.base\.sha/, "the base commit is named");
  assert.match(text, /'show'[^\n]*trickster\.config\.json/, "the config is read from that commit");
  assert.doesNotMatch(text, /JSON\.parse\(fs\.readFileSync/, "the config is never parsed straight from the PR's own file");
});

test("workflow: reads the channel and the floor from the config and fetches the tag at run time", { timeout: 30000 }, () => {
  const text = require(path.join(ROOT, "scripts", "install", "ci-workflow.js")).generate();
  for (const word of ["trickster.config.json", "channel", "minVersion", "ls-remote"]) assert.ok(text.includes(word), `the workflow names ${word}`);
  assert.match(text, /rev-parse/, "it still checks the commit it fetched");
});

// ---------- 5. the update policy (spec value 1)

const TAGS = ["v0.1.3", "v0.1.4", "v0.2.0", "v0.1.5-dev.1", "v1.0.0"];

test("policy: stable takes the newest stable tag of the same major, never a dev tag", { timeout: 30000 }, () => {
  assert.equal(lib("dev-version").pickUpdate("stable", "0.1.3", TAGS).auto, "0.2.0");
});

test("policy: a new major is not taken, it asks the owner", { timeout: 30000 }, () => {
  const picked = lib("dev-version").pickUpdate("stable", "0.1.3", TAGS);
  assert.deepEqual([picked.ask.version, picked.ask.why], ["1.0.0", "major"]);
});

test("policy: only a new major in the tags takes nothing automatically", { timeout: 30000 }, () => {
  const picked = lib("dev-version").pickUpdate("stable", "0.1.3", ["v0.1.3", "v1.0.0"]);
  assert.deepEqual([picked.auto, picked.ask.version], [null, "1.0.0"]);
});

test("policy: dev takes the newest dev tag", { timeout: 30000 }, () => {
  assert.equal(lib("dev-version").pickUpdate("dev", "0.1.4-dev.1", ["v0.1.3", "v0.1.4-dev.1", "v0.1.4-dev.3", "v0.1.4-dev.2"]).auto, "0.1.4-dev.3");
});

test("policy: nothing newer is null and null", { timeout: 30000 }, () => {
  assert.deepEqual(lib("dev-version").pickUpdate("stable", "1.0.0", ["v0.9.0", "v1.0.0"]), { auto: null, ask: null });
});
