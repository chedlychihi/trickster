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

// a whole agents object saved as one setting
test("the repairs take a gone agent out of an agents entry saved as one object", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  const settings = path.join(trustDir(p.main), "settings.json");
  fs.mkdirSync(path.dirname(settings), { recursive: true });
  const at = new Date().toISOString(), key = "work.profiles.normal.agents";
  fs.writeFileSync(settings, JSON.stringify({ [key]: { value: { "screens-checker": { model: "haiku" }, researcher: { model: "haiku" } }, at, by: "owner" } }));
  REPAIRS.filter((one) => one.state).forEach((step) => step.state(p.state));
  assert.deepEqual(JSON.parse(fs.readFileSync(settings, "utf8"))[key].value, { researcher: { model: "haiku" } });
});

// `trickster set work.uxFindings.rounds 0` saves the leaf key
test("the rounds 0 notice reads a clone setting saved as the leaf key and as one object", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  const settings = path.join(trustDir(p.main), "settings.json");
  fs.mkdirSync(path.dirname(settings), { recursive: true });
  const step = require("../../scripts/lib/config-work").ROUNDS_ZERO, at = new Date().toISOString();
  const said = (key, value) => { fs.writeFileSync(settings, JSON.stringify({ [key]: { value, at, by: "owner" } })); require("../../scripts/lib/main-checkout").cloneSettings.forget(p.main); return step.state(p.main); };
  assert.match(said("work.profiles.normal.uxFindings.rounds", 0) || "", /uxReviewer/);
  assert.match(said("work.profiles.normal.uxFindings", { rounds: 0 }) || "", /uxReviewer/);
  assert.equal(said("work.profiles.normal.uxFindings.rounds", 1), null);
});

// #1493 value 8 (docs/specs/screens-get-simpler.md): the three dashboard keys are gone
test("a config with dashboard theme, wip and stageHints loads, even with values once refused; the repair removes each and names it, once", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  const file = path.join(p.main, "trickster.config.json");
  const raw = { ...JSON.parse(fs.readFileSync(file, "utf8")), dashboard: { theme: { bogus: "red;}" }, wip: { todo: 0, nowhere: 2 }, stageHints: { todo: "x".repeat(121) }, port: 4100 } };
  fs.writeFileSync(file, JSON.stringify(raw));
  assert.deepEqual(loadConfig(p.main).dashboard, { port: 4100 });
  const repairs = REPAIRS.filter((one) => one.config);
  const notices = repairs.map((step) => step.notice?.(raw)).filter(Boolean).join("; ");
  for (const key of ["theme", "wip", "stageHints"]) assert.match(notices, new RegExp(`removed dashboard\\.${key}\\b`), key);
  const repair = (config) => repairs.reduce((next, step) => step.config(next, { root: p.main }), config);
  const once = repair(raw);
  assert.deepEqual(once.dashboard, { port: 4100 });
  assert.deepEqual(repair(structuredClone(once)), once);
  assert.equal(repairs.map((step) => step.notice?.(once)).filter(Boolean).join("; "), "", "a second run names nothing");
});
