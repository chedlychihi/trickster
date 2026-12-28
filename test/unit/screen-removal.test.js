// #1228 Part 1 (docs/specs/try-the-screen.md, Rollout): the auto look switch and the screens-checker agent are gone; what an
// older version saved stays readable.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { cli, seedState, entry } = require("../helpers/switch");
const { trustDir } = require("../../scripts/lib/main-checkout");
const { loadConfig } = require("../../scripts/lib/config");
const { REPAIRS } = require("../../scripts/lib/migrations");

test("a screens-checker setting in the config and this clone stays readable, and the repair removes it, the same when run twice", { timeout: 120000 }, (t) => {
  const agents = { "screens-checker": { model: "haiku" }, researcher: { model: "haiku" } };
  const p = storyProject(t, { work: { profiles: { normal: { agents } } } });
  const key = (kind) => `work.profiles.normal.agents.${kind}.model`;
  const settings = path.join(trustDir(p.main), "settings.json");
  fs.mkdirSync(path.dirname(settings), { recursive: true });
  fs.writeFileSync(settings, JSON.stringify(Object.fromEntries(["screens-checker", "researcher"].map((kind) => [key(kind), { value: "haiku", at: new Date().toISOString(), by: "owner" }]))));
  assert.equal(loadConfig(p.main).work.profiles.normal.agents.researcher.model, "haiku", "the old config and clone settings read");

  const raw = JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8"));
  const repair = (config) => REPAIRS.filter((one) => one.config).reduce((next, step) => step.config(next, { root: p.main }), config);
  const once = repair(raw);
  assert.deepEqual(once.work.profiles.normal.agents, { researcher: { model: "haiku" } });
  assert.deepEqual(repair(structuredClone(once)), once);
  const clone = () => REPAIRS.filter((one) => one.state).map((step) => step.state(p.state)).filter(Boolean);
  clone();
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(settings, "utf8"))), [key("researcher")]);
  assert.deepEqual(clone(), [], "a second run changes nothing");
});

test("a saved autoLook answer is ignored, never unreadable, and the switch is not listed", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  seedState(trustDir(p.main), { autoLook: entry("on"), autoMerge: entry("on") });
  const run = cli(["switch"], p.wt);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /autoMerge: on/);
  assert.doesNotMatch(`${run.stdout}${run.stderr}`, /autoLook|unreadable|unknown switch/i);
});
