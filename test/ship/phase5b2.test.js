// Phase 5b part 2: the PR's remote checks (`gh pr checks --repo`) reported by ship and merge, the merge gate refusing a
// required check that is not green (`prGate.requiredChecks`, from the base's config), and the release run
// (`check --all` honours `releaseRunsAll`).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { fixture, seed, check, count } = require("../helpers/lanes");
const { shipping, put, read } = require("../helpers/ship");
const { validateConfig } = require("../../scripts/lib/config");

/** An open PR #1 of feature/x at HEAD with a green local status, and its remote checks */
function openPr(p, checks) {
  const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
  gitIn(p.dir, "--git-dir", p.remote, "update-ref", "refs/pull/1/head", sha); // GitHub's PR ref, which the merge gate fetches (the tests pushed HEAD)
  put(p.dir, "github.json", JSON.stringify([{ number: 1, state: "OPEN", title: "A change", body: fs.readFileSync(p.body, "utf8"),
    headRefName: "feature/x", headRefOid: sha, baseRefName: "main", url: "https://example.test/pr/1" }]));
  put(p.dir, "github.json.statuses", JSON.stringify({ [sha]: [{ context: "local checks", state: "success" }] }));
  if (checks) put(p.dir, "github.json.checks", JSON.stringify({ 1: checks }));
}
/** A base whose committed config requires `names` (the PR's own config cannot drop them) */
function requiring(t, names) {
  const p = shipping(t, { prGate: { requiredChecks: names } });
  p.commit("A/input.txt", "two"); p.push();
  return p;
}
const ci = (name, bucket) => ({ name, state: bucket === "pass" ? "SUCCESS" : bucket === "fail" ? "FAILURE" : "PENDING", bucket });

test("config: prGate.requiredChecks is an optional list of check names", () => {
  assert.deepEqual(validateConfig({ trickster: "1.0.0", prGate: { requiredChecks: ["ci/test"] } }), []);
  assert.match(validateConfig({ trickster: "1.0.0", prGate: { requiredChecks: "ci/test" } }).join(), /requiredChecks/);
  assert.match(validateConfig({ trickster: "1.0.0", prGate: { requiredChecks: [""] } }).join(), /requiredChecks\[0\]/);
});

test("merge reports the PR's checks; a red, pending or missing required check is refused, a green one merges", (t) => {
  const p = requiring(t, ["ci/test"]);
  const tries = [
    [[ci("ci/test", "fail"), ci("lint", "pass")], /ci\/test.*fail/],
    [[ci("ci/test", "pending")], /ci\/test.*pending/],
    [[ci("lint", "pass")], /ci\/test.*missing/],
  ];
  for (const [checks, says] of tries) {
    openPr(p, checks);
    const run = p.run("merge", ["1"]);
    assert.equal(run.status, 1, JSON.stringify(checks)); assert.match(run.stderr, says);
    assert.equal(read(p.file)[0].state, "OPEN");
  }
  // #445 (owner 03-12, "Any red blocks"): a red or cancelled check of any name refuses; before, a red non-required one merged
  for (const bucket of ["fail", "cancel"]) {
    openPr(p, [ci("ci/test", "pass"), ci("lint", bucket)]);
    const refused = p.run("merge", ["1"]);
    assert.equal(refused.status, 1, bucket); assert.match(refused.stderr, new RegExp(`lint ${bucket}`));
    assert.equal(read(p.file)[0].state, "OPEN");
  }
  openPr(p, [ci("ci/test", "pass"), ci("lint", "pass")]);
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /lint: pass/); assert.match(run.stdout, /ci\/test: pass/);
  const call = p.calls().find((args) => args[1] === "checks");
  assert.deepEqual(call.slice(0, 5), ["pr", "checks", "1", "--repo", p.repo]);
  assert.ok(p.allRepo(), JSON.stringify(p.calls()));
});

test("merge: a branch that drops requiredChecks from its own config is still gated by the base's", (t) => {
  const p = requiring(t, ["ci/test"]);
  put(p.wt, "trickster.config.json", JSON.stringify({ ...read(path.join(p.wt, "trickster.config.json")), prGate: {} }));
  p.commit("B/input.txt", "x"); p.push();
  openPr(p, [ci("ci/test", "fail")]);
  const run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /ci\/test/);
});

test("merge without required checks: a local proof reads no CI (#870); with one named, unreadable checks refuse because any red must block", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two"); p.push();
  openPr(p);
  let run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, run.stderr); assert.doesNotMatch(run.stdout, /PR checks/);
  const q = requiring(t, ["ci/test"]);
  openPr(q); put(q.dir, "github.json.checks", "not json");
  run = q.run("merge", ["1"]);
  assert.equal(run.status, 1, run.stdout); assert.match(run.stderr, /PR checks not read/);
  assert.equal(read(q.file)[0].state, "OPEN");
});

test("required checks that cannot be read refuse the merge", (t) => {
  const p = requiring(t, ["ci/test"]);
  openPr(p); put(p.dir, "github.json.checks", "not json");
  const run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /PR checks/);
});

test("ship reports the new PR's checks", (t) => {
  const p = shipping(t); p.commit("A/input.txt", "two");
  put(p.dir, "github.json.checks", JSON.stringify({ 1: [ci("ci/test", "pending")] }));
  const run = p.run("ship", p.args);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /ci\/test: pending/);
});

test("release run: check --all runs every lane without cache; releaseRunsAll false lets a cached green lane skip", (t) => {
  const p = fixture(t); seed(p);
  for (let n = 0; n < 2; n += 1) assert.equal(check(p, ["--all"]).status, 0);
  assert.equal(count(p, "A"), 2); assert.equal(count(p, "B"), 2);
  const q = fixture(t, { releaseRunsAll: false }); seed(q);
  let run = check(q, ["--all"]);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /A: green/); assert.match(run.stdout, /B: green/);
  run = check(q, ["--all"]);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /A: skipped cached/); assert.match(run.stdout, /B: skipped cached/);
  assert.equal(count(q, "A"), 1); assert.equal(count(q, "B"), 1);
});

// ---------- #445 value 13 (docs/specs/ci-route-reuse.md): merge waits only on required checks.
// Choices of these tests (the spec leaves the names): `refusal(result, required, { anyRed })`; `report(result, required)`
// prints "PR check <name>: pending (not required)"; `settled(ctx, repo, number, required, { now, sleep })` is exported by
// scripts/ship/dev-release.js and ends at 30 min of its clock.
const { refusal, report } = require("../../scripts/ship/pr-checks");
const entry = (name, bucket) => ({ name, bucket });

test("refusal: a pending non-required check does not refuse while the required one is green", () => {
  assert.equal(refusal({ checks: [entry("ci/test", "pass"), entry("lint", "pending")] }, ["ci/test"]), null);
});

test("refusal: no required checks and a pending check is no refusal (the local gate decides)", () => {
  assert.equal(refusal({ checks: [entry("lint", "pending")] }, []), null);
});

test("refusal: a pending required check refuses 'not done', naming it", () => {
  const says = refusal({ checks: [entry("ci/test", "pending"), entry("lint", "pass")] }, ["ci/test"]);
  assert.match(says, /not done/); assert.match(says, /ci\/test/);
});

test("refusal: one pending entry among passing entries of a required name refuses (every entry is read)", () => {
  assert.match(refusal({ checks: [entry("ci/test", "pass"), entry("ci/test", "pending")] }, ["ci/test"]) || "", /ci\/test/);
  assert.match(refusal({ checks: [entry("ci/test", "pending"), entry("ci/test", "pass")] }, ["ci/test"]) || "", /ci\/test/);
});

test("refusal: a spoof entry that passes under a required name never hides the real one failing", () => {
  assert.match(refusal({ checks: [entry("ci/test", "pass"), entry("ci/test", "fail")] }, ["ci/test"]) || "", /ci\/test/);
});

test("refusal: a required check never reported is missing, never green", () => {
  assert.match(refusal({ checks: [entry("lint", "pass")] }, ["ci/test"]) || "", /ci\/test.*missing/);
});

test("refusal: anyRed refuses a red or cancelled check of any name; without it a red non-required one does not", () => {
  const checks = [entry("ci/test", "pass"), entry("lint", "fail")];
  assert.equal(refusal({ checks }, ["ci/test"]), null);
  assert.match(refusal({ checks }, ["ci/test"], { anyRed: true }) || "", /lint/);
  assert.match(refusal({ checks: [entry("ci/test", "pass"), entry("docs", "cancel")] }, ["ci/test"], { anyRed: true }) || "", /docs/);
});

test("refusal: with anyRed a pending required check still refuses 'not done' and a pending non-required one does not", () => {
  assert.match(refusal({ checks: [entry("ci/test", "pending")] }, ["ci/test"], { anyRed: true }) || "", /not done/);
  assert.equal(refusal({ checks: [entry("ci/test", "pass"), entry("lint", "pending")] }, ["ci/test"], { anyRed: true }), null);
});

test("report: a pending check outside the required list says '(not required)'; a required one does not", () => {
  const lines = [], log = console.log;
  console.log = (line) => lines.push(line);
  try { report({ checks: [entry("ci/test", "pending"), entry("lint", "pending")] }, ["ci/test"]); } finally { console.log = log; }
  assert.ok(lines.includes("PR check lint: pending (not required)"), lines.join("\n"));
  assert.ok(lines.includes("PR check ci/test: pending"), lines.join("\n"));
});

test("merge: a pending non-required check does not refuse while the required one is green", (t) => {
  const p = requiring(t, ["ci/test"]);
  openPr(p, [ci("ci/test", "pass"), ci("lint", "pending")]);
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, run.stderr); assert.match(run.stdout, /PR check lint: pending \(not required\)/);
  assert.equal(read(p.file)[0].state, "MERGED");
});

test("merge: one pending entry beside a passing one of the same required name refuses", (t) => {
  const p = requiring(t, ["ci/test"]);
  openPr(p, [ci("ci/test", "pass"), ci("ci/test", "pending")]);
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, run.stdout); assert.match(run.stderr, /ci\/test/);
  assert.equal(read(p.file)[0].state, "OPEN");
});

/** fake gh in this process (readChecks runs it): PR #1 and its checks file; `set` rewrites the checks */
function fakeChecks(t, first) {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "trk settled é "));
  const saved = { gh: process.env.TRICKSTER_GH, file: process.env.FAKE_GH_FILE };
  process.env.TRICKSTER_GH = path.join(__dirname, "..", "helpers", "fake-gh.js"); process.env.FAKE_GH_FILE = path.join(dir, "github.json");
  t.after(() => {
    for (const [key, value] of [["TRICKSTER_GH", saved.gh], ["FAKE_GH_FILE", saved.file]]) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });
  fs.writeFileSync(process.env.FAKE_GH_FILE, JSON.stringify([{ number: 1, state: "OPEN", headRefName: "feature/x", headRefOid: "a".repeat(40), baseRefName: "main" }]));
  const set = (checks) => fs.writeFileSync(`${process.env.FAKE_GH_FILE}.checks`, JSON.stringify({ 1: checks }));
  set(first);
  let at = 0; const sleeps = [];
  return { ctx: { root: dir }, set, sleeps, clock: { now: () => at, sleep: async (ms) => { at += ms; sleeps.push(ms); } } };
}
const dev = () => require("../../scripts/ship/dev-release");

test("settled: returns at once when every required name is done, though a non-required check is pending", { timeout: 60000 }, async (t) => {
  const f = fakeChecks(t, [ci("ci/test", "pass"), ci("lint", "pending")]);
  const result = await dev().settled(f.ctx, "o/r", 1, ["ci/test"], f.clock);
  assert.equal(f.sleeps.length, 0, "no wait");
  assert.deepEqual(result.checks.map((one) => one.name).sort(), ["ci/test", "lint"]);
});

test("settled: waits for a pending required check and returns once it is done, the non-required one still pending", { timeout: 60000 }, async (t) => {
  const f = fakeChecks(t, [ci("ci/test", "pending"), ci("lint", "pending")]);
  const clock = { ...f.clock, sleep: async (ms) => { await f.clock.sleep(ms); if (f.sleeps.length === 2) f.set([ci("ci/test", "pass"), ci("lint", "pending")]); } };
  const result = await dev().settled(f.ctx, "o/r", 1, ["ci/test"], clock);
  assert.equal(f.sleeps.length, 2);
  assert.equal(result.checks.find((one) => one.name === "ci/test").bucket, "pass");
});

test("settled: a required name not reported yet is waited for; no pending check of another name is", { timeout: 60000 }, async (t) => {
  const f = fakeChecks(t, [ci("lint", "pass")]);
  const clock = { ...f.clock, sleep: async (ms) => { await f.clock.sleep(ms); f.set([ci("lint", "pass"), ci("ci/test", "pass")]); } };
  const result = await dev().settled(f.ctx, "o/r", 1, ["ci/test"], clock);
  assert.equal(f.sleeps.length, 1);
  assert.ok(result.checks.some((one) => one.name === "ci/test"));
});

test("settled: a required check that stays pending ends at 30 min of the clock with the pending read", { timeout: 60000 }, async (t) => {
  const f = fakeChecks(t, [ci("ci/test", "pending")]);
  const result = await dev().settled(f.ctx, "o/r", 1, ["ci/test"], f.clock);
  assert.ok(f.sleeps.length > 0 && f.sleeps.reduce((sum, ms) => sum + ms, 0) >= 30 * 60000, `${f.sleeps.length} sleeps`);
  assert.equal(result.checks[0].bucket, "pending");
});
