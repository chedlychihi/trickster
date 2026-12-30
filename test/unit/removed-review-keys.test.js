// #1490 (docs/specs/reviews-simpler.md, journey old-settings): a config and a clone's settings that still hold a removed
// review key are read as they are and cleaned once by update. Lasting (owner rule #869): every test here.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, DEV_CHANNEL, ROOT } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { storyProject } = require("../helpers/story-mgmt");
const { cardFile } = require("../helpers/spec-ready");
const { scene, land } = require("../helpers/stale-specs");
const { parseConfig } = require("../../scripts/lib/config");
const Settings = require("../../scripts/lib/settings");

const entry = (value) => ({ value, at: "2026-12-01T00:00:00.000Z", by: "owner" });
const KNOBS = { refinement: "always", specReady: "warn", staleSpecs: "warn", specCases: "warn", codexPromptPaths: ["prompts"] }; // part B
const cloneOf = (knobs) => Object.fromEntries(Object.entries(knobs).map(([key, value]) => [`work.profiles.normal.${key}`, entry(value)]));
const PROBE = { designProbe: { kinds: ["feature"] } }; // part C
const REVIEWER = { work: { profiles: { normal: { agents: { "module-reviewer": { model: "sonnet" } } } } } }; // part G

/** update run twice over a project holding `old` and the clone settings `clone` → what was left and said */
function updated(t, old, clone = {}) {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, trickster: "0.0.0", branches: { base: "main" }, ...old }) });
  const config = path.join(p.wt, "trickster.config.json"), settings = path.join(p.main, ".git", "trickster", "settings.json");
  fs.mkdirSync(path.join(p.main, ".trickster"));
  fs.mkdirSync(path.dirname(settings), { recursive: true });
  fs.writeFileSync(settings, JSON.stringify({ ...clone, heavySlots: entry(2) }));
  const src = sourceRepo(t);
  const run = () => {
    const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", src.dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
    assert.equal(done.status, 0, done.stdout + done.stderr);
    return done.stdout.split(/\r?\n/).filter((line) => line.startsWith("notice:")).join("\n");
  };
  const first = run();
  const left = fs.readFileSync(config, "utf8"), kept = JSON.parse(fs.readFileSync(settings, "utf8"));
  const second = run();
  assert.equal(fs.readFileSync(config, "utf8"), left, "a second run changes nothing");
  return { first, second, left, kept };
}

// part B
test("a config and clone settings with the removed work-profile keys load: the keys dropped, none called bad", { timeout: 120000 }, () => {
  const read = parseConfig(minimalConfig({ work: { profiles: { normal: KNOBS } } }));
  assert.deepEqual(Object.keys(KNOBS).filter((key) => read.work.profiles.normal[key] !== undefined), []);
  assert.deepEqual(Settings.inspect(cloneOf(KNOBS)), { good: {}, bad: [] });
});

// part B
test("update removes each removed work-profile key with a notice; a second run says none", { timeout: 300000 }, (t) => {
  const got = updated(t, { work: { profiles: { normal: KNOBS } } }, cloneOf(KNOBS));
  for (const key of Object.keys(KNOBS)) {
    assert.ok(!got.left.includes(`"${key}"`), `${key} left in the config`);
    assert.match(got.first, new RegExp(key));
    assert.doesNotMatch(got.second, new RegExp(key));
  }
  assert.deepEqual(Object.keys(got.kept), ["heavySlots"]);
});

// part C
test("update removes designProbe with a notice, and it loads before that", { timeout: 300000 }, (t) => {
  assert.equal(parseConfig(minimalConfig(PROBE)).designProbe?.kinds, undefined);
  const got = updated(t, PROBE);
  assert.ok(!got.left.includes('"designProbe"'), got.left);
  assert.match(got.first, /designProbe/);
  assert.doesNotMatch(got.second, /designProbe/);
});

// part G
test("update removes agents.module-reviewer from the config and the clone's settings with a notice", { timeout: 300000 }, (t) => {
  const got = updated(t, REVIEWER, { "work.profiles.normal.agents.module-reviewer.model": entry("sonnet") });
  assert.ok(!got.left.includes("module-reviewer"), got.left);
  assert.match(got.first, /module-reviewer/);
  assert.deepEqual(Object.keys(got.kept), ["heavySlots"]);
});

// part B
test("an unrepaired specReady warn is read as block: the card save is still refused", { timeout: 240000 }, (t) => {
  const p = storyProject(t, { work: { profiles: { normal: { specReady: "warn" } } } });
  p.ok("add", "Cart é", "--kind", "fix");
  const saved = p.run("card", "save", "1", cardFile(p));
  assert.notEqual(saved.status, 0, saved.stdout);
  assert.match(saved.stderr, /the spec is not ready/);
});

// part B
test("an unrepaired staleSpecs warn is read as block: the card save is still refused", { timeout: 120000 }, (t) => {
  const p = scene(t, { config: { work: { profiles: { normal: { staleSpecs: "warn" } } } } });
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "cart changed 50" } });
  const saved = p.cli(["card", "save", "1", cardFile(p)]);
  assert.notEqual(saved.status, 0, saved.stdout);
  assert.match(saved.stderr, /the spec is stale/);
});
