// #866 (docs/specs/merge-without-catch-up.md, Test plan 2, 5, 6): the merge gate on the github route accepts a PR that is
// behind its base when `merge.behindOk` is "clean" and the PR and main share no file, and refuses with today's text
// otherwise. Fixtures: test/helpers/ci-hosted.js (fake gh, a bare remote, green required runs) and the dev merge's
// router of test/ci-route-merge.test.js. Rule tests: test/unit/behind-ok.test.js.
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

const slow = { timeout: 240000 };
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const lines = (text) => Array.from({ length: 20 }, (_, at) => `${text} ${at + 1}`).join("\n") + "\n";
const BEHIND = /behind main: merge it in, CI runs again/;
const ACCEPTED = /behind main accepted: clean merge, \d+ PR files, base [0-9a-f]{7}/g;
const clean = { config: { template: tpls, merge: { behindOk: "clean" } } };
/** the PR edits line 1 of A/shared.txt; `onBase` later edits line 20 (a clean merge that shares a path) */
const shared = { base: { "A/shared.txt": lines("line") }, files: { "A/shared.txt": lines("line").replace("line 1\n", "line 1 by the PR\n") } };

test("clean: the accepted line is printed once, names the PR files and the base sha, and the merge pins the PR's own head", slow, (t) => {
  const p = hosted(t, clean);
  p.onBase("B/base.txt", "moved");
  const run = p.merge();
  merged(p, run);
  assert.equal((run.stdout.match(ACCEPTED) || []).length, 1, p.say(run));
  assert.match(run.stdout, new RegExp(`base ${gitIn(p.dir, "--git-dir", p.remote, "rev-parse", "--short=7", "refs/heads/main").trim()}`));
  const call = p.calls().find((args) => args[1] === "merge");
  assert.equal(call[call.indexOf("--match-head-commit") + 1], p.sha, "no merge-in: the PR's own head merges");
});

test("clean: an overlapping path (a clean merge) is refused with today's text, nothing merges", slow, (t) => {
  const p = hosted(t, { ...clean, ...shared });
  p.onBase("A/shared.txt", lines("line").replace("line 20\n", "line 20 by main\n"));
  refused(p, p.merge(), BEHIND);
});

test("off (the default) refuses a disjoint behind PR as today, and says nothing of acceptance", slow, (t) => {
  const p = hosted(t, { config: { template: tpls } });
  p.onBase("B/base.txt", "moved");
  const run = p.merge();
  refused(p, run, BEHIND);
  assert.doesNotMatch(p.say(run), /accepted/);
});

test("clean: a risky path, the CI workflow or trickster.config.json on main forces the merge-in, as today", slow, async (t) => {
  for (const file of [".github/workflows/other.yml", "trickster.config.json", "scripts/hooks/guard.js"]) await t.test(file, slow, (t) => {
    const p = hosted(t, clean);
    p.onBase(file, file.endsWith(".json") ? "{}\n" : "x\n");
    refused(p, p.merge(), BEHIND);
  });
});

test("clean: three behind merges in a row with no green main run: the fourth waits (refused with today's text)", slow, (t) => {
  const p = hosted(t, clean);
  for (const n of [1, 2, 3]) appendFact(path.join(p.state, "facts.jsonl"), { story: String(n), kind: "merged", by: "merge", via: "merge", data: { pr: n, behind: true } });
  p.onBase("B/base.txt", "moved");
  refused(p, p.merge(), BEHIND);
});

test("clean: the PR's own config cannot switch it on: the base's config judges", slow, (t) => {
  const p = hosted(t, { config: { template: tpls } });
  const file = path.join(p.wt, "trickster.config.json"), config = JSON.parse(fs.readFileSync(file, "utf8"));
  p.commit("trickster.config.json", `${JSON.stringify({ ...config, merge: { behindOk: "clean" } }, null, 2)}\n`);
  p.sha = p.open();
  p.onBase("B/base.txt", "moved");
  refused(p, p.merge(), BEHIND);
});

test("clean: a fork PR is refused (never accepted behind)", slow, (t) => {
  const p = hosted(t, clean);
  p.onBase("B/base.txt", "moved");
  put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr) => ({ ...pr, isCrossRepository: true }))));
  const run = p.merge();
  assert.equal(run.status, 1, p.say(run));
  assert.doesNotMatch(p.say(run), ACCEPTED);
  assert.equal(p.merged(), false);
});

test("race: main moves again during the wait: the second call re-judges the new base and prints one accepted line for it", slow, (t) => {
  const p = hosted(t, { ...clean, checks: both("pending"), on: (n, tools) => { if (n === 1) tools.moveBase(); if (n === 2) tools.green(); } });
  p.onBase("B/base.txt", "moved");
  const run = p.merge();
  merged(p, run);
  const main = gitIn(p.dir, "--git-dir", p.remote, "rev-parse", "--short=7", "refs/heads/main").trim();
  assert.deepEqual(run.stdout.match(ACCEPTED).map((line) => line.slice(-7)), [main], p.say(run));
});

test("race: the head moves during the wait: headMoved, not behind", slow, (t) => {
  const p = hosted(t, { ...clean, checks: both("pending"), on: (n, tools) => { if (n === 1) tools.moveHead(); } });
  p.onBase("B/base.txt", "moved");
  refused(p, p.merge(), /PR head moved during the wait; run merge again/);
});

/** the dev channel (as test/ci-route-merge.test.js `dev`): PR #1 green at its head, the Version commit's checks start pending */
function dev(t, on) {
  const p = train(t, [{}], { dev: true, behind: true, prGate: GITHUB, base: flowFiles(), template: tpls });
  const file = path.join(p.main, "trickster.config.json"), config = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...config, merge: { behindOk: "clean" } }, null, 2));
  p.git("add", "-A"); p.git("commit", "-qm", "base: behindOk"); p.git("push", "-q", "origin", "main");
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

test("dev channel: an accepted behind head gets its Version commit directly on it, with no merge of the base into the branch", slow, (t) => {
  const p = dev(t, (n, tools) => { if (n === 2) tools.mark(".version-green"); });
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const tip = p.remoteGit("rev-parse", "refs/heads/feature/pr1");
  assert.match(p.remoteGit("log", "-1", "--format=%s", tip), /^Version /);
  assert.equal(p.remoteGit("rev-parse", `${tip}^`), p.heads[0], "the Version commit's only parent is the PR's own head");
  assert.equal(p.remoteGit("rev-list", "--parents", "-n", "1", tip).split(" ").length, 2, "one parent: no merge commit");
});
