// #677 part 1b (docs/specs/gates-read-profile.md, C1 to C3; rows 3 to 11 of gates-read-profile-tests.md): on the GitHub
// route a strict merge also requires the systems of `strict.ci.required`; a GitHub train does for a strict member. The
// base's list here is Linux only, so Windows is the run strict adds. Fake gh, a bare remote, the wait's clock faked.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, PIN, DEV_CHANNEL, project, minimalConfig } = require("../helpers/project");
const { put, read } = require("../helpers/ship");
const { train } = require("../helpers/merge-train");
const { gtrain, merged: mergedFacts, needs, say, gone } = require("../helpers/github-train");
const { NAMES, run, both, fastClock } = require("../helpers/ci-clock");
const { savedPin, publicEnv, flowFiles, cli } = require("../helpers/ci-flow");
const { GITHUB, hosted, refused, merged } = require("../helpers/ci-hosted");
const { secured } = require("../helpers/secured");
const { reviewing, routeOf } = require("../helpers/review-hook");
const { sourceRepo } = require("../helpers/source");
const { FORMAT } = require("../../scripts/lib/config");

const [LINUX, WINDOWS] = NAMES;
const HOOK = "scripts/hooks/x.js", CODE = "module.exports = 1;\n";
const SLOW = 300000; // each journey's limit, written at every call: the audit reads it there
const LINUX_ONLY = { ...GITHUB, requiredChecks: [LINUX] };
const KEY = "(strict: prGate.profiles.strict.ci.required)";
const ENDS = /\(strict: prGate\.profiles\.strict\.ci\.required\)$/m;
const redWindows = () => [run(LINUX), run(WINDOWS, "fail")];
const stored = (required) => ({ ...LINUX_ONLY, profiles: { strict: { ci: { required } } } });

/** PR #1 with a hook in its diff (strict), the security-reviewer's APPROVED at its head */
function strict(t, options = {}) {
  const p = hosted(t, { prGate: LINUX_ONLY, files: { [HOOK]: CODE }, ...options });
  secured(p);
  return p;
}
/** story #1 of a train fixture: its member PR #1 approved by the security-reviewer at its head */
function approve(p) {
  reviewing(p);
  routeOf(p, 1, "normal");
  p.review("security-reviewer", { story: 1, branch: "feature/pr1", verdict: "APPROVED", sha: p.heads[0] });
  return p;
}

test("strict waits for both runs and merges when both are green", { timeout: SLOW }, (t) => {
  const p = strict(t, { checks: [run(LINUX), run(WINDOWS, "pending")], on: (n, tools) => { if (n === 2) tools.green(); } });
  merged(p, p.merge());
  assert.equal(p.waits(), 2);
});

test("strict refuses a red second run, naming the key: forced by the diff, or the project's default", { timeout: SLOW }, async (t) => {
  const red = /check \(windows-latest\) fail/;
  await t.test("forced", { timeout: SLOW }, (t) => {
    const p = strict(t, { checks: redWindows() }), result = p.merge();
    refused(p, result, red);
    assert.match(p.say(result), ENDS);
  });
  await t.test("the default, no risky file", { timeout: SLOW }, (t) => {
    const p = hosted(t, { prGate: { ...LINUX_ONLY, profiles: { default: "strict" } }, checks: redWindows() }), result = p.merge();
    refused(p, result, red);
    assert.match(p.say(result), ENDS);
  });
});

test("strict refuses a second run that never starts, naming the key", { timeout: SLOW }, (t) => {
  const p = strict(t, { checks: [run(LINUX)] }), result = p.merge();
  refused(p, result, /no CI run started for check \(windows-latest\)/);
  assert.match(p.say(result), ENDS);
});

test("strict ends the wait for the second run at ciWaitMinutes", { timeout: SLOW }, (t) => {
  const p = strict(t, { checks: [run(LINUX), run(WINDOWS, "pending")] });
  refused(p, p.merge(), /CI still running after 3 min/);
});

test("standard merges with the second run red (guard)", { timeout: SLOW }, (t) => {
  const p = hosted(t, { prGate: LINUX_ONLY, checks: redWindows() });
  merged(p, p.merge());
});

test("a config edit uses the base's strict CI proof and refuses a red second run (#870)", { timeout: SLOW }, (t) => {
  const p = hosted(t, { prGate: LINUX_ONLY, checks: redWindows() });
  const raw = read(path.join(p.wt, "trickster.config.json"));
  raw.prGate.profiles = { strict: { ci: { required: ["linux"] } } };
  p.commit("trickster.config.json", JSON.stringify(raw, null, 2));
  p.sha = p.open();
  secured(p);
  refused(p, p.merge(), /check \(windows-latest\) fail/);
  assert.deepEqual(p.ran(), [], "the CI reader judges it without local lanes");
});

test("an empty strict.ci.required waits for the base's list only (guard)", { timeout: SLOW }, (t) => {
  const p = strict(t, { prGate: stored([]), checks: redWindows() });
  merged(p, p.merge());
});

test("dev channel: strict refuses a Version commit whose second run is red", { timeout: SLOW }, (t) => {
  const p = train(t, [{ files: { [HOOK]: CODE } }], { dev: true, prGate: LINUX_ONLY, base: flowFiles() });
  savedPin(p.main);
  Object.assign(p.env, publicEnv());
  put(p.dir, "github.json.statuses", "{}");
  const router = path.join(p.dir, "checks router.js"); // the PR head is green on both, any newer head is red on Windows
  fs.writeFileSync(router, `const fs = require("node:fs"), { execFileSync } = require("node:child_process"), args = process.argv.slice(2);
if (args[0] === "pr" && args[1] === "checks") {
  const head = execFileSync("git", ["--git-dir", process.env.FAKE_GH_REMOTE, "rev-parse", "refs/heads/feature/pr1"], { encoding: "utf8" }).trim();
  fs.writeFileSync(process.env.FAKE_GH_FILE + ".checks", JSON.stringify({ 1: head === ${JSON.stringify(p.heads[0])} ? ${JSON.stringify(both())} : ${JSON.stringify(redWindows())} }));
}
require(${JSON.stringify(path.join(ROOT, "test", "helpers", "fake-gh.js"))});
`);
  p.env.TRICKSTER_GH = router;
  fastClock(p);
  approve(p);
  const result = p.merge();
  assert.equal(result.status, 1, p.say(result));
  assert.match(p.say(result), /check \(windows-latest\) fail/);
  assert.ok(p.say(result).includes(KEY), p.say(result));
  assert.deepEqual(p.states(), { 1: "OPEN" });
});

test("local train: a strict member merges with the second run red, as C1 is the GitHub route's (guard)", { timeout: SLOW }, (t) => {
  const p = approve(train(t, [{ files: { [HOOK]: CODE } }], { prGate: { requiredChecks: [LINUX] } }));
  put(p.dir, "github.json.checks", JSON.stringify({ 1: redWindows() }));
  const result = p.train();
  assert.equal(result.status, 0, say(result));
  assert.deepEqual(p.states(), { 1: "MERGED" });
});

const githubTrain = (t, prs) => gtrain(t, prs, { prGate: LINUX_ONLY });

test("GitHub train: a strict member's train PR is refused on a red second run, naming the key", { timeout: SLOW }, (t) => {
  const p = approve(githubTrain(t, [{ files: { [HOOK]: CODE, "A/ci-winred": "x\n" } }]));
  const result = p.train();
  assert.equal(p.mergeCalls().length, 0, say(result));
  assert.deepEqual(p.facts("red").map((one) => String(one.story)), ["1"]);
  assert.ok(needs(result).some((line) => line.includes(WINDOWS) && line.includes(KEY)), say(result));
  gone(p);
});

test("GitHub train: with no strict member a red second run merges (guard)", { timeout: SLOW }, (t) => {
  const p = githubTrain(t, [{ files: { "A/ci-winred": "x\n" } }]);
  const result = p.train();
  assert.equal(result.status, 0, say(result));
  assert.deepEqual(mergedFacts(p), [1]);
});

test("GitHub train: a split half without the strict member requires the base's list only", { timeout: SLOW }, (t) => {
  const p = approve(githubTrain(t, [{ files: { [HOOK]: CODE } }, { files: { "A/ci-winred": "x\n" } }]));
  const result = p.train();
  assert.equal(result.status, 0, say(result));
  assert.match(say(result), /red: split #1 \| #2/);
  assert.deepEqual(mergedFacts(p), [1, 2]);
});

test("GitHub train: the second run turning red after the wait stops a strict train before its merge", { timeout: SLOW }, (t) => {
  const p = approve(githubTrain(t, [{ files: { [HOOK]: CODE } }]));
  const result = p.train([], { FAKE_GH_AFTER_REREAD: "checks:winred" });
  assert.equal(result.status, 1, say(result));
  assert.equal(p.mergeCalls().length, 0, say(result));
  assert.ok(needs(result).some((line) => line.includes(WINDOWS)), say(result));
});

test("GitHub train: the merged proof of a strict train asks for the second run too", { timeout: SLOW }, (t) => {
  const p = approve(githubTrain(t, [{ files: { [HOOK]: CODE } }]));
  const result = p.train([], { FAKE_GH_AFTER_MERGE: "checks:winred" });
  assert.equal(result.status, 1, say(result));
  assert.ok(needs(result).some((line) => /untested merge/.test(line) && line.includes(WINDOWS)), say(result));
  assert.deepEqual(mergedFacts(p), []);
});

test("update notes a stored strict.ci.required with fewer systems than runs, once, and leaves the config alone", { timeout: SLOW }, async (t) => {
  const src = sourceRepo(t);
  const cases = { "fewer than runs": [["linux"], 1], "equal to runs": [["linux", "windows"], 0] };
  for (const [name, [required, times]] of Object.entries(cases)) await t.test(name, { timeout: SLOW }, (t) => {
    const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, version: FORMAT, trickster: DEV_CHANNEL.channel ? "dev" : PIN,
      branches: { base: "main" }, prGate: { profiles: { strict: { ci: { required } } } } }) });
    const file = path.join(p.wt, "trickster.config.json"), before = fs.readFileSync(file, "utf8");
    const done = cli(p.wt, ["update", "--source", src.dir]);
    assert.equal(done.status, 0, done.stdout + done.stderr);
    const note = "strict requires only linux; to require both, store them in prGate.profiles.strict.ci.required";
    assert.equal(done.stdout.split(note).length - 1, times, done.stdout);
    assert.equal(done.stdout.includes("strict requires only"), times === 1, done.stdout);
    assert.equal(fs.readFileSync(file, "utf8"), before);
  });
});
