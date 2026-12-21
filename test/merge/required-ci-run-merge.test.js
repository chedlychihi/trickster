// #673 Part A (docs/specs/required-ci-run.md), the merge journeys through the CLI: Test plan A-3 to A-9, A-13, A-15 to A-20,
// A-27. Fake gh, a bare remote, gate-lane.js lanes, the wait's clock faked in the CLI process (test/helpers/ci-clock.js).
// Choice of these tests: the A11 note joins a list with ", " (`from <a> to <b>`); a train on github is refused as a whole
// (scripts/ship/train.js:212, pinned by test/merge/ci-route-review.test.js), so A-19 runs on a local base only.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { gating } = require("../helpers/merge-gate");
const { train } = require("../helpers/merge-train");
const { put, read } = require("../helpers/ship");
const { NAMES, run, both } = require("../helpers/ci-clock");
const { FLOW, savedPin, publicEnv, flowText, flowFiles, withLimits } = require("../helpers/ci-flow");
const { GITHUB, hosted, refused, merged } = require("../helpers/ci-hosted");
const { secured } = require("../helpers/secured"); // #677: a risky path is strict, it needs a security APPROVED

const [LINUX, WINDOWS] = NAMES;
const slow = { timeout: 240000 };
const only = (name) => ({ ...GITHUB, requiredChecks: [name] });
const OTHER = "name: other\non: pull_request\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    steps: []\n";
const OLD = ".github/workflows/old.yml";
const old = (bucket = "pass") => run("test", bucket, { workflow: "old-ci" });
const lint = (bucket = "pass") => run("lint", bucket, { workflow: "other" });
/** the wait's hook runs in the CLI process (test/helpers/ci-clock.js): it is source text, closed over nothing here */
const inCli = (body) => new Function("n", "tools", body);
/** every case of a table is its own project and subtest */
async function each(t, cases, body) { for (const [name, args] of Object.entries(cases)) await t.test(name, slow, (t) => body(t, args)); }

test("A-3: the other generated run red, cancelled, skipped or unknown never blocks, whichever run is the required one", slow, async (t) => {
  const cases = Object.fromEntries(["fail", "cancel", "skipping", ""].map((bucket) => [`Ubuntu required, Windows ${bucket || "unknown"}`, [LINUX, [run(LINUX), run(WINDOWS, bucket)]]]));
  cases["Windows required, Ubuntu red"] = [WINDOWS, [run(LINUX, "fail"), run(WINDOWS)]];
  await each(t, cases, (t, [name, checks]) => { const p = hosted(t, { prGate: only(name), checks }); merged(p, p.merge()); });
});

test("A-4: the other run pending at the final read merges (guard); red only after the wait merges", slow, (t) => {
  const pending = hosted(t, { prGate: only(LINUX), checks: [run(LINUX), run(WINDOWS, "pending")] });
  merged(pending, pending.merge());
  const late = hosted(t, { prGate: only(LINUX), checks: both("pending"), on: inCli(`tools.checks(${JSON.stringify([run(LINUX), run(WINDOWS, "fail")])})`) });
  merged(late, late.merge());
  assert.ok(late.waits() >= 1);
});

test("A-5: the required run red, cancelled or never started still refuses; the missing one says why (A12)", slow, async (t) => {
  const cases = {
    red: [[run(LINUX, "fail"), run(WINDOWS)], /check \(ubuntu-latest\)[\s\S]*fail/],
    "cancelled (stays pending, #870 value 9)": [[run(LINUX, "cancel"), run(WINDOWS)], /CI still running after 3 min/],
    "never started": [[run(WINDOWS)], /no CI run started for check \(ubuntu-latest\) \(Actions may be disabled, or a fork run waits for approval\)/],
  };
  await each(t, cases, (t, [checks, line]) => { const p = hosted(t, { prGate: only(LINUX), checks }); refused(p, p.merge(), line); });
});

test("A-6, A-7: both runs cancelled refuses for the required one; an event decides nothing: a dispatch run of the other system never blocks", slow, (t) => {
  const both6 = hosted(t, { prGate: only(LINUX), checks: [run(LINUX, "cancel"), run(WINDOWS, "cancel")] });
  refused(both6, both6.merge(), /CI still running after 3 min/); // #870 value 9: a cancelled run stays pending
  const red = hosted(t, { prGate: only(WINDOWS), checks: [run(LINUX), run(WINDOWS, "fail", { event: "workflow_dispatch" })] });
  refused(red, red.merge(), /check \(windows-latest\)/);
  const other = hosted(t, { prGate: only(WINDOWS), checks: [run(LINUX, "fail", { event: "workflow_dispatch" }), run(WINDOWS)] });
  merged(other, other.merge());
});

test("A-8: a PR naming a job of another workflow like either generated run, or `check`, is refused whichever one is listed", slow, async (t) => {
  const cases = { "Windows name, Ubuntu listed": [LINUX, WINDOWS], "Ubuntu name, Windows listed": [WINDOWS, LINUX], "check, Ubuntu listed": [LINUX, "check"], "Ubuntu name, both listed": [NAMES, LINUX] };
  await each(t, cases, (t, [listed, label]) => {
    const text = OTHER.replace("  lint:\n", `  lint:\n    name: ${label}\n`);
    const p = hosted(t, { prGate: { ...GITHUB, requiredChecks: [].concat(listed) }, files: { ".github/workflows/alike.yml": text } });
    refused(p, p.merge(), /has a job named like a required check/);
  });
});

test("A-9: a red entry named like the other run but from another workflow refuses on github, on a fallback PR and on local", slow, (t) => {
  const red = [run(LINUX), run(WINDOWS, "fail", { workflow: "other" })];
  const hub = hosted(t, { prGate: only(LINUX), checks: red });
  refused(hub, hub.merge(), /PR checks red:/);
  const fallback = hosted(t, { prGate: only(LINUX), checks: red, files: { ".github/workflows/x.yml": OTHER } });
  refused(fallback, fallback.merge(), /PR checks red:|required PR checks not green: check \(windows-latest\) fail/); // a workflow edit is strict CI proof (#870)
  const local = onLocal(t, [], red);
  merged(local, local.merge()); // #870: a local proof reads no CI when no requiredChecks is named
});

test("A-13: a fallback PR whose required run GitHub has not created yet: the other generated run is still judged by the full list", slow, (t) => {
  const p = hosted(t, { prGate: only(LINUX), checks: [run(WINDOWS, "fail")], files: { ".github/workflows/x.yml": OTHER } });
  secured(p);
  refused(p, p.merge(), /check \(windows-latest\) fail/); // #870: a workflow edit is strict CI proof, which requires both runs
  assert.deepEqual(p.ran(), [], "refused before any lane ran or after: the red Windows run decides");
  const green = hosted(t, { prGate: only(LINUX), checks: both(), files: { ".github/workflows/x.yml": OTHER } });
  secured(green);
  merged(green, green.merge()); // strict's list green: the base's lanes ran beside it (#870, owner 10-12)
  assert.ok(green.ran().length > 0, "localGate ran");
});

test("A-15 (guards): an edited or duplicated trickster-ci workflow is refused", slow, async (t) => {
  const yml = flowText();
  const edits = {
    "a job renamed": yml.replace(/^  plan:/m, "  verify:"),
    "a matrix value changed": yml.replace("windows-latest", "macos-latest"),
    "timeout raised": withLimits(yml, 60, 60),
    "a leg added": yml.replace("  lanes-windows:", "  lanes-macos:\n    runs-on: macos-latest\n    steps: []\n  lanes-windows:"), // #870: one job per system
  };
  await each(t, edits, (t, text) => { const p = hosted(t, { prGate: only(LINUX), files: { [FLOW]: text } }); refused(p, p.merge(), /differs from the generated one/); });
  const twin = "name: \"trickster-ci\"\non: pull_request\njobs:\n  x:\n    runs-on: ubuntu-latest\n    steps: []\n";
  const inPr = hosted(t, { prGate: only(LINUX), files: { ".github/workflows/twin.yml": twin } });
  refused(inPr, inPr.merge(), /differs from the generated one/);
  const onBase = hosted(t, { prGate: only(LINUX), base: { ".github/workflows/twin.yml": twin } });
  refused(onBase, onBase.merge(), /differs from the generated one/);
});

// --- A-16, A-27: a PR that edits the pick ------------------------------------------------------------------------
/** a github base listing Ubuntu; the PR rewrites the list in its config (a fallback PR) or its text; Windows red */
function editing(t, list) {
  // #870: a config edit is strict CI proof and strict requires both runs, so both are green here
  const p = hosted(t, { prGate: only(LINUX), files: {}, checks: [run(LINUX), run(WINDOWS)] });
  const file = path.join(p.wt, "trickster.config.json");
  p.commit("trickster.config.json", typeof list === "string" ? list : JSON.stringify({ ...read(file), prGate: { ...read(file).prGate, requiredChecks: list } }));
  secured(p, { sha: p.open() });
  return p;
}
test("A-16: a PR dropping Ubuntu and adding Windows is judged by the base's pick, and says so", slow, (t) => {
  const p = editing(t, [WINDOWS]);
  const result = p.merge();
  merged(p, result);
  assert.ok(p.say(result).includes(`note: this PR changes prGate.requiredChecks from ${LINUX} to ${WINDOWS}; the base's list judged this merge`), p.say(result));
});

test("A-27: the note strips hidden characters and clips each list to 200; an unreadable head config prints none and the merge goes on", slow, (t) => {
  const p = editing(t, [WINDOWS, `lint\u202e${"x".repeat(300)}`]);
  const result = p.merge();
  merged(p, result);
  const said = p.say(result);
  assert.ok(said.includes(`from ${LINUX} to ${WINDOWS}, lint${"x".repeat(172)};`), said);
  assert.ok(!/[\u202e\u200b]/.test(said) && !said.includes("x".repeat(173)), "stripped and clipped");
  const broken = editing(t, "{ not json");
  const after = broken.run("merge", ["1"], { cwd: broken.main }); // the head config is broken: merge from the base checkout
  merged(broken, after);
  assert.ok(!/this PR changes prGate\.requiredChecks/.test(broken.say(after)), broken.say(after));
});

test("#872: a PR changing pin, minVersion or channel gets one note per key, naming both sides; the merge goes on", slow, (t) => {
  const p = hosted(t, { prGate: only(LINUX), files: {}, config: { minVersion: "0.1.0" }, checks: [run(LINUX), run(WINDOWS)] }); // both green: a config edit is strict (#870)
  const file = path.join(p.wt, "trickster.config.json");
  p.commit("trickster.config.json", JSON.stringify({ ...read(file), minVersion: "0.1.9", pin: "0.1.9" }));
  secured(p, { sha: p.open() });
  const result = p.merge();
  merged(p, result);
  const said = p.say(result);
  assert.ok(said.includes("note: this PR changes minVersion from 0.1.0 to 0.1.9; it changes which trickster version judges later PRs"), said);
  assert.ok(said.includes("note: this PR changes pin from none to 0.1.9; it changes which trickster version judges later PRs"), said);
  assert.ok(!said.includes("changes channel"), said);
});

// --- A-17, A-18: the local base and the switch -------------------------------------------------------------------
/** a local base requiring `names`, PR #1 published with `checks` */
function onLocal(t, names, checks, files = { "A/input.txt": "two" }) {
  const p = gating(t, { prGate: { requiredChecks: names } });
  for (const [file, text] of Object.entries(files)) p.commit(file, text);
  p.sha = p.publish();
  put(p.dir, "github.json.checks", JSON.stringify({ 1: checks }));
  return p;
}
test("A-17: on a local base a red trickster-ci run merges while neither generated name is listed; another workflow's red refuses (guard)", slow, (t) => {
  const p = onLocal(t, [], [run(LINUX), run(WINDOWS, "fail")]);
  merged(p, p.merge());
  const other = onLocal(t, [], [run(LINUX), lint("fail")]);
  merged(other, other.merge()); // #870: no requiredChecks named, so a local proof reads no CI, another workflow's red included
});

test("A-18: the switch needs no bypass: PR 1 on a local base, the window, PR 2 on the github base", slow, async (t) => {
  await t.test("PR 1 merges with its generated Windows run red and the old workflow still green", slow, (t) => {
    const p = onLocal(t, ["test"], [old(), run(LINUX), run(WINDOWS, "fail")], { [FLOW]: flowText() });
    secured(p);
    merged(p, p.merge());
  });
  await t.test("the same PR without the old workflow's check is refused as missing (guard)", slow, (t) => {
    const p = onLocal(t, ["test"], [run(LINUX), run(WINDOWS, "fail")], { [FLOW]: flowText() });
    secured(p);
    refused(p, p.merge(), /required PR checks not green: test missing/); // requiredChecks is named: a local proof still reads it (#870)
  });
  const window = { prGate: only(LINUX), base: { [OLD]: OTHER } };
  await t.test("in the window another PR merges with the old workflow green", slow, (t) => {
    const p = hosted(t, { ...window, checks: [run(LINUX), run(WINDOWS, "fail"), old()] });
    merged(p, p.merge());
  });
  await t.test("and is refused with it red, as kind other (guard)", slow, (t) => {
    const p = hosted(t, { ...window, checks: [run(LINUX), old("fail")] });
    refused(p, p.merge(), /test fail/);
  });
  await t.test("PR 2 deletes the old workflow: a workflow edit is strict CI proof, refused with Windows red (#870)", slow, (t) => {
    const p = hosted(t, { ...window, files: {}, checks: [run(WINDOWS, "fail")] });
    gitIn(p.wt, "rm", "-q", OLD); gitIn(p.wt, "commit", "-qm", "delete the old workflow"); secured(p, { sha: p.open() });
    refused(p, p.merge(), /check \(windows-latest\) fail/);
  });
});

// --- A-19, A-20: the train and the dev channel -------------------------------------------------------------------
const listed = (bucket) => [lint(bucket), run(LINUX), run(WINDOWS, "fail")];
test("A-19: a train on a local base: a red non-required run leaves no PR out; a red required one does", slow, (t) => {
  const green = train(t, [{}], { prGate: { requiredChecks: ["lint"] } });
  put(green.dir, "github.json.checks", JSON.stringify({ 1: listed("pass") }));
  const result = green.train();
  assert.equal(result.status, 0, green.say(result));
  assert.deepEqual(green.states(), { 1: "MERGED" });
  const red = train(t, [{}], { prGate: { requiredChecks: ["lint"] } });
  put(red.dir, "github.json.checks", JSON.stringify({ 1: listed("fail") }));
  assert.match(red.say(red.train()), /PR #1 not ready: required PR checks not green:[\s\S]*lint/); // requiredChecks is named: a local proof still reads it (#870)
  assert.deepEqual(red.states(), { 1: "OPEN" });
});

test("A-20: the dev channel: publish goes on with a red non-required run on the version commit, on a local base and on github; a red required one refuses", slow, async (t) => {
  const devOn = (prGate, checks) => {
    const p = train(t, [{}], { dev: true, prGate, ...(prGate.ci ? { base: flowFiles() } : {}) });
    if (prGate.ci) { savedPin(p.main); Object.assign(p.env, publicEnv()); }
    if (prGate.ci) put(p.dir, "github.json.statuses", "{}");
    put(p.dir, "github.json.checks", JSON.stringify({ 1: checks }));
    return p;
  };
  const cases = {
    "local, non-required red": [{ requiredChecks: ["lint"] }, listed("pass"), 0],
    "local, required red": [{ requiredChecks: ["lint"] }, listed("fail"), 1],
    "github, non-required red": [only(LINUX), [run(LINUX), run(WINDOWS, "fail")], 0],
    "github, required red": [only(LINUX), [run(LINUX, "fail"), run(WINDOWS)], 1],
  };
  await each(t, cases, (t, [prGate, checks, status]) => {
    const p = devOn(prGate, checks);
    const result = p.merge();
    assert.equal(result.status, status, p.say(result));
    assert.deepEqual(p.states(), { 1: status ? "OPEN" : "MERGED" });
  });
});
