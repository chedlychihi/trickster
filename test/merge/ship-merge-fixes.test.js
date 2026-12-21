// Fix round of story #82 after its real run (docs/specs/ship-merge.md): a new file's findings count from 0 in the
// merge gate's audit, and a pending required PR check never merges (#445: a non-required one is not waited for). Fixture: test/helpers/merge-gate.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gating } = require("../helpers/merge-gate");
const { put, read } = require("../helpers/ship");
const { secured } = require("../helpers/secured"); // #677 spec miss: a PR editing trickster.config.json is strict, it needs a security APPROVED

const DELAY = "await new Promise((done) => setTimeout(done, 100));\n"; // literal-delay finding (over 50 ms)
const ci = (name, bucket) => ({ name, state: bucket.toUpperCase(), bucket });

test("a PR adding a NEW test file with a literal delay is refused by the audit (absent on the base counts from 0)", (t) => {
  const p = gating(t);
  p.commit("test/realrun-delay.test.js", DELAY); p.publish();
  const run = p.merge();
  assert.equal(run.status, 1, p.say(run));
  assert.match(p.say(run), /test\/realrun-delay\.test\.js:literal-delay/);
  assert.equal(p.merged(), false); assert.equal(read(p.file)[0].state, "OPEN");
});

// #229 fix round: a head changing only the version files over its one parent reuses the lanes of the parent's saved green
// check (lane A here); a head that also changes another file, or a saved check of another sha, reuses nothing.
const { save } = require("../../scripts/ship/status");
const { gitIn } = require("../helpers/project");
/** PR #1: A/input.txt (lane A), a green check of A saved with its content (#651) before or after that commit (`early`), then a head changing the version files and `extra` */
function versionHead(t, extra = [], { early = false } = {}) {
  const p = gating(t);
  // #445 part 2a: version-only means the parent has the version files and only `version` changes in them
  for (const file of ["package.json", ".claude-plugin/plugin.json"]) put(p.wt, file, '{ "version": "0.1.2" }\n');
  const green = (sha) => save({ trust: p.trust }, sha, p.config.lanes.filter((lane) => lane.name === "A"), { root: p.wt });
  if (early) green(p.commit("B/notes.txt", "before A changed"));
  const parent = p.commit("A/input.txt", "two");
  if (!early) green(parent);
  for (const file of ["package.json", ".claude-plugin/plugin.json", ...extra]) put(p.wt, file, '{ "version": "0.1.3" }\n');
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "Version 0.1.3");
  p.publish();
  return p;
}

test("a head changing only the version files reuses its parent's green lane A; only B (the version files' lane) runs", (t) => {
  const p = versionHead(t);
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran(), ["B"]);
});

test("a head changing the version files and another file (a hand edit of lane A) reuses nothing: every lane runs", (t) => {
  const p = versionHead(t, ["A/other.txt"]);
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran().sort(), ["A", "B"]);
});

test("a saved green check with other content of lane A is never reused: every lane runs", (t) => {
  const p = versionHead(t, [], { early: true });
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran().sort(), ["A", "B"]);
});

test("a pending PR check refuses only when it is a required one; a pending non-required check or none required merges (#445)", (t) => {
  for (const [required, merges] of [[undefined, true], [["lint"], true], [["test"], false]]) {
    const p = gating(t, required ? { prGate: { requiredChecks: required } } : {});
    p.commit("A/input.txt", "two"); p.publish();
    put(p.dir, "github.json.checks", JSON.stringify({ 1: [ci("test", "pending"), ci("lint", "pass")] }));
    const run = p.merge();
    assert.equal(run.status, merges ? 0 : 1, `required ${JSON.stringify(required)}: ${p.say(run)}`);
    assert.equal(p.merged(), merges); assert.equal(read(p.file)[0].state, merges ? "MERGED" : "OPEN");
    if (!merges) assert.match(run.stderr, /pending/);
  }
});

// #311: the audit stays judged by the base's config, but credits the --test-timeout of a lane in the HEAD's config when
// that lane's exact command is approved in this clone and names the file literally; nothing else of the head config is read.
const { laneOf, lanesOf } = require("../helpers/merge-gate");
const { seed } = require("../helpers/lanes");
const { minimalConfig } = require("../helpers/project");
const BARE = "const test = require('node:test');\ntest('runs', () => {});\n"; // a test( call without its own timeout
const timed = () => laneOf("T", "test", ["test/**"]); // gate-lane ignores the --test-timeout argument
const withTimeout = (lane, tail = "") => ({ ...lane, command: `${lane.command} --test-timeout=60000${tail}` });
/** PR #1 adding test/new.test.js and, in its own config, lane T (--test-timeout, test/**, `tail` after the command);
 *  `approved`: T's command is approved */
function headLane(t, approved, tail = " test/new.test.js") {
  const p = gating(t);
  const lane = withTimeout(timed(), tail);
  p.commit("trickster.config.json", minimalConfig({ ...p.config, lanes: [...p.config.lanes, lane] }));
  p.commit("test/new.test.js", BARE); secured(p, { sha: p.publish() });
  seed(p, [...p.config.lanes.map((one) => one.command), ...(approved ? [lane.command] : [])]);
  return p;
}

test("a PR's new test file in its own approved --test-timeout lane is credited: the gate merges, no no-timeout", (t) => {
  const p = headLane(t, true);
  const run = p.merge();
  assert.doesNotMatch(p.say(run), /test\/new\.test\.js:no-timeout/);
  assert.equal(run.status, 0, p.say(run)); assert.equal(read(p.file)[0].state, "MERGED");
});

test("a PR's new test file in its own lane whose command is not approved earns no credit: red on no-timeout", (t) => {
  const p = headLane(t, false);
  const run = p.merge();
  assert.equal(run.status, 1, p.say(run));
  assert.match(p.say(run), /test\/new\.test\.js:no-timeout/);
  assert.equal(p.merged(), false);
});

test("abuse: an approved command copied into a head lane with wider globs credits only the files it names; npm run credits none", (t) => {
  const wide = headLane(t, true, " test/other.test.js"); // approved, files test/**, but test/new.test.js is not named
  const unnamed = wide.merge();
  assert.equal(unnamed.status, 1, wide.say(unnamed));
  assert.match(wide.say(unnamed), /test\/new\.test\.js:no-timeout/);
  assert.equal(wide.merged(), false);
  const npm = headLane(t, true, " test/new.test.js && npm run gate"); // the head's package.json scripts are never read
  const script = npm.merge();
  assert.equal(script.status, 1, npm.say(script));
  assert.match(npm.say(script), /test\/new\.test\.js:no-timeout/);
  assert.equal(npm.merged(), false);
});

test("guard: a head config cannot drop a base lane's timeout credit, nor change another gate key beside its approved lane", (t) => {
  const p = gating(t, { lanes: [...lanesOf(), withTimeout(timed())] }); // the base's own lane T credits test/**
  p.commit("trickster.config.json", minimalConfig({ ...p.config, lanes: lanesOf() })); // T dropped by the head
  p.commit("test/new.test.js", BARE); secured(p, { sha: p.publish() });
  const dropped = p.merge();
  assert.doesNotMatch(p.say(dropped), /no-timeout/, "the base's lane T still credits the file");
  assert.equal(dropped.status, 0, p.say(dropped));
  const q = headLane(t, true); // an approved head lane is read; its audit.longDocsExempt is not
  q.commit("trickster.config.json", minimalConfig({ ...JSON.parse(q.git("show", "feature/x:trickster.config.json")), audit: { longDocsExempt: ["docs/specs/long.md"] } }));
  q.commit("docs/specs/long.md", `${Array.from({ length: 801 }, (_, at) => `line ${at}`).join("\n")}\n`); secured(q, { sha: q.publish() });
  const exempt = q.merge();
  assert.equal(exempt.status, 1, q.say(exempt));
  assert.match(q.say(exempt), /docs\/specs\/long\.md: 801 lines, over the 800-line limit/);
  assert.equal(q.merged(), false);
});

// #375 (docs/specs/switch-part-a.md, Spec value 4): a PR behind the base is checked again only where the base touched
// it, on a temp merge of the base into its head; every other lane reuses the head's green check.
const lines6 = (first, fifth) => ["l0", "l1", "l2", "l3", "l4", "l5"].map((one, at) => (at === 0 ? first : at === 5 ? fifth : one)).join("\n");
/** PR #1 of `pr` files, its head's green check of `lanes` saved (as ship leaves it); then the base gets `base` files */
function behind(t, { pr, lanes, base, seed = {}, extra = {} }) {
  const p = gating(t, extra);
  for (const [file, text] of Object.entries(seed)) { p.commit(file, text, `base: ${file}`); p.git("merge", "-q", "--ff-only", "feature/x"); p.git("push", "-q", "origin", "main"); }
  for (const [file, text] of Object.entries(pr)) put(p.wt, file, text);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "PR change");
  save({ trust: p.trust }, p.publish(), p.config.lanes.filter((lane) => lanes.includes(lane.name)), { root: p.wt });
  for (const [file, text] of Object.entries(base)) put(p.main, file, text);
  p.git("add", "-A"); p.git("commit", "-qm", "base moved"); p.git("push", "-q", "origin", "main");
  return p;
}

test("behind the base: the base touching another lane's file re-runs only that lane, saying why; the PR's lane is reused", (t) => {
  const p = behind(t, { pr: { "A/pr.txt": "pr\n" }, lanes: ["A"], base: { "B/base.txt": "base\n" } });
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran(), ["B"]);
  assert.match(p.say(run), /base changed B\/base\.txt/);
  assert.equal(read(p.file)[0].state, "MERGED");
});

test("behind the base: the base touching a file the PR changed re-runs every PR lane, on the temp merge of base and head", (t) => {
  const p = behind(t, { seed: { "A/shared.txt": lines6("l0", "l5") }, pr: { "A/shared.txt": lines6("pr", "l5"), "A/pr.txt": "pr\n", "docs/guide.md": "# Guide\nfine\n" },
    lanes: ["A", "docs"], base: { "A/shared.txt": lines6("l0", "base"), "A/base.txt": "base\n" } });
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual([...p.ran()].sort(), ["A", "docs"]);
  const seen = p.logs().find((one) => one.lane === "A").seen;
  for (const file of ["pr.txt", "base.txt", "shared.txt"]) assert.ok(seen.includes(file), `lane A ran on the merge (head and base): ${seen}`);
  assert.match(p.say(run), /base changed A\/shared\.txt/);
});

test("behind the base (guard): a base change no lane of the PR covers reuses the head's green check: no lane runs", (t) => {
  const p = behind(t, { pr: { "A/pr.txt": "pr\n" }, lanes: ["A"], base: { "Z/notes.txt": "base\n" }, extra: { fallbackLane: undefined } });
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran(), []);
  assert.equal(read(p.file)[0].state, "MERGED");
});

test("behind the base: a conflict between the base and the head blocks the merge, naming the file; no lane runs", (t) => {
  const p = behind(t, { pr: { "A/input.txt": "from the PR\n" }, lanes: ["A"], base: { "A/input.txt": "from the base\n" } });
  const run = p.merge();
  assert.equal(run.status, 1, p.say(run));
  assert.match(p.say(run), /conflict/i);
  assert.match(p.say(run), /A\/input\.txt/);
  assert.equal(p.merged(), false); assert.equal(read(p.file)[0].state, "OPEN");
  assert.deepEqual(p.ran(), []);
});

// #389 (docs/specs/remote-refs.md): a tag named origin/main (on a commit that breaks lane A) never stands in for origin's
// main: the PR behind the base is gated on its temp merge with the branch (lane B re-runs for B/base.txt) and merges.
test("behind the base: a tag named origin/main is not the base: the temp merge uses origin's branch, the PR merges", (t) => {
  const p = behind(t, { pr: { "A/pr.txt": "pr\n" }, lanes: ["A"], base: { "B/base.txt": "base\n" } });
  p.git("checkout", "-q", "--detach", "HEAD~1");
  put(p.main, "A/evil.txt", "BROKEN\n"); p.git("add", "-A"); p.git("commit", "-qm", "the tag's commit");
  p.git("tag", "origin/main"); p.git("checkout", "-q", "main");
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran(), ["B"], "only the base's B/base.txt re-runs a lane");
  assert.equal(read(p.file)[0].state, "MERGED");
});

// #634: the gate lints the size of every changed file (lintFile): an oversize file refuses the merge, a 260-line one passes
const LINT = { lint: { maxLines: 260, specMarker: true } };
test("a PR changing a .js file past 260 lines is refused with the lintFile line; the merge does not happen", (t) => {
  const p = gating(t, LINT);
  p.commit("A/big.js", "// x\n".repeat(261)); p.publish();
  const run = p.merge();
  assert.equal(run.status, 1, p.say(run));
  assert.match(p.say(run), /A\/big\.js: 261 lines \(limit 260\)/);
  assert.equal(p.merged(), false);
});

test("a PR changing a .js file of exactly 260 lines is merged: the size lint lets it through", (t) => {
  const p = gating(t, LINT);
  p.commit("A/ok.js", "// x\n".repeat(260)); p.publish();
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.equal(p.merged(), true);
});

// #760 (docs/specs/lint-settings.md): the lint is the base config's choice, on both merge routes
const { hosted, refused, merged } = require("../helpers/ci-hosted");
const LONG = { "A/big.js": "// x\n".repeat(261), "docs/specs/a.md": "# A spec with no marker\n" };

test("a project with no lint settings merges a 261-line file and an unmarked spec (local gate)", (t) => {
  const p = gating(t);
  for (const [file, text] of Object.entries(LONG)) p.commit(file, text);
  p.publish();
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.equal(p.merged(), true);
});

test("merge on github: a project with no lint settings merges a 261-line file and an unmarked spec", { timeout: 240000 }, (t) => {
  const p = hosted(t, { files: LONG });
  merged(p, p.merge());
});

test("merge on github: with the lint on, a 261-line file and an unmarked spec are refused", { timeout: 240000 }, (t) => {
  const p = hosted(t, { files: LONG, config: LINT });
  const run = p.merge();
  refused(p, run, /A\/big\.js: 261 lines \(limit 260\)/);
  assert.match(p.say(run), /docs\/specs\/a\.md: missing marker/);
});
