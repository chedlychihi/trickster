// Workflow gaps run 22-12, the line limit as a ratchet (docs/specs/workflow-gaps-run-22-12.md, value 26, story #1172): a file
// over `lint.maxLines` on the base's tip passes with no more lines than there, in pre-commit, the builder's end check and both
// merge gates. Real hooks and CLI, a fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet, saveCopy, gitIn, tryGit, minimalConfig, ROOT } = require("../helpers/project");
const { parallel } = require("../helpers/parallel-builds");
const { gating } = require("../helpers/merge-gate");
const { put } = require("../helpers/ship");
const { hosted, refused, merged } = require("../helpers/ci-hosted");
const { NAMES, both } = require("../helpers/ci-clock");

const T = { timeout: 240000 };
const LINT = { maxLines: 5 };
/** `count` lines; `mark` tells an edited file from the base's */
const lines = (count, mark = "base") => `${Array.from({ length: count }, (_, at) => `// ${mark} ${at + 1}`).join("\n")}\n`;
// the file's git fixtures, one built per config and copied per test (#711)
const template = templateSet();
test.after(() => { template.check(); template.dispose(); });

// ---------- pre-commit

/** feature/x with the git hooks; origin/main's tip holds long é.js (10 lines) and short.js (3), the branch's merge-base long é.js with 8 */
async function hooked(t) {
  const p = template.copy(t, { config: minimalConfig({ lint: LINT, branches: { base: "main", live: "main" } }) }); // the project has no dev
  const commit = (files) => {
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(p.wt, name), text);
    gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "base é");
    return gitIn(p.wt, "rev-parse", "HEAD").trim();
  };
  const fork = commit({ "long é.js": lines(8), "short.js": lines(3) });
  gitIn(p.wt, "update-ref", "refs/remotes/origin/main", commit({ "long é.js": lines(10) }));
  gitIn(p.wt, "reset", "-q", "--hard", fork);
  saveCopy(p.main);
  assert.equal(await require("../../scripts/lib/git-hooks").installGitHooks(p.wt, { out: () => {} }), true);
  p.stage = (name, text) => { fs.writeFileSync(path.join(p.wt, name), text); gitIn(p.wt, "add", name); };
  p.commit = () => tryGit(p.wt, "commit", "-q", "-m", "work é");
  return p;
}

test("pre-commit passes a long file with no more lines than on the base's tip, past what the merge-base had", T, async (t) => {
  const p = await hooked(t);
  p.stage("long é.js", lines(10, "equal"));
  const equal = p.commit();
  assert.equal(equal.status, 0, equal.stderr);
  p.stage("long é.js", lines(9, "shorter"));
  const shorter = p.commit();
  assert.equal(shorter.status, 0, shorter.stderr);
});

test("pre-commit (guard): one line more, a new file, a renamed one, one that crosses the limit and no origin/main are refused", T, async (t) => {
  const p = await hooked(t);
  const no = (name, count) => {
    const run = p.commit();
    assert.notEqual(run.status, 0, `${name}: committed`);
    assert.ok(run.stderr.includes(`${name}: ${count} lines (limit 5)`), run.stderr);
    gitIn(p.wt, "reset", "-q", "--hard");
  };
  p.stage("long é.js", lines(11)); no("long é.js", 11);
  p.stage("new.js", lines(6)); no("new.js", 6);
  p.stage("short.js", lines(6)); no("short.js", 6);
  gitIn(p.wt, "mv", "long é.js", "moved.js"); no("moved.js", 8);
  gitIn(p.wt, "update-ref", "-d", "refs/remotes/origin/main");
  p.stage("long é.js", lines(7)); no("long é.js", 7);
});

// ---------- the builder's end check

/** The end check of story #1, B/long.js with 8 lines on the base and `count` on the branch */
function endCheck(t, count) {
  const p = parallel(t, { prGate: { ci: "github", requiredChecks: NAMES }, lint: LINT, work: { profiles: { normal: { builderCheck: "none", builderCheckOn: "github" } } } });
  p.story({ files: ["B/long.js"], branch: "feature/x", tree: false, kind: "other" }); // #973: a chore with code is tested first
  p.land({ "B/long.js": lines(8) });
  gitIn(p.wt, "merge", "-q", "origin/main");
  p.commit("B/long.js", lines(count, "edited"));
  p.env.TRICKSTER_GH = path.join(ROOT, "test", "helpers", "fake-gh-draft.js");
  put(p.dir, "github.json.checks", JSON.stringify({ 1: both() }));
  return { p, run: p.run("check", ["--no-post", "--story", "1"]) };
}

test("the builder's end check passes a long file it made shorter", T, (t) => {
  const { p, run } = endCheck(t, 7);
  assert.equal(run.status, 0, p.say(run));
});

test("the builder's end check (guard) refuses a long file that grew by one line", T, (t) => {
  const { p, run } = endCheck(t, 9);
  assert.equal(run.status, 1, p.say(run));
  assert.match(p.say(run), /B\/long\.js: 9 lines \(limit 5\)/);
});

// ---------- the merge gates

const BASE = { "A/long.js": lines(8), "A/equal.js": lines(8) };
const SHORTER = { "A/long.js": lines(7, "shorter"), "A/equal.js": lines(8, "equal") };
const GROWN = { "A/long.js": lines(9, "grown") };
const REFUSAL = /lint finds problems[\s\S]*A\/long\.js: 9 lines \(limit 5\)/;

/** PR #1 of feature/x with `files`, on a base holding BASE, on the local gate */
function local(t, files) {
  const p = gating(t, { lint: LINT, template });
  for (const [file, text] of Object.entries(BASE)) p.commit(file, text, `base: ${file}`);
  p.git("merge", "-q", "--ff-only", "feature/x"); p.git("push", "-q", "origin", "main");
  for (const [file, text] of Object.entries(files)) p.commit(file, text);
  p.publish();
  return p;
}

test("the local merge gate passes long files a PR keeps or shortens", T, (t) => {
  const p = local(t, SHORTER);
  merged(p, p.merge());
});

test("the local merge gate (guard) refuses a long file that grew by one line", T, (t) => {
  const p = local(t, GROWN);
  refused(p, p.merge(), REFUSAL);
});

test("the github merge gate passes long files a PR keeps or shortens", T, (t) => {
  const p = hosted(t, { config: { lint: LINT }, base: BASE, files: SHORTER });
  merged(p, p.merge());
});

test("the github merge gate (guard) refuses a long file that grew by one line", T, (t) => {
  const p = hosted(t, { config: { lint: LINT }, base: BASE, files: GROWN });
  refused(p, p.merge(), REFUSAL);
});
