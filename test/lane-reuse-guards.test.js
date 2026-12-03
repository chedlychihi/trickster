// #651: saved evidence fails closed, config planning stays pure, and approval precedes reuse.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, seed, check, count, put } = require("./helpers/lanes");
const { gitIn } = require("./helpers/project");
const { gating } = require("./helpers/merge-gate");
const Status = require("../scripts/ship/status");
const { loadConfig } = require("../scripts/lib/config");
const { makePlan } = require("../scripts/lanes/plan");
const T = { timeout: 240000 };
const names = (plan) => plan.lanes.map((lane) => lane.name).sort();
const commit = (p, file, text) => {
  put(p.wt, file, text); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change");
  return gitIn(p.wt, "rev-parse", "HEAD").trim();
};

test("an old saved entry without a lane key reuses nothing, even on the same sha", T, (t) => {
  const p = fixture(t, { lanes: [{ name: "A", command: 'node "A.js"', files: ["A/**"], cache: false }], fallbackLane: "A" });
  seed(p);
  const sha = commit(p, "A/input.txt", "two");
  const entry = Status.save({ trust: p.trust }, sha, p.config.lanes, { root: p.wt });
  delete entry.laneKeys;
  put(p.trust, "checks.json", JSON.stringify({ ...entry, greens: { [sha]: entry } }));
  const done = check(p);
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  assert.equal(count(p, "A"), 1, "missing keys run the lane");
});

test("an unparsable base or head config selects every lane; makePlan takes names without reading git", T, (t) => {
  const p = fixture(t);
  const config = loadConfig(p.wt), file = "trickster.config.json";
  const select = (...args) => require("../scripts/lanes/unapproved").configChanges(...args);
  assert.deepEqual(names(makePlan(config, [file], { configLanes: ["A"] })), ["A"]);
  assert.deepEqual(names(makePlan(config, [file], { configLanes: null })), ["A", "B"]);
  commit(p, file, "{ broken head");
  assert.deepEqual(names(makePlan(config, [file], { configLanes: select(p.wt, "main", undefined, "HEAD") })), ["A", "B"]);
  gitIn(p.wt, "reset", "--hard", "main");
  put(p.main, file, "{ broken base"); p.git("add", "-A"); p.git("commit", "-qm", "broken base");
  gitIn(p.wt, "merge", "-q", "--no-edit", "main");
  commit(p, file, JSON.stringify(config));
  assert.deepEqual(names(makePlan(config, [file], { configLanes: select(p.wt, "main", config) })), ["A", "B"]);
  assert.deepEqual(names(makePlan(config, [file], { configLanes: select(p.wt, "missing", config) })), ["A", "B"]);
});

test("config allow list, lane extensions and empty plans select conservatively", T, (t) => {
  const p = fixture(t), config = loadConfig(p.wt), file = "trickster.config.json";
  const select = (next) => require("../scripts/lanes/unapproved").configChanges(p.wt, "main", next);
  const changed = structuredClone(config); changed.lanes[0].timeoutMinutes = 7;
  assert.deepEqual(select(changed), ["A"]);
  const allowed = structuredClone(config); allowed.prGate.status = "another status";
  assert.deepEqual(select(allowed), []);
  assert.deepEqual(names(makePlan(allowed, [file], { configLanes: [] })), ["B"], "empty plan runs fallback");
  for (const edit of [(next) => { next.env.pass = ["X"]; }, (next) => { next.unknownKey = true; },
    (next) => { next.fallbackLane = "A"; }, (next) => { next.prGate.localCheck = "node extra.js"; }]) {
    const next = structuredClone(config); edit(next); assert.equal(select(next), null, "unlisted changes select all");
  }
  const extension = structuredClone(config); extension.extensions.push({ kind: "lane", name: "C", command: "node C.js", files: ["C/**"] });
  assert.deepEqual(select(extension), ["C"]);
});

test("the merge gate refuses an unapproved lane even when its content has a saved green", T, (t) => {
  const p = gating(t);
  const sha = p.commit("A/input.txt", "two"); p.publish();
  Status.save({ trust: p.trust, config: loadConfig(p.wt) }, sha, loadConfig(p.wt).lanes.filter((lane) => lane.name === "A"), { root: p.wt });
  p.noApprovals();
  const done = p.merge();
  assert.equal(done.status, 1, p.say(done));
  assert.match(p.say(done), /unapproved/i);
  assert.deepEqual(p.ran(), []);
  assert.equal(p.merged(), false);
});

test("source hashes link targets without reading through them, and tracked env blobs without reading secrets", T, (t) => {
  const p = fixture(t);
  commit(p, "A/.env.test", "TOKEN=one");
  const { sourceVersion } = require("../scripts/lib/source");
  const before = sourceVersion(p.wt);
  put(p.wt, "A/.env.test", "TOKEN=two");
  const dirty = sourceVersion(p.wt);
  assert.equal(dirty.dirty, true, "a tracked env edit forbids reuse");
  assert.equal(dirty.fingerprint, before.fingerprint, "only the index blob, never working env bytes");
  gitIn(p.wt, "add", "A/.env.test");
  assert.notEqual(sourceVersion(p.wt).fingerprint, before.fingerprint);
  const link = path.join(p.wt, "A", "link");
  try { fs.symlinkSync("missing-target", link); } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) { t.diagnostic("symlink creation unavailable"); return; }
    throw error;
  }
  const linked = sourceVersion(p.wt);
  fs.unlinkSync(link); fs.symlinkSync("another-missing-target", link);
  assert.notEqual(sourceVersion(p.wt).fingerprint, linked.fingerprint);
  assert.equal(JSON.stringify(sourceVersion(p.wt)).includes("TOKEN="), false);
});
