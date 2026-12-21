// #401: the merge gate lets a test-only branch merge without a tests-written fact (fail closed, as the tests-first
// check does); a branch with any code, a base sync that changes code, or a lane-pattern path still needs the fact.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { shipping, openPr, put } = require("../helpers/ship");
const { addStory } = require("../../scripts/story/stories");
const { openStore } = require("../../scripts/story/store");

/** A fix story linked to feature/x, no tests-written fact; `build(p)` makes the branch's commits; PR #1 opens at its head */
function branch(t, build) {
  const p = shipping(t);
  const store = openStore(p.wt);
  store.change((list) => addStory(list, { title: "Gate fix", kind: "fix", branch: "feature/x" }, { kinds: store.kinds }));
  build(p);
  openPr(p);
  return p;
}
const add = (p, file, title) => p.commit(file, `// ${title}\n`, title);
/** main moves on (a base file), then the branch syncs it; `edit` may change the merge's own result before it is committed */
function sync(p, edit) {
  put(p.main, "base-code.js", "module.exports = 1;\n");
  gitIn(p.main, "add", "-A"); gitIn(p.main, "commit", "-qm", "base moves"); gitIn(p.main, "push", "-q", "origin", "main");
  gitIn(p.wt, "fetch", "-q", "origin");
  gitIn(p.wt, "merge", "--no-commit", "--no-ff", "origin/main");
  edit(p);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "Sync with main");
}
const merge = (p) => p.run("merge", ["1"]);
const refusedForFact = (run) => { assert.equal(run.status, 1, run.stdout + run.stderr); assert.match(run.stderr, /tests-written/); };

test("merge: a branch whose own files are all test files merges with no tests-written fact", (t) => {
  const p = branch(t, (q) => add(q, "test/gate.test.js", "Tests first: gate (failing)"));
  const run = merge(p);
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test("merge: a test-only branch with a base sync that only brings the base's work merges", (t) => {
  const p = branch(t, (q) => { add(q, "test/gate.test.js", "Tests first: gate (failing)"); sync(q, () => {}); });
  const run = merge(p);
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test("merge: any code file on the branch and no fact is refused", (t) => {
  const p = branch(t, (q) => { add(q, "test/gate.test.js", "Tests first: gate (failing)"); add(q, "src/gate.js", "code"); });
  refusedForFact(merge(p));
});

test("merge: a base sync that brings a non-test file of its own is refused", (t) => {
  const p = branch(t, (q) => { add(q, "test/gate.test.js", "Tests first: gate (failing)"); sync(q, () => put(q.wt, "src/smuggled.js", "evil\n")); });
  refusedForFact(merge(p));
});

test("merge: a base sync that reverts the base's code is refused", (t) => {
  const p = branch(t, (q) => { add(q, "test/gate.test.js", "Tests first: gate (failing)"); sync(q, () => put(q.wt, "base-code.js", "module.exports = 0;\n")); });
  refusedForFact(merge(p));
});

test("merge: a path under a lane pattern is code, never a test, for a fact-less branch", (t) => {
  const p = branch(t, (q) => add(q, "A/gate.js", "Tests first: gate (failing)"));
  refusedForFact(merge(p));
});

// ---------- Pre-check rows (security review of 9a64f47, owner decision on what counts as a test)

test("merge: the commits are read at the PR head, never a stale local branch ref", (t) => {
  let tested;
  const p = branch(t, (q) => { tested = add(q, "test/gate.test.js", "Tests first: gate (failing)"); add(q, "src/gate.js", "code"); });
  gitIn(p.wt, "update-ref", "refs/heads/feature/x", tested); // the local ref holds only the test commit; the PR head on origin carries code
  refusedForFact(merge(p));
});

test("merge: a branch changing only the allow list, the hooks or the gate's keys, with no fact, is refused", (t) => {
  for (const file of [".claude/settings.json", "hooks/hooks.json", "trickster.config.json"]) {
    const text = (q) => (file === "trickster.config.json" ? `${fs.readFileSync(path.join(q.wt, file), "utf8")}\n` : "{}\n"); // the real config stays valid
    const p = branch(t, (q) => q.commit(file, text(q), "Config only"));
    const run = merge(p);
    assert.equal(run.status, 1, `${file}\n${run.stdout}${run.stderr}`);
    assert.match(run.stderr, /tests-written/, file);
  }
});

test("merge: only a top-level test/ or tests/ folder and test-named files count; a nested test folder or .claude is code", (t) => {
  for (const file of ["src/test/gate.js", ".claude/skills/test/SKILL.md", "scripts/lib/tests/x.js"]) {
    const p = branch(t, (q) => { add(q, "test/gate.test.js", "Tests first: gate (failing)"); add(q, file, "nested"); });
    const run = merge(p);
    assert.equal(run.status, 1, `${file}\n${run.stdout}${run.stderr}`);
    assert.match(run.stderr, /tests-written/, file);
  }
});

test("merge: a .claude path in another letter case is code, so a fact-less branch is refused", (t) => {
  for (const file of [".CLAUDE/agents/e.test.md", ".Claude/commands/e.test.md"]) {
    const p = branch(t, (q) => { add(q, "test/gate.test.js", "Tests first: gate (failing)"); add(q, file, "case"); });
    const run = merge(p);
    assert.equal(run.status, 1, `${file}\n${run.stdout}${run.stderr}`);
    assert.match(run.stderr, /tests-written/, file);
  }
});
