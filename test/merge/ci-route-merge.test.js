// The GitHub checks route through the CLI (docs/features/ship-and-merge.md, values 3-5; Build parts 9c-a 3-4): ship, merge,
// the fallback to the local gate and the dev channel. Fake gh, a bare remote, gate-lane.js lanes (p.ran() = what ran).
// The wait's clock is faked in the CLI process (test/helpers/ci-clock.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, ROOT, templateSet } = require("../helpers/project");
const { gating } = require("../helpers/merge-gate");
const { train } = require("../helpers/merge-train");
const { put, read } = require("../helpers/ship");
const { fastClock, NAMES, run, both } = require("../helpers/ci-clock");
const { secured } = require("../helpers/secured");
const { FLOW, savedPin, publicEnv, flowText, flowFiles } = require("../helpers/ci-flow");

const [LINUX, WINDOWS] = NAMES;
const { GITHUB, hosted, refused, merged } = require("../helpers/ci-hosted");
const slow = { timeout: 240000 };
// the git fixture built once per file and copied per test (#711); a test that wrote into a template fails the file
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const posts = (p) => p.calls().filter((args) => args[0] === "api" && (args.includes("--method") || args.includes("-X")) && /statuses/.test(args[1]));

// --- value 3: ship -----------------------------------------------------------------------------------------------
test("ship on github: the cheap gates still refuse before the push; a clean branch opens its PR, no lane run, no status", slow, (t) => {
  const p = gating(t, { prGate: GITHUB, template: tpls });
  const created = () => p.calls().filter((args) => args[0] === "pr" && args[1] === "create").length; // #870: ship also creates the shape label
  const pushed = () => gitIn(p.dir, "--git-dir", p.remote, "for-each-ref", "--format=%(refname)", "refs/heads/feature/x").trim();
  const { openStore } = require("../../scripts/story/store"); const { addStory } = require("../../scripts/story/stories");
  openStore(p.wt).change((list) => addStory(list, { title: "Feature", kind: "feature" }));
  p.commit("A/input.txt", "two");
  const untested = p.run("ship", [...p.args, "--story", "1"]);
  assert.notEqual(untested.status, 0); assert.match(p.say(untested), /before its first code commit/);
  p.commit("A/secret.txt", `token = "${"ghp_" + "a".repeat(30)}"`);
  const secret = p.run("ship", p.args);
  assert.notEqual(secret.status, 0); assert.match(p.say(secret), /secret\.txt/);
  assert.equal(created(), 0); assert.equal(pushed(), "", "nothing pushed"); assert.deepEqual(p.ran(), []);
  gitIn(p.wt, "rm", "-q", "A/secret.txt"); gitIn(p.wt, "commit", "-qm", "no secret");
  const shipped = p.run("ship", p.args);
  assert.equal(shipped.status, 0, p.say(shipped));
  assert.equal(created(), 1);
  assert.deepEqual(p.ran(), [], "no test lane runs");
  assert.deepEqual(posts(p), [], "no prGate.status posted");
});

// --- value 4: merge ----------------------------------------------------------------------------------------------
test("merge on github: green checks merge the pinned head with no local status and no lane", slow, (t) => {
  const p = hosted(t);
  merged(p, p.merge());
  assert.deepEqual(p.ran(), [], "no localGate");
  const call = p.calls().find((args) => args[1] === "merge");
  assert.equal(call[call.indexOf("--match-head-commit") + 1], p.sha);
});

test("merge on github: a finding the PR adds is still refused by the audit, no lane run", slow, (t) => {
  const p = hosted(t, { files: { "test/slow.test.js": "setTimeout(() => {}, 500);\n" } });
  refused(p, p.merge(), /doctor --audit finds new problems[\s\S]*test\/slow\.test\.js:literal-delay/);
  assert.deepEqual(p.ran(), []);
});

test("merge on github: pending checks are waited for, the merge lock held, then merged", slow, (t) => {
  const p = hosted(t, { checks: both("pending"), on: (n, tools) => { tools.lock(); if (n === 2) tools.green(); } });
  merged(p, p.merge());
  assert.equal(p.waits(), 2);
  assert.equal(fs.readFileSync(`${p.file}.locked`, "utf8"), "true true ");
});

test("merge on github refuses what is not green, each with its line", slow, async (t) => {
  const cases = {
    "a red check, with its link": [[run(LINUX, "fail"), run(WINDOWS)], /check \(ubuntu-latest\)[\s\S]*actions\/runs\/1\/job\/2/],
    "pending at the base's wait": [both("pending"), /CI still running after 3 min/],
    "a required check never started": [[run(LINUX)], /no CI run started for check \(windows-latest\)/],
    "a cancelled first run stays pending": [[run(LINUX, "cancel"), run(WINDOWS)], /CI still running after 3 min/],
    "a skipped required check": [[run(LINUX), run(WINDOWS, "skipping")], /windows-latest[\s\S]*skipping/],
    "a status named like a required check": [[run(LINUX), run(WINDOWS, "pass", { workflow: "", event: "", link: "" })], /check \(windows-latest\)/],
  };
  for (const [name, [checks, line]] of Object.entries(cases)) await t.test(name, slow, (t) => {
    const p = hosted(t, { checks });
    refused(p, p.merge(), line);
    assert.deepEqual(p.ran(), [], "never falls back to the local gate");
  });
});

// #756 value 4 (a spec miss of its Touches): a clean behind PR is brought up to main by the merge (test/merge/merge-pipeline.test.js)
test("merge on github: a conflicting PR is refused first, before any wait", slow, (t) => {
  const p = hosted(t, { checks: both("pending") });
  refused(p, p.merge({ FAKE_GH_MERGE_REFUSE: "1" }), /conflict/i);
  assert.equal(p.waits(), 0);
  assert.deepEqual(p.ran(), []);
});

test("merge on github: a base or a head that moves during the wait stops the merge", slow, async (t) => {
  const cases = {
    base: [(n, tools) => { inRemote("update-ref", "refs/heads/main", inRemote("rev-parse", "refs/heads/later")); tools.green(); }, // #1483: only a move that no longer fits
      /base moved during the wait: run merge again/],
    head: [(n, tools) => tools.moveHead(), /PR head moved during the wait; run merge again/],
  };
  for (const [name, [on, line]] of Object.entries(cases)) await t.test(name, slow, (t) => {
    const p = hosted(t, { checks: both("pending"), on }); gitIn(p.main, "switch", "-q", "-c", "later"); fs.appendFileSync(path.join(p.main, "trickster.config.json"), "\n"); // a file that no PR may be behind on
    gitIn(p.main, "commit", "-qam", "later"); gitIn(p.main, "push", "-q", "origin", "later"); gitIn(p.main, "switch", "-q", "main");
    refused(p, p.merge(), line);
  });
});

test("merge on github: the fresh read after the wait decides: a red or unread one refuses", slow, async (t) => {
  const red = JSON.stringify({ 1: [run(LINUX), run(WINDOWS), run("lint", "fail", { workflow: "other" })] });
  for (const [name, text, line] of [["red", red, /lint/], ["unread", "not json", /PR checks not read/]]) await t.test(name, slow, (t) => {
    const p = hosted(t, { checks: both("pending") });
    // the first read after the wait began is the wait's own green one; every later read gets `text`
    const router = path.join(p.dir, "checks router.js");
    fs.writeFileSync(router, `const fs = require("node:fs"), args = process.argv.slice(2), file = process.env.FAKE_GH_FILE;
if (args[0] === "pr" && args[1] === "checks" && fs.existsSync(file + ".waits")) {
  if (fs.existsSync(file + ".seen")) fs.writeFileSync(file + ".checks", ${JSON.stringify(text)});
  else { fs.writeFileSync(file + ".seen", ""); fs.writeFileSync(file + ".checks", ${JSON.stringify(JSON.stringify({ 1: both() }))}); }
}
require(${JSON.stringify(path.join(ROOT, "test", "helpers", "fake-gh.js"))});
`);
    p.env.TRICKSTER_GH = router;
    refused(p, p.merge(), line);
    assert.equal(p.waits(), 1);
  });
});

test("merge: the base's config decides the route, never the checkout's", slow, (t) => {
  const local = gating(t, { template: tpls });
  local.commit("A/input.txt", "two"); local.publish();
  const config = (p, prGate) => put(p.wt, "trickster.config.json", JSON.stringify({ ...read(path.join(p.wt, "trickster.config.json")), prGate }));
  config(local, GITHUB); // uncommitted: the checkout says github, the base local
  merged(local, local.merge());
  assert.ok(local.ran().includes("A"), "base local: localGate");
  const hub = hosted(t);
  config(hub, { ci: "local" });
  merged(hub, hub.merge());
  assert.deepEqual(hub.ran(), [], "base github: no localGate");
});

// --- value 4: the fallback to the local gate, and the workflow check ---------------------------------------------
const OTHER = "name: other\non: pull_request\njobs:\n  lint:\n    runs-on: ubuntu-latest\n    steps: []\n";
test("merge on github: a workflow or config edit forces strict CI proof and also runs the base's lanes (#870 values 2, 4)", slow, async (t) => {
  const config = (p) => JSON.stringify({ ...read(path.join(p.wt, "trickster.config.json")), project: { name: "renamed" } });
  const cases = {
    "a workflow file": { files: { ".github/workflows/x.yml": OTHER }, risky: true },
    "another letter case": { files: { ".GitHub/notes.txt": "x" } },
    "trickster.config.json": { change: (p) => p.commit("trickster.config.json", config(p)), risky: true },
    "a rename out of .github/": { base: { ".github/notes.txt": "kept" }, files: {}, change: (p) => { fs.mkdirSync(path.join(p.wt, "docs"), { recursive: true }); gitIn(p.wt, "mv", ".github/notes.txt", "docs/notes.txt"); gitIn(p.wt, "commit", "-qm", "move"); } },
  };
  for (const [name, { change, risky, ...options }] of Object.entries(cases)) await t.test(name, slow, (t) => {
    const p = hosted(t, { ...options, checks: [...both(), run("lint", "pending", { workflow: "other" })] });
    if (change) { change(p); p.sha = p.open(); }
    if (risky) secured(p); // #677 spec miss: a risky path is strict, it needs its story's security APPROVED
    merged(p, p.merge()); // the generated required runs decide; the unrelated pending check is not waited for
    assert.ok(p.ran().length > 0, "the base's lanes ran too (#870, owner 10-12)");
    assert.equal(p.waits(), 0);
  });
});

test("merge on github: a fallback PR is still blocked by any red check of another workflow and by a pending required one", slow, (t) => {
  const p = hosted(t, { files: { ".github/workflows/x.yml": OTHER }, checks: [run("lint", "fail", { workflow: "other" })] });
  refused(p, p.merge(), /lint fail/);
  p.checks([run(LINUX, "pending")]);
  secured(p); // #739: whichever gate comes first, only the pending check is left to refuse
  refused(p, p.run("merge", ["1", "--no-wait"]), /not done[\s\S]*check \(ubuntu-latest\) pending/);
});

test("merge on github: a CI workflow that differs from the generated one, or a look-alike job, is refused", slow, async (t) => {
  const alike = OTHER.replace("  lint:\n", `  lint:\n    name: ${LINUX}\n`);
  const cases = {
    "the base's differs": [{ base: { [FLOW]: OTHER } }, /the CI workflow differs from the generated one: run trickster setup\/update/],
    "the base has none": [{ flow: false }, /the CI workflow differs from the generated one: run trickster setup\/update/],
    "the PR edits it": [{ files: { [FLOW]: OTHER } }, /CI workflow|trickster-ci\.yml/],
    "the PR adds a job named like a required check": [{ files: { ".github/workflows/alike.yml": alike } }, /alike\.yml/],
  };
  for (const [name, [options, line]] of Object.entries(cases)) await t.test(name, slow, (t) => {
    const p = hosted(t, options);
    refused(p, p.merge(), line);
  });
});

test("merge on github: a generated workflow and untouched base matrix names or required job ids merge", slow, (t) => {
  assert.ok(flowText(), `setup wrote no ${FLOW}`);
  const text = OTHER.replace("  lint:", "  check:\n    name: docs (${{ matrix.v }})");
  const p = hosted(t, { base: { ".github/workflows/docs.yml": text } });
  merged(p, p.merge());
  assert.deepEqual(p.ran(), [], "no localGate");
});

// --- value 5: the dev channel ------------------------------------------------------------------------------------
/** A dev-channel project on the github route with PR #1 green at its head; the Version commit's checks start pending */
function dev(t, on, pr = {}, extra = {}) {
  const p = train(t, [pr], { dev: true, prGate: GITHUB, base: flowFiles(), template: tpls, ...extra });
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
  fastClock(p, on);
  return p;
}

// #953 (docs/features/ship-and-merge.md): the version number starts no second check; the PR head's green is carried
test("dev merge on github: the version commit carries the PR head's green: pushed, its checks pending, merged pinned to it; no status, no lane", slow, (t) => {
  const p = dev(t);
  const result = p.merge();
  assert.equal(result.status, 0, p.say(result));
  assert.deepEqual(p.states(), { 1: "MERGED" });
  assert.equal(p.waits(), 0, "no second wait");
  const head = p.merges()[0].head;
  assert.match(p.remoteGit("log", "-1", "--format=%s", head), /^Version /);
  const call = p.calls().find((args) => args[1] === "merge");
  assert.equal(call[call.indexOf("--match-head-commit") + 1], head);
  assert.deepEqual(posts(p), []);
  assert.deepEqual(p.ran(), []);
});

// the old head's green still never counts for a version commit that changed more than the number: main bumped the version
// files and changed package.json in a second place, so the merge-in is no version-only change (it waits for its own checks)
test("dev merge on github: the old head's green does not count for a version commit that changes a version file in a second place", slow, (t) => {
  const p = dev(t, undefined, {}, { behind: true });
  put(p.main, "package.json", `${JSON.stringify({ name: "shop", version: "0.1.3-dev.1", description: "changed on main" }, null, 2)}\n`);
  p.git("add", "-A"); p.git("commit", "-qm", "base: package.json"); p.git("push", "-q", "origin", "main");
  const result = p.merge();
  assert.equal(result.status, 1, p.say(result));
  assert.match(p.say(result), /CI still running after 3 min/);
  assert.deepEqual(p.states(), { 1: "OPEN" });
});

// #733 (docs/features/ship-and-merge.md): the fallback keeps no lane evidence, so a lane that runs on the PR head
// and again on the Version commit runs twice; the dev channel gates once, on the Version commit
test("dev merge with a workflow edit runs each lane once, in one gate, on the Version commit (#733, #870)", slow, (t) => {
  const p = dev(t, undefined, { files: { ".github/workflows/x.yml": OTHER, "A/pr1.txt": "change 1\n" } });
  secured(p, { branch: "feature/pr1", sha: p.heads[0], add: false });
  fs.writeFileSync(`${p.file}.version-green`, ""); // the fallback demands no required check, an other pending one is not waited for
  const result = p.merge();
  assert.equal(result.status, 0, p.say(result));
  assert.deepEqual(p.states(), { 1: "MERGED" });
  const ran = p.ran().sort();
  assert.ok(ran.length > 0, "localGate ran");
  assert.deepEqual(ran, [...new Set(ran)], "no lane ran twice");
  assert.equal((result.stdout.match(/^Merge gate: PR #\d+ at /gm) || []).length, 1, "one gate line");
  assert.match(p.remoteGit("log", "-1", "--format=%s", p.merges()[0].head), /^Version /);
});

test("a config edit that drops a lane is refused by the base's lane run, with its CI green (#870, owner 10-12)", slow, (t) => {
  const p = hosted(t, { checks: both() });
  const file = path.join(p.wt, "trickster.config.json"), raw = read(file);
  p.commit("A/input.txt", "BROKEN");
  p.commit("trickster.config.json", JSON.stringify({ ...raw, lanes: raw.lanes.filter((lane) => lane.name !== "A") }));
  p.sha = p.open(); secured(p);
  refused(p, p.merge(), /A: red/);
  assert.ok(p.ran().includes("A"), "the base's lane A ran on the head");
});
