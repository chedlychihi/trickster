// #673 Part A (docs/specs/required-ci-run.md), A7: the readers that do not merge sort checks by the same `kindOf`: ship's
// line (the BASE's list, never the branch's), the dashboard's `ciOf` and the needs-you `mergeable`. Test plan A-21, A-22,
// A-24, A-25. Interfaces these tests assume (the spec leaves them open): `report(result, required, { repo, list })` marks a
// non-required entry of any bucket "(not required)"; `ciOf(rollup, { list, repo })` and `mergeable(prs, { list, repo })`
// take the base's full list and "<owner>/<repo>" as a last argument; a rollup entry is a CheckRun
// { name, workflowName, detailsUrl, status, conclusion } or a StatusContext { context, state }.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { gating } = require("../helpers/merge-gate");
const { put, read } = require("../helpers/ship");
const { NAMES: [LINUX, WINDOWS], run: shipRun } = require("../helpers/ci-clock");
const { REPO, LINK, run, checksLib } = require("../helpers/ci-faked");

const slow = { timeout: 240000 };
const opts = { list: [LINUX], repo: REPO };
const check = (name, conclusion, extra = {}) => ({ __typename: "CheckRun", name, workflowName: "trickster-ci", detailsUrl: LINK, status: "COMPLETED", conclusion, ...extra });
const pr = (...rollup) => ({ number: 1, state: "OPEN", reviewDecision: "APPROVED", statusCheckRollup: rollup });
const ciOf = (...args) => require("../../scripts/dashboard/prs").ciOf(...args);
const mergeable = (...args) => require("../../scripts/story/needs-you").mergeable(...args);

function printed(fn) {
  const lines = [], log = console.log;
  console.log = (line) => lines.push(line);
  try { fn(); } finally { console.log = log; }
  return lines;
}

test("report: a non-required run of any bucket reads (not required), a required one does not; no list, no mark on a red one", () => {
  const result = { checks: [run(LINUX), run(WINDOWS, "fail")] };
  assert.deepEqual(printed(() => checksLib().report(result, [LINUX], opts)), [`PR check ${LINUX}: pass`, `PR check ${WINDOWS}: fail (not required)`]);
  assert.deepEqual(printed(() => checksLib().report(result, [LINUX])), [`PR check ${LINUX}: pass`, `PR check ${WINDOWS}: fail`], "guard");
});

test("A-22: a PR whose only red is the non-required run reads success and can be merged; a red other check keeps failure", () => {
  const red = [check(LINUX, "SUCCESS"), check(WINDOWS, "FAILURE")];
  assert.equal(ciOf(red, opts), "success");
  assert.equal(ciOf([check(LINUX, "SUCCESS"), check(WINDOWS, "", { status: "IN_PROGRESS" })], opts), "success", "pending, too");
  assert.equal(mergeable([pr(...red)], opts).length, 1);
  const lint = check("lint", "FAILURE", { workflowName: "other" });
  assert.equal(ciOf([...red, lint], opts), "failure", "guard");
  assert.equal(mergeable([pr(...red, lint)], opts).length, 0, "guard");
  assert.equal(ciOf([check(LINUX, "FAILURE"), check(WINDOWS, "SUCCESS")], opts), "failure", "the required one, guard");
});

test("A-25: without the list or the repository, or for a commit status named like a run, a red generated run stays failure (guard)", () => {
  const red = [check(LINUX, "SUCCESS"), check(WINDOWS, "FAILURE")];
  for (const options of [undefined, {}, { list: [LINUX] }, { repo: REPO }, { list: LINUX, repo: REPO }]) {
    assert.equal(ciOf(red, options), "failure", JSON.stringify(options));
    assert.equal(mergeable([pr(...red)], options).length, 0, JSON.stringify(options));
  }
  for (const status of [{ __typename: "StatusContext", context: WINDOWS, state: "FAILURE" }, { name: WINDOWS, state: "FAILURE" }]) {
    assert.equal(ciOf([check(LINUX, "SUCCESS"), status], opts), "failure", JSON.stringify(status));
    assert.equal(mergeable([pr(check(LINUX, "SUCCESS"), status)], opts).length, 0);
  }
});

test("ciOf: a queued run is pending; cancelled and timed out are failure, over a run in progress; no checks is none", () => {
  const entry = (conclusion, status = "COMPLETED") => ({ __typename: "CheckRun", name: "lane", status, conclusion });
  assert.equal(ciOf([entry("SUCCESS"), entry("", "QUEUED"), { __typename: "StatusContext", context: "trickster", state: "PENDING" }]), "pending");
  assert.equal(ciOf([entry("CANCELLED")]), "failure");
  assert.equal(ciOf([entry("", "IN_PROGRESS"), entry("TIMED_OUT")]), "failure");
  assert.equal(ciOf([entry("SUCCESS"), entry("SKIPPED"), entry("NEUTRAL")]), "success");
  assert.equal(ciOf([]), "none");
});

/** ship's line for PR #1 (acme/shop): the base requires Ubuntu, the branch's own config both runs */
function shipped(t, { unreadableBase = false } = {}) {
  const p = gating(t, { prGate: { ci: "github", requiredChecks: [LINUX] } });
  const file = path.join(p.wt, "trickster.config.json");
  const text = JSON.stringify({ ...read(file), prGate: { ...read(file).prGate, requiredChecks: unreadableBase ? [LINUX] : [LINUX, WINDOWS] } });
  if (unreadableBase) { // an install PR: the base has no config yet, the branch adds it
    gitIn(p.main, "rm", "-q", "trickster.config.json"); gitIn(p.main, "commit", "-qm", "no config"); gitIn(p.main, "push", "-q", "origin", "main");
    gitIn(p.wt, "fetch", "-q", "origin"); gitIn(p.wt, "merge", "-q", "origin/main");
  }
  p.commit("trickster.config.json", text);
  put(p.dir, "github.json.checks", JSON.stringify({ 1: [shipRun(LINUX), shipRun(WINDOWS, unreadableBase ? "pending" : "fail")] }));
  const result = p.run("ship", p.args);
  assert.equal(result.status, 0, p.say(result));
  return p.say(result);
}
test("A-21: ship's line is sorted by the base's list when the branch's config names another pick", slow, (t) => {
  const said = shipped(t);
  assert.ok(said.includes(`PR check ${WINDOWS}: fail (not required)`), said);
  assert.ok(said.includes(`PR check ${LINUX}: pass\n`), said);
});

test("A-24: ship with the base's list unreadable prints today's text, no (not required), and exits 0", slow, (t) => {
  const said = shipped(t, { unreadableBase: true });
  assert.ok(said.includes(`PR check ${WINDOWS}: pending\n`), said);
  assert.ok(!said.includes("(not required)"), said);
});
