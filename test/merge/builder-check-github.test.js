// #956 (docs/specs/builder-check-on-github.md, Test plan, journey builder-check-github): a builder's end check on GitHub through the
// real commands, a real git remote and a fake gh run by node (test/helpers/fake-gh-draft.js on top of fake-gh.js). The contract these
// tests assume is the header of test/unit/check-github.test.js. Choices of these tests (the spec leaves them open):
//   - the wait's times are TRICKSTER_CHECK_GITHUB_TIMES, JSON in seconds { wait, start, poll }: the wait for the checks (spec: 540),
//     the wait for a run to start (120), the pause between two reads (15); here 0.4, 0.3 and 0.05, so no test waits for real;
//   - the failed jobs' log is read with `gh run view <run id> --log-failed`, the run id taken from the check's link;
//   - the green row's `base` is the sha of origin/<base> the branch was tested with; `on` is "github".
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { parallel } = require("../helpers/parallel-builds");
const { count, put } = require("../helpers/lanes");
const { gitIn, ROOT, templateSet } = require("../helpers/project");
const { NAMES, run, both } = require("../helpers/ci-clock");
const { openStore } = require("../../scripts/story/store");

const templates = templateSet(); // the git fixture built once per file (#711)
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });

const ARGS = ["--no-post", "--story", "1"];
const FIRST = /^#(?:a-)?1: Story 1 é \(draft\)$/;
const rows = (p) => fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").trim().split("\n").map(JSON.parse).filter((row) => row.kind === "check");
const prs = (p) => JSON.parse(fs.readFileSync(p.file, "utf8"));
const calls = (p, ...head) => p.calls().filter((args) => head.every((word, at) => args[at] === word));
const pushed = (p) => gitIn(p.dir, "--git-dir", p.remote, "for-each-ref", "--format=%(objectname)", "refs/heads/feature/x").trim();
const headOf = (p) => gitIn(p.wt, "rev-parse", "HEAD").trim();

/** story #1 on feature/x with one commit on B, the project on the GitHub route, the draft gh and the short waits; the setting is still off */
function draftProject(t, extra = {}) {
  const p = parallel(t, { template: templates, prGate: { ci: "github", requiredChecks: NAMES }, lint: { maxLines: 5 },
    work: { profiles: { normal: { builderCheck: "touched" } } }, ...extra });
  p.story({ files: ["B/only.txt"], branch: "feature/x", tree: false });
  p.commit("B/only.txt", "changed by story 1\n");
  p.env = { ...p.env, TRICKSTER_GH: path.join(ROOT, "test/helpers/fake-gh-draft.js"), TRICKSTER_CHECK_GITHUB_TIMES: JSON.stringify({ wait: 0.4, start: 0.3, poll: 0.05 }),
    TRICKSTER_AGENT: "", CLAUDECODE: "", CLAUDE_PROJECT_DIR: p.main };
  p.checks = (list) => put(p.dir, "github.json.checks", JSON.stringify({ 1: list }));
  p.checks(both());
  p.work = (...args) => p.run("work", args);
  p.check = (args = ARGS) => { const done = p.run("check", args); return { status: done.status, out: p.say(done) }; };
  return p;
}
/** the same, with the setting switched on by the real command */
function onGithub(t, extra) {
  const p = draftProject(t, extra);
  const set = p.work("--checks", "github");
  assert.equal(set.status, 0, p.say(set));
  return p;
}

test("work --checks github, then the builder's check: a draft opens once, GitHub's green is the row, no lane runs here, no PR fact", { timeout: 240000 }, (t) => {
  const p = draftProject(t);
  const set = p.work("--checks", "github");
  assert.equal(set.status, 0, p.say(set));
  assert.match(set.stdout, /^checks: github \(clone\)$/m);
  p.env.FAKE_GH_MERGEABLE = "1:UNKNOWN,MERGEABLE"; // unknown right after a push is read again, never taken for a conflict
  const green = p.check();
  assert.equal(green.status, 0, green.out);
  assert.equal(count(p, "B"), 0, "no lane starts on this PC");
  assert.equal(calls(p, "pr", "create").length, 1);
  assert.ok(calls(p, "pr", "create")[0].includes("--draft"));
  assert.equal(pushed(p), headOf(p));
  const [draft] = prs(p);
  assert.equal(draft.isDraft, true);
  assert.match(draft.title, FIRST);
  assert.ok(Number(fs.readFileSync(`${p.file}.mergeable`, "utf8")) >= 2, "mergeable read again");
  const row = rows(p).at(-1);
  assert.equal(row.status, "green");
  assert.equal(row.on, "github");
  assert.equal(String(row.story), "1");
  assert.equal(row.sha, headOf(p));
  assert.equal(row.base, gitIn(p.wt, "rev-parse", "origin/main").trim());
  assert.notEqual(row.dirty, true);
  assert.equal(openStore(p.main).read().items.find((one) => one.id === 1).link?.pr, undefined, "a draft is no PR fact");
  const again = p.check(); // the commit has its green run: green at once, no second draft
  assert.equal(again.status, 0, again.out);
  assert.equal(calls(p, "pr", "create").length, 1);
});

test("a red run: each failed job, the failing tests' names, at most 40 clean log lines and the run's address; a fix and the same command go green", { timeout: 240000 }, (t) => {
  const p = onGithub(t);
  const link = "https://github.com/acme/shop/actions/runs/7/job/9";
  p.checks([run(NAMES[0], "fail", { link }), run(NAMES[1])]);
  const noise = Array.from({ length: 100 }, (_, at) => `check (ubuntu-latest)\tRun tests\t2026-12-14T10:00:00.0000000Z noise line ${at}`);
  put(p.dir, "github.json.log", [...noise, "\u001b[31mnot ok 3 - the cart refuses a negative price\u001b[0m", "not ok 7 - the \u202etotal rounds up", ""].join("\n"));
  const red = p.check();
  assert.equal(red.status, 1, red.out);
  assert.match(red.out, /check \(ubuntu-latest\)/);
  assert.match(red.out, /the cart refuses a negative price/);
  assert.match(red.out, /the total rounds up/);
  assert.ok(red.out.includes(link) && /^Check RED: check \(ubuntu-latest\)\r?$/m.test(red.out), `the run's address, and the last line names the red job (#1246): ${red.out}`);
  assert.doesNotMatch(red.out, /[\u001b\u202e]/, "no hidden characters");
  const shown = red.out.match(/noise line \d+/g) || [];
  assert.ok(shown.length >= 1 && shown.length <= 40, `log lines shown: ${shown.length}`);
  assert.ok(!rows(p).some((row) => row.status === "green"), "red writes no green row");
  p.commit("B/only.txt", "the fix\n");
  p.checks(both());
  const fixed = p.check();
  assert.equal(fixed.status, 0, fixed.out);
  assert.equal(calls(p, "pr", "create").length, 1, "the same draft");
  assert.equal(pushed(p), headOf(p));
  assert.equal(rows(p).at(-1).sha, headOf(p));
});

test("not finished or not reachable: exit 3 with 'run the same command again'; the same command joins the run, no second draft", { timeout: 240000 }, (t) => {
  const p = onGithub(t);
  p.checks(both("pending"));
  const slow = p.check();
  assert.equal(slow.status, 3, slow.out);
  assert.match(slow.out, /run the same command again/);
  assert.ok(!rows(p).some((row) => row.status === "green"));
  p.env.FAKE_GH_DOWN = "1";
  const down = p.check();
  assert.equal(down.status, 3, down.out);
  assert.match(down.out, /run the same command again/);
  delete p.env.FAKE_GH_DOWN;
  p.checks(both());
  const joined = p.check();
  assert.equal(joined.status, 0, joined.out);
  assert.equal(calls(p, "pr", "create").length, 1);
  assert.equal(rows(p).at(-1).on, "github");
});

test("no run started within the wait and a conflict with the base are red (1), each with its words", { timeout: 240000 }, (t) => {
  const p = onGithub(t);
  put(p.dir, "github.json.checks", "{}");
  const none = p.check();
  assert.equal(none.status, 1, none.out);
  assert.match(none.out, /no run started/);
  p.checks(both("pending"));
  p.env.FAKE_GH_MERGEABLE = "1:CONFLICTING";
  const conflict = p.check();
  assert.equal(conflict.status, 1, conflict.out);
  assert.match(conflict.out, /resolve, commit, run again/);
  assert.ok(!rows(p).some((row) => row.status === "green"));
});

test("somebody else pushed to the branch: the push is refused and their commit stays", { timeout: 240000 }, (t) => {
  const p = onGithub(t);
  assert.equal(p.check().status, 0);
  const env = { ...process.env, GIT_AUTHOR_NAME: "o", GIT_AUTHOR_EMAIL: "o@example.test", GIT_COMMITTER_NAME: "o", GIT_COMMITTER_EMAIL: "o@example.test" };
  const remote = (...argv) => spawnSync("git", ["--git-dir", p.remote, ...argv], { encoding: "utf8", windowsHide: true, env }).stdout.trim();
  const theirs = remote("commit-tree", `${pushed(p)}^{tree}`, "-p", pushed(p), "-m", "another person's work");
  remote("update-ref", "refs/heads/feature/x", theirs);
  p.commit("B/only.txt", "mine\n");
  const refused = p.check();
  assert.equal(refused.status, 1, refused.out);
  assert.equal(pushed(p), theirs, "nothing overwritten");
  assert.ok(!calls(p).some((args) => args.includes("--force")));
});

test("a dirty tree and a red lint stop the check before any push or draft", { timeout: 240000 }, (t) => {
  const p = onGithub(t);
  put(p.wt, "B/only.txt", "edited and not committed\n");
  const dirty = p.check();
  assert.equal(dirty.status, 1, dirty.out);
  assert.match(dirty.out, /clean|commit/i);
  gitIn(p.wt, "checkout", "--", "B/only.txt");
  p.commit("B/big.js", "// 1\n// 2\n// 3\n// 4\n// 5\n// 6\n// 7\n");
  const lint = p.check();
  assert.equal(lint.status, 1, lint.out);
  assert.match(lint.out, /B\/big\.js: 7 lines \(limit 5\)/);
  assert.equal(pushed(p), "", "nothing pushed");
  assert.equal(calls(p, "pr", "create").length, 0);
});

test("--here runs the lanes on this PC once: no push, no draft", { timeout: 240000 }, (t) => {
  const p = onGithub(t);
  const here = p.check([...ARGS, "--here"]);
  assert.equal(here.status, 0, here.out);
  assert.ok(count(p, "B") > 0, "the lane ran here");
  assert.equal(pushed(p), "");
  assert.equal(calls(p, "pr", "create").length, 0);
});

test("a run for another commit and an unread run never prove green; cancelled answers 3; --all uses GitHub too", { timeout: 240000 }, (t) => {
  const p = onGithub(t);
  p.commit("A/ci-badsha", "wrong head\n");
  const wrong = p.check();
  assert.equal(wrong.status, 3, wrong.out);
  assert.ok(!rows(p).some((row) => row.status === "green"));
  p.checks(both("cancel"));
  const cancelled = p.check();
  assert.equal(cancelled.status, 3, cancelled.out);
  assert.match(cancelled.out, /run the same command again/);
  gitIn(p.wt, "rm", "A/ci-badsha"); gitIn(p.wt, "commit", "-qm", "correct head");
  p.checks(both());
  p.env.FAKE_GH_RUNS_DOWN = "1";
  const unread = p.check();
  assert.equal(unread.status, 3, unread.out);
  delete p.env.FAKE_GH_RUNS_DOWN;
  const all = p.check([...ARGS, "--all"]);
  assert.equal(all.status, 0, all.out);
  assert.equal(count(p, "B"), 0);
});

test("a draft: merge refuses it, back on the PC the check runs here and the draft stays, ship takes it (edit, then ready, no new run, the PR fact)", { timeout: 240000 }, (t) => {
  const p = onGithub(t);
  assert.equal(p.check().status, 0);
  const sha = pushed(p);
  const merge = p.run("merge", ["1"]);
  assert.equal(merge.status, 1, p.say(merge));
  assert.match(p.say(merge), /PR 1 is a draft: ship it first/);
  assert.equal(calls(p, "pr", "merge").length, 0);
  const back = p.work("--checks", "pc");
  assert.equal(back.status, 0, p.say(back));
  assert.match(back.stdout, /^checks: pc /m);
  const here = p.check();
  assert.equal(here.status, 0, here.out);
  assert.ok(count(p, "B") > 0, "the lane runs on the PC again");
  assert.equal(prs(p)[0].isDraft, true, "the open draft stays");
  const shipped = p.run("ship", [...p.args, "--story", "1"]);
  assert.equal(shipped.status, 0, p.say(shipped));
  const all = p.calls();
  const edit = all.findIndex((args) => args[0] === "pr" && args[1] === "edit" && args.includes("--title"));
  const ready = all.findIndex((args) => args[0] === "pr" && args[1] === "ready");
  assert.ok(edit >= 0 && ready > edit, "title and text first, then ready");
  assert.equal(calls(p, "pr", "create").length, 1, "ship opens no second PR");
  assert.equal(all.filter((args) => args[0] === "pr" && args[1] === "edit" && (args.includes("--add-label") || args.includes("--remove-label"))).length, 0, "unchanged labels start no second run");
  assert.equal(pushed(p), sha, "nothing pushed: the finished run counts");
  assert.equal(prs(p)[0].isDraft, false);
  assert.doesNotMatch(prs(p)[0].title, /\(draft\)/);
  assert.equal(openStore(p.main).read().items.find((one) => one.id === 1).link?.pr, 1, "the PR fact is written by ship");
});

test("#1208: a green --part check on GitHub stores its part, so it never counts as the whole story's", { timeout: 240000 }, (t) => {
  const p = onGithub(t);
  const set = (...args) => { const done = p.run("story", args); assert.equal(done.status, 0, p.say(done)); };
  set("set", "1", "--done-when", "both parts");
  for (const part of ["A", "B"]) set("step", "add", "1", "task", `Part ${part}: x`, "--serves", "1");
  const green = p.check([...ARGS, "--part", "A"]);
  assert.equal(green.status, 0, green.out);
  assert.equal(rows(p).at(-1).part, "A");
});

test("a ship without a green GitHub check keeps its draft, and merge refuses it through its gates, not as never shipped", { timeout: 120000 }, (t) => {
  const p = onGithub(t);
  p.checks(both("pending"));
  const shipped = p.run("ship", [...p.args, "--story", "1"]);
  assert.equal(shipped.status, 0, p.say(shipped));
  assert.equal(prs(p)[0].isDraft, true);
  assert.match(p.say(shipped), /draft until its check is green/);
  const merge = p.run("merge", ["1", "--no-wait"]);
  assert.notEqual(merge.status, 0, p.say(merge));
  assert.doesNotMatch(p.say(merge), /is a draft: ship it first/);
  assert.equal(calls(p, "pr", "ready").length, 0);
});

test("a token in a failing test's name is stored scrubbed", { timeout: 240000 }, (t) => {
  const p = onGithub(t);
  const token = "ghp_" + "a1B2".repeat(9);
  p.checks([run(NAMES[0], "fail", { link: "https://github.com/acme/shop/actions/runs/7/job/9" }), run(NAMES[1])]);
  put(p.dir, "github.json.log", `✖ failing tests:\ntest at a.test.js:1:1\nnot ok 3 - refuses ${token}\nnot ok 4 - keeps this name\n`);
  const red = p.check();
  assert.ok(red.status === 1 && /^Check RED: a\.test\.js\r?$/m.test(red.out), red.out);
  assert.match(JSON.stringify(rows(p).at(-1).red), /keeps this name/);
  assert.ok(!red.out.includes(token), "no token shown");
  assert.ok(!fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").includes(token), "no token in the run log");
});
