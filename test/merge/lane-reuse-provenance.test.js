// #651: carried greens retain the full source they actually ran on, including check and both gate paths.
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture, seed, check, count, put } = require("../helpers/lanes");
const { gitIn } = require("../helpers/project");
const { gating } = require("../helpers/merge-gate");
const { savedGreen } = require("../helpers/saved-green");
const { loadConfig } = require("../../scripts/lib/config");
const Status = require("../../scripts/ship/status");

const context = (p) => ({ root: p.wt, trust: p.trust, config: loadConfig(p.wt) });
const forced = (p, sha, names) => {
  const ctx = context(p);
  return [...Status.findGreens(ctx, sha, ctx.config.lanes, { forced: names }).keys()].sort();
};
const commit = (p, file, text) => {
  put(p.wt, file, text); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change");
  return gitIn(p.wt, "rev-parse", "HEAD").trim();
};

test("save does not give a carried lane the current full-source stamp", { timeout: 240000 }, (t) => {
  const p = fixture(t), ctx = context(p), parent = gitIn(p.wt, "rev-parse", "HEAD").trim();
  Status.save(ctx, parent, ctx.config.lanes);
  const sha = commit(p, "A/input.txt", "two");
  Status.save(ctx, sha, ctx.config.lanes, { reusedFrom: { B: parent } });
  assert.deepEqual(forced(p, sha, ["A", "B"]), ["A"], "A ran here; B ran only on the parent source");
});

test("carrying legacy keyed evidence without a source stamp cannot create one", { timeout: 240000 }, (t) => {
  const p = fixture(t), ctx = context(p), parent = gitIn(p.wt, "rev-parse", "HEAD").trim();
  const { sha, tree, complete, at, lanes, laneKeys, fingerprints } = Status.save(ctx, parent, ctx.config.lanes);
  const legacy = { sha, tree, complete, at, lanes, laneKeys, fingerprints };
  put(p.trust, "checks.json", JSON.stringify({ ...legacy, greens: { [sha]: legacy } }));
  const head = commit(p, "A/input.txt", "two");
  Status.save(ctx, head, ctx.config.lanes, { reusedFrom: { B: parent } });
  assert.deepEqual(forced(p, head, ["A", "B"]), ["A"]);
});

test("check preserves a reused lane's source stamp while stamping the lane it runs", { timeout: 240000 }, (t) => {
  const p = fixture(t); seed(p);
  commit(p, "A/input.txt", "two"); commit(p, "B/input.txt", "two");
  const first = check(p); assert.equal(first.status, 0, `${first.stdout}${first.stderr}`);
  const sha = commit(p, "A/input.txt", "three");
  const next = check(p); assert.equal(next.status, 0, `${next.stdout}${next.stderr}`);
  assert.deepEqual([count(p, "A"), count(p, "B")], [2, 1]);
  assert.deepEqual(forced(p, sha, ["A", "B"]), ["A"]);
});

for (const behind of [false, true])
  test(`the ${behind ? "behind" : "not-behind"} gate preserves a diff-reused lane's original source stamp`, { timeout: 240000 }, (t) => {
    const p = gating(t), parent = p.commit("A/input.txt", "two");
    savedGreen(p, parent, ["A"]);
    if (behind) p.onBase("B/input.txt", "two");
    else p.commit("B/input.txt", "two");
    p.publish();
    const done = p.merge(); assert.equal(done.status, 0, p.say(done));
    assert.deepEqual(p.ran(), ["B"]);
    if (behind) gitIn(p.wt, "merge", "-q", "--no-edit", "origin/main");
    const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
    assert.deepEqual(forced(p, sha, ["A", "B"]), ["B"]);
  });
