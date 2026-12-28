// Cache invalidation and age limits for the dashboard's shared inputs (#1412).
const { counted } = require("../helpers/git-count");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, placeAll, lib } = require("../helpers/dashboard-live");
const { writeText } = require("../../scripts/lib/artifacts");

test("a rebuild reuses its checked signature and notices a write during the build next time", { timeout: 120000 }, (t) => {
  const where = fixture(t, { bare: true });
  const file = where.store.factsFile;
  let built = 0, stats = 0;
  const cache = lib("dashboard", "state-cache.js").createStateCache({ root: where.main, gapMs: 0, build: () => {
    built += 1;
    if (built === 2) fs.appendFileSync(file, "\n");
    return { store: where.store };
  } });
  cache.get();
  fs.appendFileSync(file, "\n");
  const stat = fs.statSync;
  t.mock.method(fs, "statSync", (target, ...args) => { if (/facts\.jsonl$/.test(String(target))) stats += 1; return stat(target, ...args); });
  cache.get({ timer: true });
  assert.equal(stats, 1, "one signature before the rebuild");
  cache.get({ timer: true });
  assert.equal(built, 3, "the write during the build was not swallowed");
});

test("kept settings share the clone's config stamp, expire at 60 s and follow currentMode writes", { timeout: 120000 }, (t) => {
  const where = fixture(t, { bare: true });
  const mode = lib("lib", "workflow-mode.js");
  let at = Date.now();
  t.mock.method(Date, "now", () => at);
  const first = mode.keptSettings(where.main);
  assert.equal(counted(() => mode.keptSettings(where.wt)).starts.length, 0, "worktrees share this clone's settings");
  at += 60000;
  assert.notEqual(mode.keptSettings(where.main), first, "global settings are read again at the limit");
  where.git("config", "trickster.mode", "away");
  where.git("config", "trickster.awayUntil", new Date(at - 1000).toISOString());
  where.git("config", "trickster.awayStarted", new Date(at - 2000).toISOString());
  const away = mode.keptSettings(where.main);
  mode.currentMode(where.main, where.store.config, at, away);
  const ended = mode.keptSettings(where.main);
  assert.notEqual(ended, away, "currentMode's writes invalidate the saved stamp");
  assert.equal(ended.read("trickster.mode"), "");
});

test("Plan keeps its branch listing across fact changes, refreshes remote heads and expires at 60 s", { timeout: 120000 }, (t) => {
  const where = fixture(t, { bare: true });
  placeAll(where);
  const { readState } = lib("dashboard", "data.js"), { planData } = lib("dashboard", "status-band.js");
  let at = Date.now();
  t.mock.method(Date, "now", () => at);
  const listings = () => counted(() => planData(readState(where.main))).starts.filter((args) => args.includes("for-each-ref")).length;
  assert.equal(listings(), 1);
  fs.appendFileSync(where.store.factsFile, "\n");
  assert.equal(listings(), 0, "facts changed, heads did not");
  const remote = path.join(where.main, ".git", "refs", "remotes", "origin", "main");
  const head = where.git("rev-parse", "HEAD").trim();
  writeText(remote, `${head}\n`);
  assert.equal(listings(), 1, "a remote ref appeared without a plan file changing");
  at += 60000;
  assert.equal(listings(), 1, "the age limit covers refs without loose files");
});

test("Plan asked with a state older than a write does not keep its old data for the next state", { timeout: 120000 }, (t) => {
  const where = fixture(t, { bare: true });
  placeAll(where);
  const { readState } = lib("dashboard", "data.js"), { planData } = lib("dashboard", "status-band.js");
  const before = readState(where.main);
  const changed = where.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => ({ ...one, title: `Renamed ${one.id}` })) } }), { why: "fixture" });
  assert.equal(changed.status, 200, JSON.stringify(changed.error));
  planData(before);
  assert.match(JSON.stringify(planData(readState(where.main), { full: true })), /Renamed \d/);
});

test("asking whether a risky merge waits starts no git once the settings are kept", { timeout: 120000 }, (t) => {
  const where = fixture(t, { bare: true });
  const { seedState, entry, shipsGreen } = require("../helpers/switch");
  const { trustDir } = require("../../scripts/lib/main-checkout");
  seedState(trustDir(where.main), { autoMerge: entry("on"), riskyMerge: entry("on") });
  shipsGreen(where.store.dir, [1]);
  const { mergeNeedsUser } = lib("story", "needs-you.js");
  const facts = [{ story: "1", kind: "verdict", data: { verdict: "APPROVED" } }];
  const ask = () => mergeNeedsUser(where.store, { id: 1, route: { path: "risky" }, link: { pr: 1 } }, facts);
  assert.equal(ask(), false);
  assert.deepEqual(counted(ask).starts, []);
});

/** Auto merge on, stories 1 and 2 with a green ship, and the question for each */
function waiting(t) {
  const where = fixture(t, { bare: true });
  const { seedState, entry, shipsGreen } = require("../helpers/switch");
  const { trustDir } = require("../../scripts/lib/main-checkout");
  seedState(trustDir(where.main), { autoMerge: entry("on") });
  shipsGreen(where.store.dir, [1, 2]);
  const { mergeNeedsUser } = lib("story", "needs-you.js");
  const facts = [1, 2].map((id) => ({ story: String(id), kind: "verdict", data: { verdict: "APPROVED" } }));
  const ask = (id, more = []) => mergeNeedsUser(where.store, { id, link: { pr: id, branch: "main" } }, [...facts, ...more]);
  return { where, ask, log: path.join(where.store.dir, "runs.jsonl") };
}

test("two waiting merges read the run log once, and again only after it changed", { timeout: 120000 }, (t) => {
  const { ask, log } = waiting(t);
  const readFile = fs.readFileSync;
  let reads = 0;
  t.mock.method(fs, "readFileSync", (target, ...args) => { if (/runs\.jsonl$/.test(String(target))) reads += 1; return readFile(target, ...args); });
  assert.deepEqual([ask(1), ask(2)], [false, false]);
  assert.equal(reads, 1);
  const before = readFile(log, "utf8");
  writeText(log, before.replaceAll('"green"', '"nogo!"'));
  fs.utimesSync(log, new Date(), new Date(Date.now() + 5000));
  assert.equal(ask(1), true, "same size, newer file");
  writeText(log, `${before}{"kind":"ship","story":"1","sta`);
  assert.equal(ask(1), false, "a half-written last line is skipped");
  assert.ok(fs.existsSync(log), "a draw never moves the log aside");
  fs.rmSync(log);
  assert.equal(ask(1), true, "no log: no known ship");
});

test("a merge refused for a reason that is not the owner's still waits for the owner", { timeout: 120000 }, (t) => {
  const { where, ask } = waiting(t);
  const head = where.git("rev-parse", "main").trim();
  writeText(path.join(where.store.dir, "merge-state.json"), JSON.stringify({ starts: { 1: { head, pid: 0, pr: 1 } } }));
  assert.equal(ask(1), true);
});

test("a by-day risky hold starts again by itself once riskyMerge allows it (#1288)", { timeout: 120000 }, (t) => {
  const { where, ask } = waiting(t);
  const head = where.git("rev-parse", "main").trim();
  writeText(path.join(where.store.dir, "merge-state.json"), JSON.stringify({ starts: { 1: { head, pid: 0, pr: 1, held: "risky" } } }));
  assert.equal(ask(1), true, "riskyMerge off: it waits for the owner");
  const { seedState, entry } = require("../helpers/switch");
  const { trustDir } = require("../../scripts/lib/main-checkout");
  seedState(trustDir(where.main), { autoMerge: entry("on"), riskyMerge: entry("on") });
  assert.equal(ask(1), false, "the mark makes it risky, the switch now allows it");
});

test("a green ship from before the newest build does not count for that build", { timeout: 120000 }, (t) => {
  const { ask } = waiting(t);
  const built = (ts) => [{ story: "1", kind: "built", ts, data: {} }];
  assert.equal(ask(1, built(new Date(Date.now() - 60000).toISOString())), false);
  assert.equal(ask(1, built(new Date(Date.now() + 60000).toISOString())), true);
});
