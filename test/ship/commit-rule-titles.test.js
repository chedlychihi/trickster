// #1307 part A (docs/specs/trial-finds.md, value 9, journey "rule" 5): PR titles a project's title check accepts. Fake gh run by node.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, templateSet } = require("../helpers/project");
const { shipping, openPr, until, log, put, read } = require("../helpers/ship");
const { approving } = require("../helpers/review-hook");
const { parallel } = require("../helpers/parallel-builds");
const { NAMES, both } = require("../helpers/ci-clock");
const { commitHook, TYPED } = require("../helpers/commit-hook");
const { openStore } = require("../../scripts/story/store");
const { prTitle, refIn, titleWithoutRef } = require("../../scripts/story/clone");

const T = { timeout: 300000 };
const templates = templateSet();
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });
const created = (p) => p.calls().filter((args) => args[0] === "pr" && args[1] === "create");
const titleOf = (args) => args[args.indexOf("--title") + 1];

test("a type: title gets the story's ref at its end, any other keeps it in front", T, () => {
  const of = (title) => prTitle({ id: 12, title }, "a");
  assert.equal(of("feat: x"), "feat: x (a-12)");
  assert.equal(of("fix(cart-total): x"), "fix(cart-total): x (a-12)");
  assert.equal(of("Fix: x"), "a-12: Fix: x");
  assert.equal(of("A change"), "a-12: A change");
});

test("the ref at the end of a type: title is read back and taken off", T, () => {
  assert.deepEqual(refIn({ title: "feat: x (a-12)" }), { clone: "a", id: 12 });
  assert.equal(titleWithoutRef("feat: x (a-12)"), "feat: x");
  assert.equal(refIn({ title: "A change (a-12)" }), null, "only a type: title carries its ref at the end");
});

/** `ship --title <title>` of story a-1, under the commit rule `rule` when one is given → the created PR's title */
function shippedTitle(t, title, rule, { draft = false } = {}) {
  const p = shipping(t, { template: templates });
  p.commit("A/input.txt", "two");
  const added = p.run("story", ["add", "A change", "--kind", "chore", "--branch", "feature/x"], { cwd: p.main });
  assert.equal(added.status, 0, added.stderr);
  openStore(p.main).setClone("a");
  if (rule) commitHook(p.main, rule);
  if (draft) {
    openPr(p);
    put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr) => ({ ...pr, isDraft: true }))));
    p.env = { ...p.env, TRICKSTER_GH: path.join(ROOT, "test/helpers/fake-gh-draft.js") };
  }
  const done = p.run("ship", ["--title", title, "--body", p.body, "--story", "1"]);
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  return draft ? read(p.file)[0].title : titleOf(created(p)[0]);
}

test("ship opens the PR of a type: title with the ref at the end", T, (t) => {
  assert.equal(shippedTitle(t, "feat: cart"), "feat: cart (a-1)");
});

// #1345 value 2: an open draft is retitled, not left with its old title
test("ship gives an open draft PR the chore: title where the commit rule refuses its own", T, (t) => {
  assert.equal(shippedTitle(t, "Gift vouchers", TYPED, { draft: true }), "chore: gift vouchers (a-1)");
});

// #1345 value 2 (docs/specs/trial-finds-2.md, journey ship-merge 1)
test("ship titles an untyped title chore: <title> (a-1) where the commit rule refuses it, and keeps it where the rule takes it", T, (t) => {
  assert.equal(shippedTitle(t, "a-1: Gift vouchers", "^a-1: "), "a-1: Gift vouchers");
  for (const given of ["Gift vouchers", "a-1: Gift vouchers"]) assert.equal(shippedTitle(t, given, TYPED), "chore: gift vouchers (a-1)", given);
});

test("auto-ship in a strict project titles the PR chore: <title> (a-1)", T, async (t) => {
  const p = approving(t, { template: templates });
  openStore(p.main).setClone("a");
  commitHook(p.main);
  const stop = p.approve();
  assert.equal(stop.status, 0, stop.stderr);
  await until(() => p.watch() && created(p).length > 0);
  await until(() => p.watch() && fs.existsSync(path.join(p.state, "runs.jsonl")) && log(p).some((row) => row.kind === "ship"));
  assert.match(titleOf(created(p)[0]), /^chore: [aA] change \(a-1\)$/);
});

test("the builder's draft in a strict project is titled chore: <title> (ref), without (draft)", T, (t) => {
  const p = parallel(t, { template: templates, prGate: { ci: "github", requiredChecks: NAMES }, work: { profiles: { normal: { builderCheck: "touched" } } } });
  p.story({ files: ["B/only.txt"], branch: "feature/x", tree: false });
  p.commit("B/only.txt", "changed by story 1\n");
  commitHook(p.main);
  p.env = { ...p.env, TRICKSTER_GH: path.join(ROOT, "test/helpers/fake-gh-draft.js"), TRICKSTER_CHECK_GITHUB_TIMES: JSON.stringify({ wait: 0.4, start: 0.3, poll: 0.05 }),
    TRICKSTER_AGENT: "", CLAUDECODE: "", CLAUDE_PROJECT_DIR: p.main };
  put(p.dir, "github.json.checks", JSON.stringify({ 1: both() }));
  const set = p.run("work", ["--checks", "github"]);
  assert.equal(set.status, 0, p.say(set));
  const done = p.run("check", ["--no-post", "--story", "1"]);
  assert.equal(done.status, 0, p.say(done));
  assert.match(titleOf(created(p)[0]), /^chore: story 1 é \(\S*1\)$/);
});
