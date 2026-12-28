// #401: the merge gate lets a test-only branch merge without a "Tests first:" order (fail closed, as the tests-first
// check does); a branch with any code, a base sync that changes code, or a lane-pattern path still needs its test first.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { shipping, openPr, put } = require("../helpers/ship");
const { addStory } = require("../../scripts/story/stories");
const { openStore } = require("../../scripts/story/store");

/** A fix story linked to feature/x; `build(p)` makes the branch's commits; PR #1 opens at its head */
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
const refused = (run, why = "") => { assert.equal(run.status, 1, `${why}\n${run.stdout}${run.stderr}`); assert.match(run.stderr, /before its first code commit/, why); };

test("merge: a branch whose own files are all test files merges with no code to order", (t) => {
  const p = branch(t, (q) => add(q, "test/gate.test.js", "Tests first: gate (failing)"));
  const run = merge(p);
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test("merge: a base sync holding the branch's own code, before the test, is refused", (t) => {
  const p = branch(t, (q) => { sync(q, () => put(q.wt, "src/smuggled.js", "evil\n")); add(q, "test/gate.test.js", "Tests first: gate (failing)"); });
  refused(merge(p));
});

test("merge: a clean base sync before the test is no code commit", (t) => {
  const p = branch(t, (q) => { sync(q, () => {}); add(q, "test/gate.test.js", "Tests first: gate (failing)"); add(q, "src/gate.js", "code"); });
  const run = merge(p);
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test("merge: a test-only branch with a base sync that only brings the base's work merges", (t) => {
  const p = branch(t, (q) => { add(q, "test/gate.test.js", "Tests first: gate (failing)"); sync(q, () => {}); });
  const run = merge(p);
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test("merge: code committed before its test is refused", (t) => {
  const p = branch(t, (q) => { add(q, "src/gate.js", "code"); add(q, "test/gate.test.js", "Tests first: gate (failing)"); });
  refused(merge(p));
});

test("merge: a base sync that brings a non-test file of its own is refused", (t) => {
  const p = branch(t, (q) => { add(q, "test/gate.test.js", "gate test"); sync(q, () => put(q.wt, "src/smuggled.js", "evil\n")); });
  refused(merge(p));
});

test("merge: a base sync that reverts the base's code is refused", (t) => {
  const p = branch(t, (q) => { add(q, "test/gate.test.js", "gate test"); sync(q, () => put(q.wt, "base-code.js", "module.exports = 0;\n")); });
  refused(merge(p));
});

test("merge: a path under a lane pattern is code, never a test, for the test-only exemption", (t) => {
  const p = branch(t, (q) => add(q, "A/gate.js", "Tests first: gate (failing)"));
  refused(merge(p));
});

// ---------- Pre-check rows (security review of 9a64f47, owner decision on what counts as a test)

test("merge: the commits are read at the PR head, never a stale local branch ref", (t) => {
  let tested;
  const p = branch(t, (q) => { tested = add(q, "test/gate.test.js", "gate test"); add(q, "src/gate.js", "code"); });
  gitIn(p.wt, "update-ref", "refs/heads/feature/x", tested); // the local ref holds only the test commit; the PR head on origin carries code
  refused(merge(p));
});

test("merge: a branch changing only the allow list, the hooks or the gate's keys, with no test first, is refused", (t) => {
  for (const file of [".claude/settings.json", "hooks/hooks.json", "trickster.config.json"]) {
    const text = (q) => (file === "trickster.config.json" ? `${fs.readFileSync(path.join(q.wt, file), "utf8")}\n` : "{}\n"); // the real config stays valid
    const p = branch(t, (q) => q.commit(file, text(q), "Config only"));
    refused(merge(p), file);
  }
});

test("merge: only a top-level test/ or tests/ folder and test-named files count; a nested test folder or .claude is code", (t) => {
  for (const file of ["src/test/gate.js", ".claude/skills/test/SKILL.md", "scripts/lib/tests/x.js"]) {
    const p = branch(t, (q) => { add(q, "test/gate.test.js", "gate test"); add(q, file, "nested"); });
    refused(merge(p), file);
  }
});

test("merge: a .claude path in another letter case is code, so a branch with no test first is refused", (t) => {
  for (const file of [".CLAUDE/agents/e.test.md", ".Claude/commands/e.test.md"]) {
    const p = branch(t, (q) => { add(q, "test/gate.test.js", "gate test"); add(q, file, "case"); });
    refused(merge(p), file);
  }
});
