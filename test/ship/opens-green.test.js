// #1282 Part B (docs/specs/first-check-green.md, value 3), journey opens-green: a ship without a green GitHub check at the head
// keeps the pull request a draft, and whoever reads that commit's run as green opens it. Real commands, a real git remote, the
// fake gh (test/helpers/fake-gh-draft.js; fake-gh-vars.js for the CI systems). FAKE_GH_READY_DOWN: `pr ready` fails.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world, read, put } = require("../helpers/next-step");
const { ROOT, gitIn } = require("../helpers/project");
const { claudeHome, laneLock, VERSION_FILES } = require("../helpers/dev-pin");
const { fastClock } = require("../helpers/ci-clock");
const { autoMergeOn } = require("../helpers/switch");
const { savedPin, publicEnv, flowFiles } = require("../helpers/ci-flow");
const { built } = require("../helpers/opens-green");

const T = { timeout: 240000 };
const DRAFT = /draft until its check is green/;
const OPENED = /PR 1 opened: its check is green/;
const NEVER = /PR 1 is a draft: ship it first/;
const WAITS = /PR 1 is a draft until its check is green/;

test("no check at the commit: a linked draft, exit 0; the watch reads the run green and opens it once; an opened one stays open", T, async (t) => {
  const p = built(t);
  const said = p.ship();
  assert.ok(p.calls().some((args) => args[0] === "pr" && args[1] === "create" && args.includes("--draft")), "created as a draft");
  assert.equal(p.pr().isDraft, true);
  assert.match(said, DRAFT);
  assert.equal(p.item().link.pr, 1, "linked to the story");
  assert.equal(p.readies(), 0);
  p.checks("pass");
  assert.match(await p.watched(), OPENED);
  assert.equal(p.pr().isDraft, false);
  p.next();
  assert.equal(p.readies(), 1, "opened once");
  p.checks("pending");
  p.work("three");
  assert.doesNotMatch(p.ship(), DRAFT, "an open pull request stays open");
  assert.ok(!p.calls().some((args) => args.includes("--undo")));
});

test("merge reads the run green first: it opens the draft instead of refusing it", T, (t) => {
  const p = built(t);
  p.ship();
  assert.equal(p.pr().isDraft, true);
  p.checks("pass");
  const merge = p.run("merge", ["1"], { cwd: p.main });
  assert.match(p.say(merge), OPENED);
  assert.doesNotMatch(p.say(merge), NEVER);
  assert.equal(p.pr().isDraft, false);
  assert.equal(p.readies(), 1);
});

test("a red run leaves the draft a draft; merge treats it like an open pull request, not like one never shipped", T, async (t) => {
  const p = built(t);
  p.ship();
  p.checks("fail");
  const watched = await p.watched();
  assert.match(watched, /run red/);
  assert.doesNotMatch(watched, WAITS, "nothing to do with a waiting draft: the watch says nothing (#1375)");
  assert.match(p.next(), WAITS, "next names it");
  const merge = p.run("merge", ["1"], { cwd: p.main });
  assert.notEqual(merge.status, 0, p.say(merge));
  assert.doesNotMatch(p.say(merge), NEVER);
  assert.equal(p.pr().isDraft, true);
  assert.equal(p.readies(), 0);
});

test("green at another commit or from this PC does not open it; a green GitHub check at the head opens it at the ship", T, (t) => {
  const p = built(t);
  p.row({ kind: "check", on: "github", status: "green", story: "1", sha: "a".repeat(40) });
  p.row({ kind: "check", status: "green", story: "1", sha: p.head() });
  assert.match(p.ship(), DRAFT);
  assert.equal(p.pr().isDraft, true);
  p.row({ kind: "check", on: "github", status: "green", story: "1", sha: p.head() });
  assert.doesNotMatch(p.ship(), DRAFT);
  assert.equal(p.pr().isDraft, false);
});

test("opening fails: one line, the draft stays, and the next reader opens it", T, async (t) => {
  const p = built(t);
  p.ship();
  p.checks("pass");
  p.env.FAKE_GH_READY_DOWN = "1";
  assert.match(await p.watched(), /PR 1.*not opened|not opened.*PR 1|opening PR 1 failed/i);
  assert.equal(p.pr().isDraft, true);
  delete p.env.FAKE_GH_READY_DOWN;
  assert.match(p.next(), OPENED);
  assert.equal(p.pr().isDraft, false);
});

test("more systems on an open pull request than on a draft: the ship sets the full-check label on the draft at once", T, (t) => {
  const names = ["check (ubuntu-latest)", "check (windows-latest)"];
  const p = built(t, { prGate: { ci: "github", requiredChecks: names } }, "fake-gh-vars.js");
  fs.writeFileSync(`${p.file}.vars`, JSON.stringify({ TRICKSTER_CI_SYSTEMS: JSON.stringify({ pr: ["linux", "windows"], build: ["linux"] }) }));
  p.pull([]);
  put(p.dir, "github.json", JSON.stringify([{ ...p.pr(), isDraft: true, labels: [] }])); // the builder's draft
  p.ship();
  assert.ok(p.calls().some((args) => args.includes("--add-label") && args.includes("trickster-full-check")), "label set");
  assert.equal(p.pr().isDraft, true);
  assert.equal(p.readies(), 0);
});

test("the watch and merge read green together: the draft opens once", { timeout: 120000 }, async (t) => {
  const p = built(t);
  p.ship();
  p.checks("pass");
  const watched = p.watched();
  const merge = p.run("merge", ["1", "--no-wait"], { cwd: p.main });
  const output = `${p.say(merge)}\n${await watched}`;
  assert.match(output, OPENED);
  assert.equal(p.readies(), 1);
  assert.equal(p.pr().isDraft, false);
});

test("opened by hand: a later reader leaves it open and makes no ready call", { timeout: 120000 }, async (t) => {
  const p = built(t);
  p.ship();
  put(p.dir, "github.json", JSON.stringify([{ ...p.pr(), isDraft: false }]));
  p.checks("pass");
  await p.watched();
  p.next();
  assert.equal(p.readies(), 0);
  assert.equal(p.pr().isDraft, false);
});

test("a part's green GitHub row opens at ship; an unshipped draft still gets the original refusal", { timeout: 120000 }, (t) => {
  const p = built(t);
  p.pull([]);
  put(p.dir, "github.json", JSON.stringify([{ ...p.pr(), isDraft: true }]));
  const refused = p.run("merge", ["1", "--no-wait"], { cwd: p.main });
  assert.match(p.say(refused), NEVER);
  p.row({ kind: "check", on: "github", status: "green", sha: p.head(), part: "A" });
  p.ship();
  assert.equal(p.readies(), 1);
  assert.equal(p.pr().isDraft, false);
});

// #1427 (docs/specs/big-story-in-parts.md, First ship): the PR is not linked to the story yet at its first ship
test("a first ship with part steps open leaves the draft a draft, green or not", { timeout: 120000 }, (t) => {
  const p = built(t);
  p.story("set", "1", "--done-when", "The change works");
  for (const part of ["A", "B"]) p.story("step", "add", "1", "task", `Part ${part}: the ${part} half`, "--serves", "1");
  p.row({ kind: "check", on: "github", status: "green", story: "1", sha: p.head() });
  assert.ok(!p.item().link.pr, "not linked before the ship");
  const done = p.run("ship", [...p.args, "--story", "1", "--part", "A"]);
  assert.equal(done.status, 0, p.say(done));
  assert.equal(p.pr().isDraft, true, p.say(done));
  assert.equal(p.readies(), 0);
});

test("a green-looking required check from another commit never opens the draft", { timeout: 120000 }, async (t) => {
  const p = built(t);
  p.work("changed");
  p.commit("A/ci-badsha", "wrong run head\n");
  p.fact(1, "built", { branch: "feature/x", commit: p.head() });
  p.ship();
  p.checks("pass");
  await p.watched();
  p.next();
  assert.equal(p.readies(), 0);
  assert.equal(p.pr().isDraft, true);
});

test("an opened one put back to draft is never opened again: merge refuses it, next leaves it, only a new ship takes it up", { timeout: 120000 }, async (t) => {
  const p = built(t);
  p.ship();
  p.checks("pass");
  await p.watched();
  assert.equal(p.readies(), 1);
  put(p.dir, "github.json", JSON.stringify([{ ...p.pr(), isDraft: true }])); // a person holds it
  const merge = p.run("merge", ["1", "--no-wait"], { cwd: p.main });
  assert.match(p.say(merge), NEVER);
  p.next();
  assert.equal(p.readies(), 1, "no second pr ready");
  assert.equal(p.pr().isDraft, true);
  p.ship();
  assert.equal(p.pr().isDraft, false, "a new ship opens it");
});

test("a push that was no ship: next says ship again, and the unshipped head is never opened", { timeout: 120000 }, (t) => {
  const p = built(t);
  p.ship();
  p.work("pushed by a fixer");
  gitIn(p.wt, "push", "-q", "origin", "feature/x");
  put(p.dir, "github.json", JSON.stringify([{ ...p.pr(), headRefOid: p.head() }]));
  p.row({ kind: "check", on: "github", status: "green", sha: p.head() });
  assert.match(p.next(), /PR 1 is a draft and its branch moved since the ship: ship again/);
  assert.equal(p.readies(), 0);
  assert.equal(p.pr().isDraft, true);
});

/** #1157, journey merge-waits (docs/specs/finish-command.md): the dev channel, a shipped draft whose check is still running.
 *  The PR's own head turns green during the merge's wait; the Version commit's check stays pending for good. */
function waiting(t) {
  const p = world(t, { extra: { channel: "dev" } });
  p.git("config", "core.autocrlf", "false");
  for (const file of VERSION_FILES) put(p.wt, file, `${JSON.stringify({ name: "shop", version: "0.1.2" }, null, 2)}\n`);
  for (const [file, content] of Object.entries(flowFiles())) put(p.wt, file, content); // a dev project on the GitHub route has the generated workflow
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "base: version files");
  p.git("merge", "-q", "--ff-only", "feature/x"); p.git("push", "-q", "origin", "main");
  p.git("tag", "v0.1.2"); p.git("tag", "v0.1.2-dev.1"); p.git("push", "-q", "origin", "--tags");
  // the merge's update of the main checkout: skipped by the parked lane lock, never the real claude
  const home = claudeHome(t, { main: p.main, from: "0.1.2", to: "0.1.3-dev.1" });
  laneLock(home.home, p.main);
  savedPin(p.main);
  Object.assign(p.env, publicEnv(), home.env, { FAKE_GH_FOLLOW: "1", FAKE_GH_MERGE_COMMIT: "1" });
  p.work("two"); p.idle();
  p.head0 = p.head();
  p.fact(1, "built", { branch: "feature/x", commit: p.head0 });
  p.tip = () => gitIn(p.dir, "--git-dir", p.remote, "rev-parse", "refs/heads/feature/x").trim(); p.pr = () => read(p.file)[0];
  p.readies = () => p.calls().filter((args) => args[0] === "pr" && args[1] === "ready").length;
  // GitHub's checks: green only at the shipped head, and only once the merge has started to wait
  const router = path.join(p.dir, "checks router.js");
  fs.writeFileSync(router, `const fs = require("node:fs"), { execFileSync } = require("node:child_process"), args = process.argv.slice(2), file = process.env.FAKE_GH_FILE;
if (args[0] === "pr" && args[1] === "checks") {
  const head = execFileSync("git", ["--git-dir", process.env.FAKE_GH_REMOTE, "rev-parse", "refs/heads/feature/x"], { encoding: "utf8" }).trim();
  const green = head === ${JSON.stringify(p.head0)} && fs.existsSync(file + ".parent-green");
  fs.writeFileSync(file + ".checks", JSON.stringify({ 1: [{ ...${JSON.stringify(p.check("pending"))}, bucket: green ? "pass" : "pending" }] }));
}
require(${JSON.stringify(path.join(ROOT, "test", "helpers", "fake-gh-draft.js"))});
`);
  p.env.TRICKSTER_GH = router;
  const shipped = p.run("ship", [...p.args, "--story", "1"]);
  assert.equal(shipped.status, 0, p.say(shipped));
  assert.equal(p.pr().isDraft, true, "shipped as a draft");
  p.fact(1, "approved", { sha: p.head0 }, 0, "reviewer");
  autoMergeOn(p);
  fastClock(p, (n, tools) => tools.mark(".parent-green"));
  p.merge = () => p.run("merge", ["1", "--auto"], { cwd: p.main });
  return p;
}

test("merge --auto on a draft whose check is still running waits, opens the draft and merges in one run", T, (t) => {
  const p = waiting(t);
  const run = p.merge();
  assert.ok(p.waits() > 0, `the merge waited for the check\n${p.say(run)}`);
  assert.equal(run.status, 0, p.say(run));
  assert.match(p.say(run), OPENED);
  assert.doesNotMatch(p.say(run), DRAFT);
  assert.equal(p.readies(), 1);
  assert.equal(p.pr().state, "MERGED");
  assert.equal(gitIn(p.dir, "--git-dir", p.remote, "rev-parse", `${p.pr().mergeCommit.oid}^2^`).trim(), p.head0, "the merged head is one Version commit on the shipped one");
});

test("merge refuses a draft it cannot open: says why and pushes nothing; the same command again merges", T, (t) => {
  const p = waiting(t);
  p.env.FAKE_GH_READY_DOWN = "1";
  const refused = p.merge();
  assert.notEqual(refused.status, 0, p.say(refused));
  assert.match(p.say(refused), /PR 1 not opened:.*HTTP 502/);
  assert.equal(p.tip(), p.head0, "no Version commit on the PR's branch");
  assert.equal(p.pr().isDraft, true);
  assert.equal(p.pr().state, "OPEN");
  delete p.env.FAKE_GH_READY_DOWN;
  const again = p.merge();
  assert.equal(again.status, 0, p.say(again));
  assert.equal(p.pr().state, "MERGED");
});
