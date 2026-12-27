// #866 (docs/specs/merge-without-catch-up.md, Test plan 2, 5, 6): the merge gate on the github route accepts a PR that is
// behind its base when `merge.behindOk` is "clean" and the PR and main share no file, and refuses with today's text
// otherwise. Fixtures: test/helpers/ci-hosted.js (fake gh, a bare remote, green required runs) and the dev merge's
// router of test/merge/ci-route-merge.test.js. Rule tests: test/unit/behind-ok.test.js.
// Lasting (owner rule #869): every test here; none proves only the migration.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, ROOT, templateSet } = require("../helpers/project");
const { train } = require("../helpers/merge-train");
const { put, read } = require("../helpers/ship");
const { fastClock, both } = require("../helpers/ci-clock");
const { savedPin, publicEnv, flowFiles } = require("../helpers/ci-flow");
const { appendFact } = require("../../scripts/story/facts");
const { GITHUB, hosted, refused, merged } = require("../helpers/ci-hosted");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const lines = (text) => Array.from({ length: 20 }, (_, at) => `${text} ${at + 1}`).join("\n") + "\n";
const BEHIND = /behind main: merge it in, CI runs again/;
const ACCEPTED = /behind main accepted: clean merge, \d+ PR files, base [0-9a-f]{7}/g;
const clean = { config: { template: tpls, merge: { behindOk: "clean" } } };
/** the PR edits line 1 of A/shared.txt; `onBase` later edits line 20 (a clean merge that shares a path) */
const shared = { base: { "A/shared.txt": lines("line") }, files: { "A/shared.txt": lines("line").replace("line 1\n", "line 1 by the PR\n") } };

test("clean: the accepted line is printed once, names the PR files and the base sha, and the merge pins the PR's own head", { timeout: 240000 }, (t) => {
  const p = hosted(t, clean);
  p.onBase("B/base.txt", "moved");
  const run = p.merge();
  merged(p, run);
  assert.equal((run.stdout.match(ACCEPTED) || []).length, 1, p.say(run));
  assert.match(run.stdout, new RegExp(`base ${gitIn(p.dir, "--git-dir", p.remote, "rev-parse", "--short=7", "refs/heads/main").trim()}`));
  const call = p.calls().find((args) => args[1] === "merge");
  assert.equal(call[call.indexOf("--match-head-commit") + 1], p.sha, "no merge-in: the PR's own head merges");
});

test("clean: an overlapping path (a clean merge) is refused, the line says why, nothing merges", { timeout: 240000 }, (t) => {
  const p = hosted(t, { ...clean, ...shared });
  p.onBase("A/shared.txt", lines("line").replace("line 20\n", "line 20 by main\n"));
  refused(p, p.merge(), /behind main: merge it in, CI runs again \(main also changes A\/shared\.txt\)/); // smoother-work.md value 9
});

// #756 value 4 (a spec miss of its Touches): off, a clean behind PR is no longer refused: the merge brings main in itself
test("off (the default) brings a disjoint behind PR up to main itself, and says nothing of acceptance", { timeout: 240000 }, (t) => {
  const p = hosted(t, { config: { template: tpls } });
  p.onBase("B/base.txt", "moved");
  const run = p.merge({ FAKE_GH_FOLLOW: "1" });
  merged(p, run);
  assert.doesNotMatch(p.say(run), /accepted/);
});

test("clean: a risky path, the CI workflow or trickster.config.json on main forces the merge-in, as today", { timeout: 240000 }, async (t) => {
  for (const file of [".github/workflows/other.yml", "trickster.config.json", "scripts/hooks/guard.js"]) await t.test(file, { timeout: 240000 }, (t) => {
    const p = hosted(t, clean);
    p.onBase(file, file.endsWith(".json") ? `${fs.readFileSync(path.join(p.main, file), "utf8")}\n` : "x\n");
    refused(p, p.merge(), BEHIND);
  });
});

test("clean: three behind merges in a row with no green main run: the fourth waits (refused with today's text)", { timeout: 240000 }, (t) => {
  const p = hosted(t, clean);
  for (const n of [1, 2, 3]) appendFact(path.join(p.state, "facts.jsonl"), { story: String(n), kind: "merged", by: "merge", via: "merge", data: { pr: n, behind: true } });
  p.onBase("B/base.txt", "moved");
  refused(p, p.merge(), BEHIND);
});

test("clean: the PR's own config cannot switch it on: the base's config judges", { timeout: 240000 }, (t) => {
  const p = hosted(t, { config: { template: tpls } });
  const file = path.join(p.wt, "trickster.config.json"), config = JSON.parse(fs.readFileSync(file, "utf8"));
  p.commit("trickster.config.json", `${JSON.stringify({ ...config, merge: { behindOk: "clean" } }, null, 2)}\n`);
  p.sha = p.open();
  p.onBase("B/base.txt", "moved");
  const run = p.merge({ FAKE_GH_FOLLOW: "1" }); // #756 value 4 (a spec miss of its Touches): off in the base, a behind PR is merged up by the merge, never "accepted"
  assert.match(p.say(run), /merged it in|touches trickster\.config\.json \(strict\)/);
  assert.doesNotMatch(p.say(run), /accepted/);
});

test("clean: a fork PR is refused (never accepted behind)", { timeout: 240000 }, (t) => {
  const p = hosted(t, clean);
  p.onBase("B/base.txt", "moved");
  put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr) => ({ ...pr, isCrossRepository: true }))));
  const run = p.merge();
  assert.equal(run.status, 1, p.say(run));
  assert.doesNotMatch(p.say(run), ACCEPTED);
  assert.equal(p.merged(), false);
});

test("race: main moves again during the wait: the second call re-judges the new base and prints one accepted line for it", { timeout: 240000 }, (t) => {
  const p = hosted(t, { ...clean, checks: both("pending"), on: (n, tools) => { if (n === 1) tools.moveBase(); if (n === 2) tools.green(); } });
  p.onBase("B/base.txt", "moved");
  const run = p.merge();
  merged(p, run);
  const main = gitIn(p.dir, "--git-dir", p.remote, "rev-parse", "--short=7", "refs/heads/main").trim();
  assert.deepEqual(run.stdout.match(ACCEPTED).map((line) => line.slice(-7)), [main], p.say(run));
});

test("race: the head moves during the wait: headMoved, not behind", { timeout: 240000 }, (t) => {
  const p = hosted(t, { ...clean, checks: both("pending"), on: (n, tools) => { if (n === 1) tools.moveHead(); } });
  p.onBase("B/base.txt", "moved");
  refused(p, p.merge(), /PR head moved during the wait; run merge again/);
});

/** the dev channel (as test/merge/ci-route-merge.test.js `dev`): PR #1 green at its head, the Version commit's checks start pending */
function dev(t, on, bump = true) {
  const p = train(t, [{}], { dev: true, behind: bump, prGate: GITHUB, base: flowFiles(), template: tpls, merge: { behindOk: "clean" } });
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
  if (!bump) { // main moves, but its version files stay: the Version commit of the PR cannot clash
    put(p.main, "B/base.txt", "base moved\n"); p.git("add", "-A"); p.git("commit", "-qm", "base: moved"); p.git("push", "-q", "origin", "main");
  }
  fastClock(p, on);
  return p;
}

// #953 (docs/specs/one-check-per-merge.md): the Version commit carries the PR head's green, so neither merge waits again.
// With merge.behindOk off the old rule stays (test/ship/one-check-merge.test.js).
test("dev channel: main bumped the version files: main is merged in first (case b), then the Version commit carries the green, the mark is left", { timeout: 240000 }, (t) => {
  const p = dev(t);
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const tip = p.remoteGit("rev-parse", "refs/heads/feature/pr1");
  assert.match(p.remoteGit("log", "-1", "--format=%s", tip), /^Version /);
  assert.equal(p.remoteGit("rev-list", "--parents", "-n", "1", `${tip}^`).split(" ").length, 3, "the base was merged into the head first");
  assert.equal(p.waits(), 0, "no second wait");
  assert.match(run.stdout, /^Version commit [0-9a-f]{7,40}: checks carried from [0-9a-f]{7,40}, only the version number changed, main merged in \(no shared file\)\r?$/m);
  assert.ok(require("../../scripts/story/behind-marks").marked(p.state, 1), "the mark of a PR merged behind main");
});

test("dev channel: main did not change the version files: the Version commit goes directly on the PR's own head and carries its green", { timeout: 240000 }, (t) => {
  const p = dev(t, undefined, false);
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const tip = p.remoteGit("rev-parse", "refs/heads/feature/pr1");
  assert.match(p.remoteGit("log", "-1", "--format=%s", tip), /^Version /);
  assert.equal(p.remoteGit("rev-parse", `${tip}^`), p.heads[0], "the Version commit's only parent is the PR's own head");
  assert.equal(p.waits(), 0, "no second wait");
  assert.match(run.stdout, /^Version commit [0-9a-f]{7,40}: checks carried from [0-9a-f]{7,40}, only the version number changed\r?$/m);
});
