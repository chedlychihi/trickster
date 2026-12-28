// #651: saved evidence fails closed, config planning stays pure, and approval precedes reuse.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, seed, check, count, put } = require("../helpers/lanes");
const { gitIn } = require("../helpers/project");
const { gating } = require("../helpers/merge-gate");
const Status = require("../../scripts/ship/status");
const { loadConfig } = require("../../scripts/lib/config");
const { makePlan } = require("../../scripts/lanes/plan");
const T = { timeout: 240000 };
const names = (plan) => plan.lanes.map((lane) => lane.name).sort();
const configFile = "trickster.config.json";
const select = (...args) => require("../../scripts/lanes/unapproved").configChanges(...args);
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

test("makePlan selects supplied config names without reading git", T, () => {
  const config = { lanes: [{ name: "A", files: [] }, { name: "B", files: [] }] };
  assert.deepEqual(names(makePlan(config, [configFile], { configLanes: ["A"] })), ["A"]);
});

test("an unparsable head config selects every lane", T, (t) => {
  const p = fixture(t), config = loadConfig(p.wt);
  commit(p, configFile, "{ broken head");
  assert.deepEqual(names(makePlan(config, [configFile], { configLanes: select(p.wt, "main", undefined, "HEAD") })), ["A", "B"]);
});

test("an unparsable base config selects every lane", T, (t) => {
  const p = fixture(t), config = loadConfig(p.wt);
  put(p.main, configFile, "{ broken base"); p.git("add", "-A"); p.git("commit", "-qm", "broken base");
  gitIn(p.wt, "merge", "-q", "--no-edit", "main");
  commit(p, configFile, JSON.stringify(config));
  assert.deepEqual(names(makePlan(config, [configFile], { configLanes: select(p.wt, "main", config) })), ["A", "B"]);
});

test("a missing merge base selects every lane", T, (t) => {
  const p = fixture(t), config = loadConfig(p.wt);
  assert.deepEqual(names(makePlan(config, [configFile], { configLanes: select(p.wt, "missing", config) })), ["A", "B"]);
});

test("a changed lane entry selects that lane", T, (t) => {
  const p = fixture(t), config = loadConfig(p.wt);
  const changed = structuredClone(config); changed.lanes[0].timeoutMinutes = 7;
  assert.deepEqual(select(p.wt, "main", changed), ["A"]);
});

test("an allow-listed config key selects no lane", T, (t) => {
  const p = fixture(t), config = loadConfig(p.wt);
  const allowed = structuredClone(config); allowed.prGate.status = "another status";
  assert.deepEqual(select(p.wt, "main", allowed), []);
});

test("an empty config plan forces the fallback lane", T, (t) => {
  const p = fixture(t), plan = makePlan(loadConfig(p.wt), [configFile], { configLanes: [] });
  assert.deepEqual(names(plan), ["B"]);
  assert.deepEqual(plan.forced, ["B"]);
});

for (const [name, edit] of [["env.pass", (next) => { next.env.pass = ["X"]; }],
  ["unknown key", (next) => { next.unknownKey = true; }], ["fallbackLane", (next) => { next.fallbackLane = "A"; }],
  ["localCheck", (next) => { next.prGate.localCheck = "node extra.js"; }]])
  test(`an unlisted ${name} config change selects every lane`, T, (t) => {
    const p = fixture(t), next = loadConfig(p.wt);
    edit(next);
    assert.equal(select(p.wt, "main", next), null);
  });

test("a new lane extension selects that lane", T, (t) => {
  const p = fixture(t), config = loadConfig(p.wt);
  const extension = structuredClone(config); extension.extensions.push({ kind: "lane", name: "C", command: "node C.js", files: ["C/**"] });
  assert.deepEqual(select(p.wt, "main", extension), ["C"]);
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

const { sourceVersion } = require("../../scripts/lib/source");
test("a tracked env edit forbids reuse", T, (t) => {
  const p = fixture(t);
  commit(p, "A/.env.test", "TOKEN=one");
  put(p.wt, "A/.env.test", "TOKEN=two");
  assert.equal(sourceVersion(p.wt).dirty, true);
});

test("env working bytes do not affect the source fingerprint", T, (t) => {
  const p = fixture(t);
  commit(p, "A/.env.test", "TOKEN=one");
  const before = sourceVersion(p.wt);
  put(p.wt, "A/.env.test", "TOKEN=two");
  assert.equal(sourceVersion(p.wt).fingerprint, before.fingerprint);
});

test("an env index blob change changes the source fingerprint", T, (t) => {
  const p = fixture(t);
  commit(p, "A/.env.test", "TOKEN=one");
  const before = sourceVersion(p.wt);
  put(p.wt, "A/.env.test", "TOKEN=two");
  gitIn(p.wt, "add", "A/.env.test");
  assert.notEqual(sourceVersion(p.wt).fingerprint, before.fingerprint);
});

test("source output contains no env secret bytes", T, (t) => {
  const p = fixture(t);
  commit(p, "A/.env.test", "TOKEN=one");
  assert.equal(JSON.stringify(sourceVersion(p.wt)).includes("TOKEN="), false);
});

test("source hashes link targets without reading through them", T, (t) => {
  const p = fixture(t);
  const link = path.join(p.wt, "A", "link");
  try { fs.symlinkSync("missing-target", link); } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) { t.skip("symlink creation unavailable"); return; }
    throw error;
  }
  const linked = sourceVersion(p.wt);
  fs.unlinkSync(link); fs.symlinkSync("another-missing-target", link);
  assert.notEqual(sourceVersion(p.wt).fingerprint, linked.fingerprint);
});

test("source counts an untracked nested repository by folder name without reading its contents", T, (t) => {
  const p = fixture(t), before = sourceVersion(p.wt);
  const nested = path.join(p.wt, "inner");
  fs.mkdirSync(nested);
  gitIn(nested, "init", "-q");
  put(nested, "input.txt", "one");
  gitIn(nested, "add", "-A");
  gitIn(nested, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", "commit", "-qm", "nested");
  const added = sourceVersion(p.wt);
  assert.notEqual(added.fingerprint, before.fingerprint);
  assert.equal(added.dirty, true);
  put(nested, "input.txt", "two");
  assert.equal(sourceVersion(p.wt).fingerprint, added.fingerprint);
  fs.renameSync(nested, path.join(p.wt, "renamed"));
  assert.notEqual(sourceVersion(p.wt).fingerprint, added.fingerprint);
});

// #737 (spec fallback-lane-reuse): the GitHub fallback's local gate reads and saves greens as the local route does
const { hosted, refused, merged } = require("../helpers/ci-hosted");
const { run: ciRun, both } = require("../helpers/ci-clock");
const { savedGreen } = require("../helpers/saved-green");
const { secured } = require("../helpers/secured"); // #677: a risky path is strict, it needs a security APPROVED
const FLOW = "name: other\non: pull_request\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    steps: []\n";
const fallback = (t, files = {}, config = {}) => { const p = hosted(t, { config, files: { ".github/workflows/x.yml": FLOW, ...files }, checks: [...both(), ciRun("lint", "pending", { workflow: "other" })] }); secured(p); return p; };
const greens = (p) => fs.existsSync(path.join(p.trust, "checks.json")) ? fs.readFileSync(path.join(p.trust, "checks.json"), "utf8") : "";

test("fallback: a lane with a saved green of the same content is reused, not run", T, (t) => {
  const p = fallback(t, { "A/input.txt": "two" });
  savedGreen(p, p.sha, ["A"]);
  merged(p, p.merge());
  assert.deepEqual(p.ran(), ["B"], "A holds a green; only the fallback lane B (forced, no lane file changed) runs");
});

test("fallback: a reused green still lets the audit and the lint refuse", T, async (t) => {
  const cases = { audit: [{ "test/slow.test.js": "setTimeout(() => {}, 500);\n" }, /literal-delay/],
    lint: [{ "A/big.js": "x\n".repeat(261) }, /A\/big\.js: 261 lines/] };
  for (const [name, [files, line]] of Object.entries(cases)) await t.test(name, T, (t) => {
    const p = fallback(t, { "A/input.txt": "two", ...files }, { lint: { maxLines: 260 } }); // #760: the lint is off by default
    savedGreen(p, p.sha, ["A"]);
    refused(p, p.merge(), line);
    assert.deepEqual(p.ran(), ["B"], "A was reused; the forced fallback lane B ran");
  });
});

test("fallback: a lane with changed files runs, the lane with a saved green is reused", T, (t) => {
  const p = fallback(t, { "A/input.txt": "two", "docs/guide.md": "# Guide\n" });
  savedGreen(p, p.sha, ["docs"]);
  merged(p, p.merge());
  assert.deepEqual(p.ran().sort(), ["A", "B"], "docs reused; B is the forced fallback lane");
});

test("fallback: a PR behind the base re-runs the base's overlap and reuses the rest", T, (t) => {
  const p = fallback(t, { "A/input.txt": "two" });
  savedGreen(p, p.sha, ["A"]);
  p.onBase("docs/other.md", "moved on the base"); assert.equal(p.run("story", ["set", "1", "--pr", "1"], { cwd: p.main }).status, 0); // #1512: a fork's PR is its story's by number only
  put(p.dir, "github.json", JSON.stringify(JSON.parse(fs.readFileSync(p.file, "utf8")).map((pr) => ({ ...pr, isCrossRepository: true })))); // #756 value 4: a fork's PR still runs behind; own branches are brought up (merge-pipeline)
  refused(p, p.merge(), /base moved during the wait/); // the gate ran its lanes, then CI must run again on the PR with the moved base (#870 B1)
  assert.deepEqual(p.ran().sort(), ["B", "docs"], "A reused by its diff; docs is the base overlap; B is forced");
});

test("fallback guard: a revoked approval refuses even a lane with a saved green", T, (t) => {
  const p = fallback(t, { "A/input.txt": "two" });
  savedGreen(p, p.sha, ["A"]); p.noApprovals();
  refused(p, p.merge(), /unapproved/i);
  assert.deepEqual(p.ran(), []);
});

test("fallback guard: a PR that touches no lane file runs the forced fallback lane despite a saved green of other content", T, (t) => {
  const p = fallback(t);
  gitIn(p.wt, "checkout", "-q", "--detach", p.sha);
  const other = commit(p, "elsewhere.txt", "other content"); // another tree: the forced lane has no green of this one
  gitIn(p.wt, "checkout", "-q", "-");
  savedGreen(p, other, ["A", "B", "docs"]);
  merged(p, p.merge());
  assert.deepEqual(p.ran(), ["B"], "the fallback lane runs again, forced; the others are not planned");
});

test("fallback guard: a forced fallback lane is reused from a green of the identical tree, as on the local route", T, (t) => {
  const p = fallback(t);
  savedGreen(p, p.sha, ["A", "B", "docs"]);
  merged(p, p.merge());
  assert.deepEqual(p.ran(), [], "checks.md: a forced lane runs unless a green of the identical tree exists");
});

test("fallback guard: a red lane is refused, runs again next time and keeps no green", T, (t) => {
  const p = fallback(t, { "A/input.txt": "BROKEN" });
  refused(p, p.merge(), /lane A failed/);
  assert.doesNotMatch(greens(p), new RegExp(p.sha));
  refused(p, p.merge(), /lane A failed/);
  assert.deepEqual(p.ran(), ["A", "A"]);
});

test("fallback guard: a saved green with a wrong lane key is not reused", T, (t) => {
  const p = fallback(t, { "A/input.txt": "two" });
  savedGreen(p, p.sha, ["A"]);
  const file = path.join(p.trust, "checks.json");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/("A":\s*")[0-9a-f]{64}/g, `$1${"0".repeat(64)}`));
  merged(p, p.merge());
  assert.deepEqual(p.ran().sort(), ["A", "B"]);
});

test("fallback guard: a workflow edit outside a lane's files runs that lane again", T, (t) => {
  const p = fallback(t, { "A/input.txt": "two" });
  savedGreen(p, p.sha, ["A"]);
  p.commit(".github/workflows/x.yml", `${FLOW}# edited\n`); secured(p, { sha: p.open() });
  merged(p, p.merge());
  assert.deepEqual(p.ran().sort(), ["A", "B"], "lane tests read .github/**: its edit changes every lane key");
});

test("a lane key changes with an edit to trickster.config.json or a workflow, not with an unrelated file", T, (t) => {
  const { fingerprint } = require("../../scripts/lanes/cache");
  const p = fixture(t), lane = p.config.lanes[0], key = () => fingerprint(p.wt, lane);
  const seen = [key()], config = fs.readFileSync(path.join(p.wt, configFile), "utf8");
  for (const [file, text] of [["unrelated.txt", "x"], [configFile, `${config}\n`], [".github/workflows/y.yml", "name: y\n"]]) { commit(p, file, text); seen.push(key()); }
  assert.deepEqual(seen.slice(1).map((k, i) => k !== seen[i]), [false, true, true]);
});
