// #749 part 1 (docs/specs/local-gate-switch.md, value 6-8, 15; Test plan rows 1-10, 15, 16): `localGate off` makes a PR that edits the
// config, the workflows or a risky path certified by its required GitHub check alone: no lane runs, CI.route answers `reason` and
// `fallback: false`. What stays (review gate, unread diff, workflowCheck, the secret scan, a PR that carries a switch) are guards,
// named so. Fake gh, a bare remote, gate-lane.js lanes (p.ran() = what ran), the fast clock of test/helpers/ci-clock.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, ROOT } = require("./helpers/project");
const { gating } = require("./helpers/merge-gate");
const { train } = require("./helpers/merge-train");
const { put, read } = require("./helpers/ship");
const { fastClock, NAMES, run, both } = require("./helpers/ci-clock");
const { FLOW, savedPin, publicEnv, flowFiles } = require("./helpers/ci-flow");
const { GITHUB, hosted, refused, merged } = require("./helpers/ci-hosted");
const { routeOf: storyRoute } = require("./helpers/review-hook");
const { seedState, OFF } = require("./helpers/switch");
const { secured } = require("./helpers/secured"); // #677: a risky path is strict, it needs a security APPROVED
const { route } = require("../scripts/ship/ci-merge");
const { context } = require("../scripts/ship/context");
const { withDefaults } = require("../scripts/lib/config");

const [LINUX, WINDOWS] = NAMES;
const slow = { timeout: 240000 };
const OTHER = "name: other\non: pull_request\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    steps: []\n";
const configText = (p, more = {}) => JSON.stringify({ ...read(path.join(p.wt, "trickster.config.json")), project: { name: "renamed" }, ...more });
const KINDS = {
  config: (p) => ({ "trickster.config.json": configText(p) }),
  workflow: () => ({ ".github/workflows/x.yml": OTHER }),
  both: (p) => ({ "trickster.config.json": configText(p), ".github/workflows/x.yml": OTHER }),
  hook: () => ({ "scripts/hooks/guard.js": "module.exports = 1;\n" }),
  ship: () => ({ "scripts/ship/merge.js": "module.exports = 2;\n" }),
  plain: () => ({ "A/input.txt": "two" }),
};
/** A github-route project whose PR (open at p.sha) changes the files of KINDS[kind]; `state`: what switches.json holds (none: no file) */
function pr(t, kind, { state, review = kind !== "plain", ...options } = {}) {
  const p = hosted(t, { files: {}, ...options });
  for (const [file, text] of Object.entries(KINDS[kind](p))) p.commit(file, text);
  p.sha = p.open();
  if (review) secured(p);
  if (state) seedState(p.trust, state);
  return p;
}
/** CI.route in this process for PR #1 (or `number`) of `p`, as the merge asks it */
const answer = (p, number = 1) => route(context(p.wt), { config: withDefaults(read(path.join(p.main, "trickster.config.json"))) }, { number, baseRefName: "main", headRefOid: p.sha });
const facts = (p, ...list) => list.forEach(([story, kind, data]) => fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story, kind, by: "hook", data })}\n`));

// --- rows 1-3: off, no lane runs ---------------------------------------------------------------------------------------
test("localGate off: a PR editing the config, the workflows or both merges on its green required check with zero lane runs", slow, async (t) => {
  for (const kind of ["config", "workflow", "both"]) await t.test(kind, slow, (t) => {
    const p = pr(t, kind, { state: OFF() });
    const got = answer(p);
    assert.equal(got.reason, "files");
    assert.equal(got.fallback, false, "no fallback: gate.githubFallback is false");
    const done = p.merge();
    assert.deepEqual(p.ran(), [], "zero lane runs");
    merged(p, done);
    assert.equal(p.waits(), 0, "green on the head: nothing to wait for");
  });
});

test("localGate off: a PR on risky paths (a hook, the merge gate's code) answers reason risky, runs no lane and its required check decides", slow, async (t) => {
  for (const kind of ["hook", "ship"]) await t.test(kind, slow, (t) => {
    const p = pr(t, kind, { state: OFF() });
    assert.equal(answer(p).reason, "risky");
    assert.equal(answer(p).fallback, false);
    const done = p.merge();
    assert.deepEqual(p.ran(), [], "no exception for risky paths");
    merged(p, done);
  });
});

test("localGate off, dev channel: a PR editing a workflow commits the Version commit, which carries the PR head's green (#953), and merges pinned to it, no lane run", slow, (t) => {
  const p = train(t, [{ files: { ".github/workflows/x.yml": OTHER, "A/pr1.txt": "change 1\n" } }], { dev: true, prGate: GITHUB, base: flowFiles() });
  savedPin(p.main);
  Object.assign(p.env, publicEnv());
  put(p.dir, "github.json.statuses", "{}");
  const router = path.join(p.dir, "checks router.js");
  fs.writeFileSync(router, `const fs = require("node:fs"), { execFileSync } = require("node:child_process"), args = process.argv.slice(2), file = process.env.FAKE_GH_FILE;
if (args[0] === "pr" && args[1] === "checks") {
  const head = execFileSync("git", ["--git-dir", process.env.FAKE_GH_REMOTE, "rev-parse", "refs/heads/feature/pr1"], { encoding: "utf8" }).trim();
  const green = head === ${JSON.stringify(p.heads[0])} || fs.existsSync(file + ".version-green");
  fs.writeFileSync(file + ".checks", JSON.stringify({ 1: green ? ${JSON.stringify(both())} : ${JSON.stringify(both("pending"))} }));
}
require(${JSON.stringify(path.join(ROOT, "test", "helpers", "fake-gh.js"))});
`);
  p.env.TRICKSTER_GH = router;
  fastClock(p, (n, tools) => { if (n === 2) tools.mark(".version-green"); });
  secured(p, { branch: "feature/pr1", sha: p.heads[0], add: false });
  seedState(p.trust, OFF());
  const done = p.merge();
  assert.deepEqual(p.ran(), [], "no lane ran");
  assert.equal(done.status, 0, p.say(done));
  assert.deepEqual(p.states(), { 1: "MERGED" });
  assert.equal(p.waits(), 0, "no second wait: the Version commit changed only the version number");
  assert.match(p.remoteGit("log", "-1", "--format=%s", p.merges()[0].head), /^Version /);
});

// --- row 4 (guard): the review gate is not the switch's ---------------------------------------------------------------
test("guard: localGate off: a risky-route story's PR is refused without the security-reviewer's verdict at the head and merges with it", slow, (t) => {
  const p = pr(t, "config", { state: OFF(), review: false });
  assert.equal(p.run("story", ["add", "A change", "--kind", "chore", "--branch", "feature/x"], { cwd: p.main }).status, 0);
  storyRoute(p, 1, "risky");
  refused(p, p.merge(), /risky route needs the security-reviewer's APPROVED/);
  facts(p, [1, "verdict", { role: "card-reviewer", verdict: "APPROVED", sha: p.sha }], [1, "verdict", { role: "security-reviewer", verdict: "APPROVED", sha: p.sha }], [1, "verdict", { role: "isolation-reviewer", verdict: "APPROVED", sha: p.sha }]);
  merged(p, p.merge());
});

// --- row 5: off, a required check that is not green is refused as for any PR, with no lane run -----------------------------
test("localGate off: a red, a pending or a missing required check refuses with the github path's text and no lane ran", slow, async (t) => {
  const cases = {
    "a red check, with its link": [[run(LINUX, "fail"), run(WINDOWS)], /check \(ubuntu-latest\)[\s\S]*actions\/runs\/1\/job\/2/],
    "pending past the wait": [both("pending"), /CI still running after 3 min/],
    "a required name missing": [[run(LINUX)], /no CI run started for check \(windows-latest\)/],
  };
  for (const [name, [checks, line]] of Object.entries(cases)) await t.test(name, slow, (t) => {
    const p = pr(t, "config", { state: OFF(), checks });
    const done = p.merge();
    assert.deepEqual(p.ran(), [], "zero lanes ran");
    refused(p, done, line);
  });
});

// --- rows 6-10, 15 (guards): what the switch does not change ------------------------------------------------------------
test("guard: no switch file: a PR editing the config or the workflows still runs the local gate", slow, async (t) => {
  for (const kind of ["config", "workflow"]) await t.test(kind, slow, (t) => {
    const p = pr(t, kind, { checks: [...both(), run("lint", "pending", { workflow: "other" })] });
    const done = p.merge();
    merged(p, done);
    assert.ok(p.ran().length > 0, "localGate ran");
    assert.doesNotMatch(p.say(done), /skipped for this PR/);
  });
});

test("guard: localGate off: a diff that cannot be read still takes the local gate; a PR the switch does not touch answers fallback false", slow, (t) => {
  const p = pr(t, "plain", { state: OFF() });
  assert.equal(answer(p).fallback, false, "no config, workflow or risky path: no change");
  assert.equal(answer(p, 99).fallback, true, "PR #99 has no head ref to fetch: unread, the local gate");
});

test("guard: localGate off: a PR with a broken workflow edit is still refused by workflowCheck", slow, (t) => {
  const p = hosted(t, { files: { [FLOW]: OTHER } });
  seedState(p.trust, OFF());
  refused(p, p.merge(), /CI workflow|trickster-ci\.yml/);
});

test("guard: localGate off: a planted secret in the diff is still refused by ship's cheap gates, nothing pushed", slow, (t) => {
  const p = gating(t, { prGate: GITHUB });
  seedState(p.trust, OFF());
  p.commit("A/secret.txt", `token = "${"ghp_" + "a".repeat(30)}"`);
  const done = p.run("ship", p.args);
  assert.notEqual(done.status, 0);
  assert.match(p.say(done), /secret\.txt/);
  assert.equal(gitIn(p.dir, "--git-dir", p.remote, "for-each-ref", "--format=%(refname)", "refs/heads/feature/x").trim(), "", "nothing pushed");
  assert.deepEqual(p.ran(), []);
});

const CARRIED = JSON.stringify({ localGate: { value: "off", at: new Date().toISOString(), by: "owner" } });
test("guard: a PR cannot carry a switch: a localGate or switches config key is refused by the config check as unknown", slow, async (t) => {
  for (const key of [{ localGate: "off" }, { switches: { localGate: "off" } }]) await t.test(Object.keys(key)[0], slow, (t) => {
    const p = hosted(t, { files: {} });
    p.commit("trickster.config.json", configText(p, key));
    p.sha = p.open();
    refused(p, p.merge(), new RegExp(`${Object.keys(key)[0]}: unknown key`));
    assert.deepEqual(p.ran(), []);
  });
});

test("guard: a PR cannot carry a switch: a switches.json in the tree beside a config edit changes nothing, the local gate still runs", slow, (t) => {
  const p = hosted(t, { files: {} });
  p.commit("trickster.config.json", configText(p));
  p.commit("switches.json", CARRIED);
  p.sha = p.open();
  secured(p);
  merged(p, p.merge());
  assert.ok(p.ran().length > 0, "the local gate still ran: the PR's own file set nothing");
});

test("guard: the config check refuses a localGate or switches key as unknown", () => {
  const { validateConfig } = require("../scripts/lib/config");
  for (const extra of [{ localGate: "off" }, { switches: { localGate: "off" } }]) {
    assert.notEqual(validateConfig({ version: 9, trickster: "1.0.0", ...extra }).join("\n"), "", JSON.stringify(extra));
  }
});

// --- row 16: an unreadable state is `on`: the fallback runs the local gate ---------------------------------------------------
test("localGate state unreadable (bad JSON, a non-object, a wrong value, a directory): the config PR still runs the local gate", slow, async (t) => {
  const states = { "bad JSON": "{nope", "a non-object": "[]", "a wrong value": JSON.stringify({ localGate: { value: 7, at: "x", by: "owner" } }), "a directory": null };
  for (const [name, state] of Object.entries(states)) await t.test(name, slow, (t) => {
    const p = pr(t, "config", { checks: [...both(), run("lint", "pending", { workflow: "other" })] });
    const file = seedState(p.trust, state ?? "x");
    if (state === null) { fs.rmSync(file, { force: true }); fs.mkdirSync(file); }
    const done = p.merge();
    assert.match(p.say(done), /^local gate: on \(switches\.json unreadable: .+\)$/m);
    assert.ok(p.ran().length > 0, "off by accident never");
    merged(p, done);
  });
});
