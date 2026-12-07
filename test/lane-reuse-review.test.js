// #651 review regressions: forced lanes run, and saved keys describe only content actually checked.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, seed, check, count, put, read } = require("./helpers/lanes");
const { gitIn } = require("./helpers/project");
const { gating, laneOf } = require("./helpers/merge-gate");
const { savedGreen } = require("./helpers/saved-green");
const { loadConfig } = require("../scripts/lib/config");
const { sourceVersion } = require("../scripts/lib/source");
const { makePlan } = require("../scripts/lanes/plan");
const Status = require("../scripts/ship/status");
const { secured } = require("./helpers/secured"); // #677: a risky path is strict, it needs a security APPROVED
const T = { timeout: 240000 };
const say = (run) => `${run.stdout}${run.stderr}`;
const commit = (p, file, text) => {
  put(p.wt, file, text); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change");
  return gitIn(p.wt, "rev-parse", "HEAD").trim();
};
const entries = (p) => {
  const file = path.join(p.trust, "checks.json");
  const data = fs.existsSync(file) ? read(file) : {};
  return { ...data.greens, ...data.laneGreens };
};

test("an all-lane config change forces every available lane", T, (t) => {
  const p = fixture(t), config = loadConfig(p.wt);
  const plan = makePlan(config, ["trickster.config.json"], { configLanes: null });
  assert.deepEqual(plan.forced.sort(), config.lanes.map((lane) => lane.name).sort());
});

for (const [name, edit] of [["fallbackLane", (config) => { config.fallbackLane = "A"; }],
  ["runtime.docsMap", (config) => { config.runtime = { docsMap: { guide: "guide/" } }; }]])
  test(`check runs every lane after a ${name} config change`, T, (t) => {
    const p = fixture(t, { lanes: ["A", "B"].map((lane) => ({ name: lane, command: `node "${lane}.js"`, files: [`${lane}/**`], cache: true })) });
    seed(p);
    commit(p, "A/input.txt", "two"); commit(p, "B/input.txt", "two");
    const first = check(p); assert.equal(first.status, 0, say(first));
    const config = read(path.join(p.wt, "trickster.config.json")); edit(config);
    commit(p, "trickster.config.json", JSON.stringify(config));
    const done = check(p); assert.equal(done.status, 0, say(done));
    assert.deepEqual([count(p, "A"), count(p, "B")], [2, 2]);
  });

test("the gate runs every lane after an all-lane config change", T, (t) => {
  const p = gating(t);
  const parent = p.commit("A/input.txt", "two");
  savedGreen(p, parent, ["docs", "A", "B"]);
  const config = read(path.join(p.wt, "trickster.config.json")); config.fallbackLane = "A";
  p.commit("trickster.config.json", JSON.stringify(config)); secured(p, { sha: p.publish() });
  const done = p.merge(); assert.equal(done.status, 0, p.say(done));
  assert.deepEqual(p.ran().sort(), ["A", "B", "docs"]);
});

test("a non-version plugin manifest edit runs the fallback lane", T, (t) => {
  const p = fixture(t); seed(p);
  commit(p, ".claude-plugin/plugin.json", '{"version":"1.0.0"}');
  const first = check(p); assert.equal(first.status, 0, say(first));
  commit(p, ".claude-plugin/plugin.json", '{"version":"1.0.0","hooks":"hooks.json"}');
  const done = check(p); assert.equal(done.status, 0, say(done));
  assert.equal(count(p, "B"), 2);
});

test("a plugin manifest version string alone preserves its lane key", T, (t) => {
  const p = fixture(t);
  commit(p, ".claude-plugin/plugin.json", '{"version":"1.0.0"}');
  const lane = loadConfig(p.wt).lanes[0], before = Status.laneKey(lane, p.wt);
  put(p.wt, ".claude-plugin/plugin.json", '{"version":"1.0.1"}');
  assert.equal(Status.laneKey(lane, p.wt), before);
});

test("a behind gate never gives a diff-reused lane a key for an unrun manifest", T, (t) => {
  const p = gating(t);
  const parent = p.commit("A/input.txt", "two"); p.publish();
  const original = savedGreen(p, parent, ["A"]);
  p.onBase("package-lock.json", "{}");
  const done = p.merge(); assert.equal(done.status, 0, p.say(done));
  assert.deepEqual(p.ran(), [], "behindPlan still reuses A by its diff");
  const merged = Object.values(entries(p)).find((entry) => entry.sha !== parent);
  assert.ok(merged?.complete, "the merged sha retains its gate certificate");
  assert.ok(!merged.laneKeys?.A || merged.laneKeys.A === original.laneKeys.A);
  gitIn(p.wt, "merge", "-q", "--no-edit", "origin/main");
  const later = check(p, [], { env: p.env }); assert.equal(later.status, 0, say(later));
  assert.deepEqual(p.ran(), ["A"], "the new lock file has no content evidence for A");
});

test("source hashes a gitlink by its index id without reading its directory", T, (t) => {
  const p = fixture(t), first = gitIn(p.wt, "rev-parse", "HEAD").trim();
  fs.mkdirSync(path.join(p.wt, "module"));
  gitIn(p.wt, "update-index", "--add", "--cacheinfo", `160000,${first},module`);
  const before = sourceVersion(p.wt);
  put(p.wt, "module/ignored.txt", "unread gitlink contents");
  assert.equal(sourceVersion(p.wt).fingerprint, before.fingerprint);
  const second = gitIn(p.wt, "rev-parse", "HEAD~1").trim();
  gitIn(p.wt, "update-index", "--cacheinfo", `160000,${second},module`);
  assert.notEqual(sourceVersion(p.wt).fingerprint, before.fingerprint);
});

test("a red behind gate gives no new key to its diff-reused green lane", T, (t) => {
  const p = gating(t), parent = p.commit("A/input.txt", "two"); p.publish();
  const original = savedGreen(p, parent, ["A"]);
  p.onBase("package-lock.json", "{}"); p.onBase("B/input.txt", "BROKEN");
  const done = p.merge(); assert.equal(done.status, 1, p.say(done));
  assert.deepEqual(p.ran(), ["B"]);
  const partial = Object.values(entries(p)).find((entry) => entry.sha !== parent);
  assert.ok(partial?.lanes.includes("A"));
  assert.ok(!partial.laneKeys?.A || partial.laneKeys.A === original.laneKeys.A);
});

test("content changing in an already dirty check saves nothing and does not throw", T, (t) => {
  const p = fixture(t, { lanes: [{ name: "A", command: 'node "A.js"', files: ["A/**"], cache: false }], fallbackLane: "A" });
  seed(p);
  commit(p, "A.js", "require('node:fs').appendFileSync('A/input.txt', ' changed by lane');");
  put(p.wt, "A/input.txt", "already dirty");
  const done = check(p); assert.equal(done.status, 0, say(done));
  assert.deepEqual(Object.keys(entries(p)), []);
});

test("a check still refuses a clean tree made dirty while it runs", T, (t) => {
  const p = fixture(t, { lanes: [{ name: "A", command: 'node "A.js"', files: ["A/**"], cache: false }], fallbackLane: "A" });
  seed(p);
  commit(p, "A.js", "require('node:fs').appendFileSync('A/input.txt', ' changed by lane');");
  const done = check(p); assert.equal(done.status, 1, say(done));
  assert.match(say(done), /check source changed while running/);
  assert.deepEqual(Object.keys(entries(p)), []);
});

test("a changed gate worktree saves nothing and does not refuse the merge", T, (t) => {
  const command = 'node -e "require(\'node:fs\').writeFileSync(\'gate-output.txt\', \'generated\')"';
  const p = gating(t, { lanes: [laneOf("A", "A", ["A/**"]), { name: "B", command, files: ["B/**"] }], fallbackLane: "B" });
  p.commit("A/input.txt", "two"); p.commit("B/input.txt", "two"); p.publish();
  const done = p.merge(); assert.equal(done.status, 0, p.say(done));
  assert.match(p.say(done), /B: green/);
  assert.equal(p.merged(), true);
  assert.deepEqual(Object.keys(entries(p)), []);
});

test("a forced lane reuses a saved whole-sha certificate with identical full source at the gate", T, (t) => {
  const p = gating(t), sha = p.commit("uncovered.txt", "fallback must run");
  savedGreen(p, sha, ["B"]); p.publish();
  const done = p.merge(); assert.equal(done.status, 0, p.say(done));
  assert.deepEqual(p.ran(), []);
});

test("a forced lane reuses across a version-only tree change", T, (t) => {
  const p = fixture(t);
  const parent = commit(p, "package.json", '{"version":"1.0.0"}');
  savedGreen(p, parent, ["B"]);
  const sha = commit(p, "package.json", '{"version":"1.0.1"}');
  const config = loadConfig(p.wt);
  const found = Status.findGreens({ root: p.wt, trust: p.trust, config }, sha, config.lanes, { forced: ["B"] });
  assert.equal(found.has("B"), true);
});

test("a forced fallback lane reuses its stable green on a check retry", T, (t) => {
  const p = fixture(t); seed(p);
  commit(p, "uncovered.txt", "fallback must run once");
  const first = check(p); assert.equal(first.status, 0, say(first));
  const again = check(p); assert.equal(again.status, 0, say(again));
  assert.equal(count(p, "B"), 1);
});

test("a forced lane runs when full source changed outside its own files", T, (t) => {
  const p = fixture(t); seed(p);
  commit(p, "uncovered.txt", "first");
  const first = check(p); assert.equal(first.status, 0, say(first));
  commit(p, "uncovered.txt", "second");
  const again = check(p); assert.equal(again.status, 0, say(again));
  assert.equal(count(p, "B"), 2);
});

test("a forced lane cannot reuse keyed evidence without a full-source fingerprint", T, (t) => {
  const p = fixture(t), sha = commit(p, "uncovered.txt", "fallback must run");
  const entry = savedGreen(p, sha, ["B"]);
  delete entry.versionTree;
  put(p.trust, "checks.json", JSON.stringify({ ...entry, greens: { [sha]: entry } }));
  const found = Status.findGreens({ root: p.wt, trust: p.trust, config: loadConfig(p.wt) }, sha, loadConfig(p.wt).lanes, { forced: ["B"] });
  assert.equal(found.has("B"), false);
});

test("a forced lane never reuses by diff at a behind gate", T, (t) => {
  const p = gating(t), parent = p.commit("uncovered.txt", "fallback must run"); p.publish();
  savedGreen(p, parent, ["B"]);
  p.onBase("package-lock.json", "{}");
  const done = p.merge(); assert.equal(done.status, 0, p.say(done));
  assert.deepEqual(p.ran(), ["B"]);
});

test("status no longer exposes the unused savedShas helper", T, () => {
  assert.equal(Object.hasOwn(Status, "savedShas"), false);
});
