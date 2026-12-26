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
