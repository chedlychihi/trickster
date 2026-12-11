// #870 (docs/specs/profile-proof.md, Test plan 6, 7, 8, 8b, 11; value 2): the merge reads exactly one proof. Fake gh and git
// (the fixtures of test/ci-route-merge.test.js and test/journeys/merge-train.test.js), the wait's clock faked in the CLI.
// The choice is the owner's own `trickster profile --proof` (the Allow tap is the proof); the config names no generated
// check in requiredChecks, so a local or train proof is accepted (value 3).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, templateSet } = require("../helpers/project");
const { hosted, refused, merged } = require("../helpers/ci-hosted");
const { train, say } = require("../helpers/merge-train");
const { both, run, NAMES } = require("../helpers/ci-clock");
const { secured } = require("../helpers/secured");
const tpls = templateSet(); // the git fixture built once per file, copied per test (#711)
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const [LINUX, WINDOWS] = NAMES;
const MOVE = path.join(ROOT, "test", "helpers", "move-base-lane.js");
const lane = (name, dir, files) => ({ name, command: `"${process.execPath}" "${MOVE}" ${name} ${dir}`, files });
const LANES = [lane("docs", "docs", ["docs/**", "*.md"]), lane("A", "A", ["A/**"]), lane("B", "B", ["B/**"])];
const ALL = ["A", "B", "docs"];
const proofs = (proof) => ({ quick: { proof }, standard: { proof }, strict: { proof } });
const LOCAL_GATE = { ci: "github", requiredChecks: ["lint"], ciWaitMinutes: 3, profiles: { default: "standard", ...proofs("local") } };
const config = { lanes: LANES, fallbackLane: "B" };

/** the owner's own `trickster profile ...`: it must succeed */
function choose(p, ...args) {
  const done = p.run("profile", args);
  assert.equal(done.status, 0, `profile ${args.join(" ")}: ${p.say(done)}`);
  return done;
}

test("6: under local a red CI run neither blocks nor is waited for; the merge is one local run of every lane", { timeout: 240000 }, (t) => {
  const p = hosted(t, { prGate: LOCAL_GATE, checks: both("fail"), config });
  choose(p, "--proof", "local");
  const done = p.merge();
  merged(p, done);
  assert.equal(p.waits(), 0, "no CI wait");
  assert.deepEqual(p.ran().sort(), ALL, "one full run: every lane once");
  assert.match(p.say(done), /· proof local ·/);
});

test("6: under ci a missing local run does not block: the required runs decide and no lane runs", { timeout: 240000 }, (t) => {
  const p = hosted(t, { checks: both(), config });
  choose(p, "--proof", "ci");
  const done = p.merge();
  merged(p, done);
  assert.deepEqual(p.ran(), [], "no local lane run");
  assert.match(p.say(done), /· proof ci ·/);
});

test("6: under ci a red required run still blocks (the one reader reads CI)", { timeout: 240000 }, (t) => {
  const p = hosted(t, { checks: [run(LINUX, "fail"), run(WINDOWS)], config });
  choose(p, "--proof", "ci");
  refused(p, p.merge(), /check \(ubuntu-latest\)/);
});

test("6: merge <pr> by hand refuses a PR whose proof is train, naming merge --train, and runs nothing", { timeout: 240000 }, (t) => {
  const p = hosted(t, { prGate: LOCAL_GATE, config });
  choose(p, "--proof", "train");
  refused(p, p.merge(), /merge --train/);
  assert.deepEqual(p.ran(), [], "no lane ran");
});

// --- 7: the merged fact -----------------------------------------------------------------------------------------------
/** the watcher's one tick over the fake gh, in this process, then the clone's `merged` facts (the watcher writes them, as it did #866's) */
function mergedFacts(p) {
  const { tick } = require("../../scripts/story/watcher");
  const result = tick(require("../../scripts/story/store").openStore(p.wt), { env: p.env, cwd: p.wt });
  assert.ok(!result.error, `watcher tick: ${result.error}`);
  return fs.readFileSync(path.join(p.state, "facts.jsonl"), "utf8").split("\n").filter(Boolean).map(JSON.parse).filter((fact) => fact.kind === "merged");
}

test("7: a PR under --proof local merges after one local full run, and its merged fact says proof local with the merge's sha", { timeout: 240000 }, (t) => {
  const p = hosted(t, { prGate: LOCAL_GATE, config });
  const added = p.run("story", ["add", "A change", "--kind", "chore", "--branch", "feature/x"], { cwd: p.main });
  assert.equal(added.status, 0, p.say(added));
  choose(p, "--proof", "local");
  merged(p, p.merge());
  assert.deepEqual(p.ran().sort(), ALL, "one run of every lane");
  const facts = mergedFacts(p);
  assert.equal(facts.length, 1, JSON.stringify(facts));
  assert.equal(facts[0].data.proof, "local");
  assert.match(facts[0].data.sha, /^[0-9a-f]{40}$/);
});

// --- 8: a moved base under local ---------------------------------------------------------------------------------------
test("8: under local a base that moves while the lanes run stops the merge: base moved during the wait", { timeout: 240000 }, (t) => {
  const p = hosted(t, { prGate: LOCAL_GATE, config, files: { "A/input.txt": "two", "move-base": "1" } });
  choose(p, "--proof", "local");
  refused(p, p.merge(), /base moved during the wait/);
  assert.ok(p.ran().length > 0, "the lanes ran first");
});

// --- 8b: forced strict is proof ci ---------------------------------------------------------------------------------------
const OTHER = "name: other\non: pull_request\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    steps: []\n";
// protection names only Windows: quick and standard (CI required: linux) may prove locally, strict (linux and windows) may not
const MIXED = { ci: "github", requiredChecks: [WINDOWS], ciWaitMinutes: 3, profiles: { default: "standard", quick: { proof: "local" }, standard: { proof: "local" } } };

test("8b: a local proof with a workflow edit in the diff is forced strict and proof ci: the CI wait runs", { timeout: 240000 }, (t) => {
  const p = hosted(t, { prGate: MIXED, config, files: { ".github/workflows/x.yml": OTHER }, checks: both("pending"), on: (n, tools) => { if (n === 2) tools.green(); } });
  secured(p);
  choose(p, "--proof", "local");
  const done = p.merge();
  merged(p, done);
  assert.match(p.say(done), /profile: strict \(forced: \.github\/workflows\/x\.yml\)[^\n]*· proof ci ·/);
  assert.equal(p.waits(), 2, "the required runs were waited for");
});

test("8b: and a red required run then blocks, as under any ci proof", { timeout: 240000 }, (t) => {
  const p = hosted(t, { prGate: MIXED, config, files: { ".github/workflows/x.yml": OTHER }, checks: [run(LINUX, "fail"), run(WINDOWS)] });
  secured(p);
  choose(p, "--proof", "local");
  refused(p, p.merge(), /check \(ubuntu-latest\)/);
});

// --- 11: the train -----------------------------------------------------------------------------------------------------
test("11: a train of two train PRs gates the group's tip once and each merged fact says proof train", { timeout: 300000 }, (t) => {
  const p = train(t, [{}, {}], { template: tpls });
  choose(p, "--proof", "train");
  const done = p.train();
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" });
  assert.equal(p.gates("A"), 1, "one tip run");
  assert.deepEqual(p.facts("merged").map((fact) => fact.data.proof), ["train", "train"]);
});

test("11: a train of one PR is accepted and its merged fact says proof train", { timeout: 300000 }, (t) => {
  const p = train(t, [{}], { template: tpls });
  choose(p, "--proof", "train");
  const done = p.train();
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.states(), { 1: "MERGED" });
  assert.deepEqual(p.facts("merged").map((fact) => fact.data.proof), ["train"]);
});

test("11: a mixed dev train: a ci member waits for CI on its Version commit, a train member does not (#870 review B2)", { timeout: 300000 }, (t) => {
  const { fastClock } = require("../helpers/ci-clock"), { savedPin, publicEnv, flowFiles } = require("../helpers/ci-flow");
  const p = train(t, [{}, {}], { dev: true, prGate: LOCAL_GATE, ...config, base: flowFiles(), template: tpls });
  savedPin(p.main); Object.assign(p.env, publicEnv());
  const lint = (bucket) => [run("lint", bucket)];
  fs.writeFileSync(`${p.file}.checks`, JSON.stringify({ 1: lint("pass"), 2: lint("pending") }));
  fastClock(p, () => fs.writeFileSync(`${process.env.FAKE_GH_FILE}.checks`, JSON.stringify({ 1: [], 2: [{ name: "lint", bucket: "pass", workflow: "trickster-ci", event: "pull_request", link: "https://github.com/acme/shop/actions/runs/1/job/2" }] })));
  choose(p, "--proof", "ci", "--story", "2");
  const done = p.train();
  assert.ok(p.waits() >= 1, `the ci member waited for CI on its Version commit: ${say(done)}`);
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" }, say(done));
});
