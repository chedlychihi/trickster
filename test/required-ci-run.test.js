// #673 Part A (docs/specs/required-ci-run.md): the one required CI run is the base's pick (prGate.requiredChecks); a run
// of the generated trickster-ci matrix that is not in the base's list never blocks. In-process rows: Test plan A-1,
// A-4 to A-6, A-9 to A-14, A-23 (names), A-28; the CLI journeys are in test/required-ci-run-merge.test.js.
// Interfaces these tests assume (the spec leaves them open): `kindOf(entry, list, repo)` from scripts/lib/config-ci.js
// returns "required" | "non-required" | "other"; `refusal(result, required, { anyRed, parentGreen, github, repo, list })`;
// `waitChecks(ctx, repo, pr, required, { minutes, now, sleep, list })` (its repo is the positional one).
const test = require("node:test");
const assert = require("node:assert/strict");
const { validateConfig } = require("../scripts/lib/config");
const { faked, NAMES, REPO, LINK, run, both, literal, checksLib } = require("./helpers/ci-faked");

const [LINUX, WINDOWS] = NAMES;
const errorsOf = (prGate) => validateConfig({ trickster: "1.0.0", prGate }).join("\n");
const slow = { timeout: 60000 };
const kindOf = (...args) => require("../scripts/lib/config-ci").kindOf(...args);
/** the verdict for the checks as a github merge reads them: `list` is the base's list, `required` what requiredFor leaves */
const verdict = (checks, list = [LINUX], extra = {}) => checksLib().refusal({ checks }, Array.isArray(list) ? list : [],
  { anyRed: true, github: REPO, repo: REPO, list, ...extra });

// --- A1: the pick ------------------------------------------------------------------------------------------------
test("config: ci github needs one generated name: Windows alone, Ubuntu alone and both are accepted, none is refused with A1's line", () => {
  assert.equal(errorsOf({ ci: "github", requiredChecks: [WINDOWS] }), "");
  assert.equal(errorsOf({ ci: "github", requiredChecks: [WINDOWS, "lint"] }), "");
  for (const requiredChecks of [[LINUX], NAMES]) assert.equal(errorsOf({ ci: "github", requiredChecks }), "", "guard");
  assert.ok(errorsOf({ ci: "github", requiredChecks: ["lint"] }).includes(`prGate.requiredChecks: prGate.ci "github" needs one of "check (ubuntu-latest)", "check (windows-latest)"`));
  assert.equal(errorsOf({ ci: "local", requiredChecks: ["lint"] }), "", "local reads the key as today");
});

// --- A3, A28: kindOf ---------------------------------------------------------------------------------------------
test("kindOf: required when listed; non-required for a generated name of trickster-ci in this repository, any event", () => {
  assert.equal(kindOf(run(LINUX), [LINUX], REPO), "required");
  assert.equal(kindOf(run("lint", "fail", { workflow: "other" }), ["lint"], REPO), "required", "the name decides");
  assert.equal(kindOf(run(WINDOWS), [LINUX], REPO), "non-required");
  assert.equal(kindOf(run(WINDOWS, "fail", { event: "workflow_dispatch" }), [LINUX], REPO), "non-required");
  assert.equal(kindOf(run(WINDOWS, "pass", { link: "https://github.com/O/R/actions/runs/7/job/1" }), [LINUX], REPO), "non-required", "owner in another letter case");
  assert.equal(kindOf(run(WINDOWS), [], REPO), "non-required", "local base: neither generated name listed");
});

test("kindOf: everything else is other: look-alike workflow, link, name or a name outside the generated two", () => {
  const alike = {
    "another workflow": run(WINDOWS, "fail", { workflow: "other" }),
    "trickster-ci-2": run(WINDOWS, "fail", { workflow: "trickster-ci-2" }),
    "a commit status": run(WINDOWS, "fail", { workflow: "", event: "", link: "" }),
    "another repository": run(WINDOWS, "fail", { link: "https://github.com/o/r-x/actions/runs/1" }),
    "http": run(WINDOWS, "fail", { link: "http://github.com/o/r/actions/runs/1" }),
    "an empty link": run(WINDOWS, "fail", { link: "" }),
    "another host": run(WINDOWS, "fail", { link: "https://github.com.evil.test/o/r/actions/runs/1" }),
    "a hidden character": run(`${WINDOWS}​`, "fail"),
    "a trailing space": run(`${WINDOWS} `, "fail"),
    "a name outside the generated two": run("check (macos-latest)", "fail"),
  };
  for (const [what, entry] of Object.entries(alike)) assert.equal(kindOf(entry, [LINUX], REPO), "other", what);
});

test("kindOf: a repo that is not <owner>/<name>, or a list that is not an array, is never non-required (fail closed)", () => {
  for (const repo of ["x", "a/b/c", "", undefined, null, 5]) assert.equal(kindOf(run(WINDOWS, "fail"), [LINUX], repo), "other", JSON.stringify(repo));
  for (const list of [undefined, null, LINUX, { 0: LINUX }]) assert.equal(kindOf(run(WINDOWS, "fail"), list, REPO), "other", JSON.stringify(list));
});

// --- A4, A5, A9 to A14: refusal ----------------------------------------------------------------------------------
test("refusal: a non-required run never refuses, whatever its bucket, on github, on a fallback PR and with no github option", () => {
  for (const bucket of ["fail", "cancel", "skipping", "pending", "", "weird"]) {
    const checks = [run(LINUX), run(WINDOWS, bucket)];
    assert.equal(verdict(checks), null, `github ${bucket}`);
    assert.equal(verdict(checks, [LINUX], { github: undefined }), null, `fallback ${bucket}`);
  }
  assert.equal(verdict([run(WINDOWS, "fail", { event: "workflow_dispatch" })], []), null, "local base, nothing required");
});

test("refusal: a required run that is not green still blocks (guard), cancelled with its hint", () => {
  for (const bucket of ["fail", "skipping", "weird"]) assert.match(verdict([run(LINUX, bucket), run(WINDOWS)]) || "", /required PR checks not green: check \(ubuntu-latest\)/, bucket);
  assert.match(verdict([run(LINUX, "cancel"), run(WINDOWS)]) || "", /cancelled: run it again/);
  assert.match(verdict([...both(), run(LINUX, "fail")]) || "", literal(LINUX), "a second red entry of the required name");
  assert.match(verdict([run(WINDOWS)], [LINUX]) || "", /check \(ubuntu-latest\) missing/);
  assert.match(verdict([run(LINUX), run(WINDOWS, "pass", { workflow: "x" })], [WINDOWS]) || "", /not a trickster-ci pull_request run of o\/r/, "a required entry must be a run");
});

test("refusal: a red entry of kind other blocks (guard): another workflow, look-alike links, hidden characters, a trailing space", () => {
  const reds = [run(WINDOWS, "fail", { workflow: "other" }), run(WINDOWS, "fail", { link: "https://github.com/o/r-x/actions/runs/1" }),
    run(WINDOWS, "fail", { link: "http://github.com/o/r/actions/runs/1" }), run(WINDOWS, "fail", { link: "" }),
    run(`${WINDOWS}​`, "fail"), run(`${WINDOWS} `, "cancel"), run("lint", "fail", { workflow: "other" })];
  for (const red of reds) for (const github of [REPO, undefined]) assert.match(verdict([run(LINUX), red], [LINUX], { github }) || "", /PR checks red:/, JSON.stringify(red));
});

test("refusal: the owner in another letter case is the same repository, a non-required run (#673 A10)", () => {
  assert.equal(verdict([run(LINUX), run(WINDOWS, "fail", { link: "https://github.com/O/R/actions/runs/7/job/1" })]), null);
});

test("refusal: without repo, or with a list that is not an array, a red generated run refuses (guard)", () => {
  const checks = [run(LINUX), run(WINDOWS, "fail")];
  for (const extra of [{ repo: undefined }, { repo: "x" }, { repo: "a/b/c" }, { list: undefined }, { list: LINUX }, { list: null }])
    assert.match(verdict(checks, [LINUX], extra) || "", /PR checks red:.*check \(windows-latest\)/, JSON.stringify(extra));
});

test("refusal: a fallback PR whose required run GitHub has not created yet: the other generated run is judged by the full list (A-13)", () => {
  assert.equal(checksLib().refusal({ checks: [run(WINDOWS, "fail")] }, [], { anyRed: true, repo: REPO, list: [LINUX] }), null);
  assert.match(checksLib().refusal({ checks: [run(WINDOWS, "fail", { workflow: "other" })] }, [], { anyRed: true, repo: REPO, list: [LINUX] }) || "", /PR checks red:/, "guard");
});

test("refusal: a second workflow with a job of the required name, green while the real run is red, is refused; an unrelated red check too (guard)", () => {
  assert.match(verdict([run(LINUX, "fail"), run(LINUX, "pass", { workflow: "other" })]) || "", literal(LINUX));
  for (const github of [REPO, undefined]) assert.match(verdict([run(LINUX), run("lint", "fail", { workflow: "other" })], [LINUX], { github }) || "", /lint/);
  assert.match(verdict([run("lint", "fail", { workflow: "other" })], []) || "", /lint/, "local base");
});

// --- A4, A6, A12: waitChecks -------------------------------------------------------------------------------------
test("waitChecks: the non-required run red or cancelled at the first read, or only after the wait, never refuses", slow, async (t) => {
  for (const bucket of ["fail", "cancel", "skipping"]) {
    const f = faked(t, [run(LINUX), run(WINDOWS, bucket)]);
    assert.equal((await f.wait([LINUX], 30, { list: [LINUX] })).checks.length, 2, bucket);
  }
  const f = faked(t, both("pending"));
  f.on = () => f.checks([run(LINUX), run(WINDOWS, "fail")]);
  assert.equal((await f.wait([LINUX], 30, { list: [LINUX] })).checks.length, 2);
  assert.equal(f.sleeps.length, 1);
  const g = faked(t, [run(WINDOWS), run(LINUX, "fail")]);
  assert.equal((await g.wait([WINDOWS], 30, { list: [WINDOWS] })).checks.length, 2, "Windows required, Ubuntu the other");
});

test("waitChecks: the non-required run still pending at the end is not waited for (guard); the required one is", slow, async (t) => {
  const f = faked(t, [run(LINUX), run(WINDOWS, "pending")]);
  await f.wait([LINUX], 30, { list: [LINUX] });
  assert.equal(f.sleeps.length, 0);
  const g = faked(t, [run(LINUX, "pending"), run(WINDOWS)]);
  await assert.rejects(g.wait([LINUX], 3, { list: [LINUX] }), /CI still running after 3 min/);
});

test("waitChecks: both runs cancelled (a replaced run) refuses for the required one only", slow, async (t) => {
  const f = faked(t, [run(LINUX, "cancel"), run(WINDOWS, "cancel")]);
  await assert.rejects(f.wait([LINUX], 30, { list: [LINUX] }), (error) => /cancelled: run it again/.test(error.message) && error.message.includes(LINUX) && !error.message.includes(WINDOWS));
});

test("waitChecks: without a list, or with one that is not an array, a red generated run refuses (guard)", slow, async (t) => {
  for (const extra of [{}, { list: LINUX }, { list: null }]) {
    const f = faked(t, [run(LINUX), run(WINDOWS, "fail")]);
    await assert.rejects(f.wait([LINUX], 30, extra), /PR checks red:.*check \(windows-latest\)/, JSON.stringify(extra));
  }
});

test("waitChecks: a look-alike red entry, another workflow or a wrong link, refuses (guard)", slow, async (t) => {
  for (const red of [run(WINDOWS, "fail", { workflow: "other" }), run(WINDOWS, "fail", { link: "https://github.com/o/r-x/actions/runs/1" })]) {
    const f = faked(t, [run(LINUX), red]);
    await assert.rejects(f.wait([LINUX], 30, { list: [LINUX] }), /PR checks red:/);
  }
});

test("waitChecks: a red required run refuses; a required run never created after 2 min says why (A12)", slow, async (t) => {
  const f = faked(t, [run(LINUX, "fail"), run(WINDOWS)]);
  await assert.rejects(f.wait([LINUX], 30, { list: [LINUX] }), (error) => error.message.includes(LINUX) && error.message.includes(LINK));
  const g = faked(t, [run(WINDOWS)]);
  await assert.rejects(g.wait([LINUX], 30, { list: [LINUX] }), literal(`no CI run started for ${LINUX} (Actions may be disabled, or a fork run waits for approval)`));
});

// --- A13: the exemption list -------------------------------------------------------------------------------------
test("NAMES equals the matrix names the generated workflow writes", () => {
  const { generate } = require("../scripts/install/ci-workflow");
  const NAMES = require("../scripts/lib/config-ci").NAMES;
  // one-job text (#865): the matrix is fromJSON of the event; the widest list is the one after `||`
  const yml = generate("a".repeat(40));
  const job = /^jobs:\r?\n\s+(\w+):/m.exec(yml)[1];
  const widest = /\|\| '\[([^\]]*)\]'/.exec(yml)[1].split(",").map((one) => one.trim().replace(/"/g, ""));
  assert.deepEqual(NAMES, widest.map((os) => `${job} (${os})`));
  // parallel text: the result jobs carry the same names
  const parallel = generate("a".repeat(40), undefined, { parallel: true });
  assert.deepEqual([...parallel.matchAll(/^    name: (check \([\w-]+\))$/gm)].map((one) => one[1]), NAMES);
});
