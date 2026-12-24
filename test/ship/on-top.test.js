// #1273 value 4 (docs/specs/first-try.md, journey on-top, Test plan 5 and 6): a story marked `--after` whose branch really
// shares the lower story's commit may start beside it; every ship of it waits until the lower work is merged.
// Story #1 is the lower one (it declares and changes src/a.js). Real CLI in a temp project, the fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parallel } = require("../helpers/parallel-builds");
const { world } = require("../helpers/next-step");
const { gitIn } = require("../helpers/project");
const { appendFact } = require("../../scripts/story/facts");
const { openStore } = require("../../scripts/story/store");

const LOWER = "feature/a-1-lower";
const WAITS = /#2\)? waits for [^\n]*#1\)?: it is built on it/;

/** story #1 on its branch with one commit changing src/a.js, its PR open */
function lower(t) {
  const p = parallel(t);
  p.story({ files: ["src/a.js"], branch: LOWER, changed: { "src/a.js": "lower\n" }, pr: {} });
  p.cli = (...args) => p.run("story", args);
  p.after = (id, what) => p.cli("set", String(id), "--after", what);
  return p;
}
/** story #2 on feature/x, built on #1's commit and marked */
function onTop(t) {
  const p = lower(t);
  p.story({ files: ["B/only.txt"], branch: "feature/x", tree: false });
  gitIn(p.wt, "merge", "-q", "--no-edit", LOWER);
  p.commit("B/only.txt", "upper\n");
  assert.equal(p.after(2, "1").status, 0);
  p.ship = () => p.run("ship", [...p.args, "--story", "2"]);
  p.pushed = () => gitIn(p.dir, "--git-dir", p.remote, "branch", "--list", "feature/x").trim() !== "";
  p.reds = () => {
    const file = path.join(p.state, "runs.jsonl");
    return fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(JSON.parse).filter((row) => row.kind === "ship" && row.status === "red") : [];
  };
  /** #1's PR merged: `files` squashed onto main, the merge recorded */
  p.merged = (files) => {
    const sha = p.land(files);
    fs.writeFileSync(p.file, JSON.stringify([{ ...p.prs[0], state: "MERGED", mergeCommit: { oid: sha }, files: Object.keys(files).map((name) => ({ path: name })) }]));
    appendFact(path.join(p.state, "facts.jsonl"), { story: "1", kind: "pr", by: "ship", via: "tool", data: { pr: 1, branch: LOWER } });
    appendFact(path.join(p.state, "facts.jsonl"), { story: "1", kind: "merged", by: "hook", via: "tool", data: { pr: 1, base: "main", sha } });
    openStore(p.main).reconcile();
  };
  return p;
}

test("with the mark and the shared commit both stories start; a third story still clashes", { timeout: 240000 }, (t) => {
  const p = lower(t);
  p.git("branch", "feature/a-2-top", LOWER);
  p.story({ branch: "feature/a-2-top", tree: false });
  assert.equal(p.after(2, "1").status, 0);
  const top = p.save(2, "src/a.js");
  assert.equal(top.status, 0, p.say(top));
  p.story();
  const third = p.save(3, "src/a.js");
  assert.equal(third.status, 1, p.say(third));
  assert.match(third.stderr, /refused: [^\n]*\(#1\) declares src\/a\.js/);
});

test("the mark alone or the commit alone is refused, and the clash names the way out", { timeout: 240000 }, (t) => {
  const p = lower(t);
  p.story({ branch: "feature/a-2-apart", tree: false });
  assert.equal(p.after(2, "1").status, 0);
  const marked = p.save(2, "src/a.js");
  assert.equal(marked.status, 1, p.say(marked));
  p.git("branch", "feature/a-3-unmarked", LOWER);
  p.story({ branch: "feature/a-3-unmarked", tree: false });
  const built = p.save(3, "src/a.js");
  assert.equal(built.status, 1, p.say(built));
  assert.match(built.stderr, /trickster story set 3 --after 1/);
});

test("ship of the story on top waits three times with no push and no red row; --after none is refused", { timeout: 240000 }, (t) => {
  const p = onTop(t);
  for (let ask = 0; ask < 3; ask += 1) assert.match(p.say(p.ship()), WAITS);
  assert.equal(p.pushed(), false);
  assert.deepEqual(p.reds(), []);
  const cleared = p.after(2, "none");
  assert.notEqual(cleared.status, 0, p.say(cleared));
});

test("a dropped lower story still holds the ship: its work was never merged", { timeout: 240000 }, (t) => {
  const p = onTop(t);
  const at = new Date().toISOString();
  p.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === 1 ? { ...one, stage: "done", doneAt: at, resolution: { kind: "wont-do", reason: "no", by: "you", at } } : one)) } }));
  assert.match(p.say(p.ship()), WAITS);
  assert.equal(p.pushed(), false);
});

test("a merge of the lower story's spec alone does not end the wait", { timeout: 240000 }, (t) => {
  const p = onTop(t);
  p.merged({ "docs/specs/lower-é.md": "# Spec: lower (#1)\n" });
  assert.match(p.say(p.ship()), WAITS);
  assert.equal(p.pushed(), false);
});

test("after the lower work is squash-merged the story on top ships", { timeout: 240000 }, (t) => {
  const p = onTop(t);
  assert.match(p.say(p.ship()), WAITS);
  p.merged({ "src/a.js": "lower\n" });
  const run = p.ship();
  assert.equal(run.status, 0, p.say(run));
  assert.equal(p.pushed(), true);
});

test("the automatic ship waits too: no ship row, nothing pushed, the reason is the wait", { timeout: 240000 }, async (t) => {
  const p = world(t);
  p.add("Lower", "--branch", LOWER);
  p.git("branch", LOWER, "main");
  const tree = path.join(p.dir, "lower ü");
  p.git("worktree", "add", "-q", tree, LOWER);
  fs.writeFileSync(path.join(tree, "lower.txt"), "lower\n");
  gitIn(tree, "add", "-A");
  gitIn(tree, "commit", "-qm", "lower work");
  gitIn(p.wt, "merge", "-q", "--no-edit", LOWER);
  p.work("upper");
  p.story("set", "1", "--after", "2");
  p.handoff();
  p.builds();
  await p.settle();
  assert.match(String(require("../../scripts/ship/auto-ship").whyNot(p.main, openStore(p.main), 1)), /waits for [^\n]*#2\)?: it is built on it/);
  assert.deepEqual(p.rows(), []);
  assert.equal(p.created().length, 0);
});

// Value 5 (Test plan 7): a story the spec's heading lists ships a letter of the shared `## Parts` table, without part steps.
test("--part takes a letter of the shared spec's Parts table and judges only its old calls; an unknown letter is refused", { timeout: 240000 }, (t) => {
  const p = parallel(t);
  const spec = ["<!-- template: spec v4 -->", "# Spec: two jobs (#1 and #2)", "", "## Touches", "", "- `test/use.test.js`", "", "**Gone or changed**:", "- gone `oldAlpha` (A)", "- gone `oldBeta` (B)", "",
    "## Parts", "", "| Part | One concern | Build items |", "|---|---|---|", "| A | The first | 1 |", "| B | The second | 1 |", ""].join("\n");
  for (const [name, text] of [["docs/specs/two-é.md", spec], ["test/use.test.js", "oldAlpha();\noldBeta();\n"]]) {
    fs.mkdirSync(path.dirname(path.join(p.main, name)), { recursive: true });
    fs.writeFileSync(path.join(p.main, name), text);
  }
  p.git("add", "-A");
  p.git("commit", "-qm", "spec and old calls");
  p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  p.story({ files: ["B/only.txt"], branch: "feature/x", tree: false });
  p.story();
  p.commit("B/only.txt", "part b\n");
  const ship = (letter) => p.say(p.run("ship", [...p.args, "--story", "1", "--part", letter]));
  const own = ship("B");
  assert.match(own, /test\/use\.test\.js:2 still calls "oldBeta"/);
  assert.doesNotMatch(own, /still calls "oldAlpha"/);
  assert.match(ship("Z"), /--part Z: no part of #1 has that letter/);
});

test("a second hold that would drop the mark is refused, and the ship still waits", { timeout: 240000 }, (t) => {
  const p = onTop(t);
  assert.equal(p.cli("hold", "2", "later", "--after", "1").status, 0);
  for (const args of [["--after", "PR 9"], ["--ask"]]) {
    const held = p.cli("hold", "2", "other", ...args);
    assert.equal(held.status, 1, p.say(held));
    assert.match(held.stderr, /#1\)? is not merged: the wait stays/);
  }
  assert.match(p.say(p.ship()), WAITS);
});

test("the wait is found when both branches merged main: two shared commits, one of them main's", { timeout: 240000 }, (t) => {
  const p = onTop(t);
  p.land({ "other.txt": "main moved\n" });
  p.git("fetch", "-q", "origin");
  for (const tree of [p.trees[1], p.wt]) gitIn(tree, "merge", "-q", "--no-edit", "origin/main");
  assert.match(p.say(p.ship()), WAITS);
  assert.equal(p.pushed(), false);
});

test("two stories on one branch: the saved commit hides none of the branch's own commits from tests-first", { timeout: 120000 }, (t) => {
  const p = lower(t);
  const { branchCommits } = require("../../scripts/checks/feature-tests");
  const commit = gitIn(p.main, "rev-parse", LOWER).trim();
  const items = [{ id: 1, link: { branch: LOWER } }, { id: 2, link: { branch: LOWER }, after: [{ id: 1, commit }] }];
  const seen = branchCommits(p.main, { config: { branches: { base: "main" } }, read: () => ({ items }) }, LOWER);
  assert.deepEqual(seen.map((one) => one.hash), [commit]);
});
