// Journey takeover-back (#1212): a revert of the merged setup branch gives back the tree as it was, retired files included.
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../helpers/takeover");

test.after(K.dispose);

test("Revert of the merged takeover branch brings every retired file back", { timeout: 600000 }, async (t) => {
  const p = K.grown(t);
  const before = p.git("rev-parse", "HEAD^{tree}").trim();
  K.startBranch(p);
  await K.setUp(p);
  K.makeStories(p);
  K.applyRows(p);
  K.prove(p);
  const proof = p.audit("--check");
  assert.equal(proof.status, 0, proof.text);
  assert.match(proof.text, /revert/i, "the proof prints the way back");
  assert.match(proof.text, /PR #1 `Invoice export`/, "a merged pull request keeps the name the --plan table gave it");

  p.git("switch", "-q", "main");
  // what GitHub's merge and "Revert" buttons do; this clone's own guard is not the thing under test here
  const off = ["-c", `core.hooksPath=${p.dir}/no hooks`];
  p.git(...off, "merge", "-q", "--no-ff", "-m", "Set up trickster", K.BRANCH);
  assert.notEqual(p.git("rev-parse", "HEAD^{tree}").trim(), before);
  p.git(...off, "revert", "--no-edit", "-m", "1", "HEAD");
  assert.equal(p.git("rev-parse", "HEAD^{tree}").trim(), before);
  assert.equal(K.read(p.main, "docs/plan.md"), K.PLAN_MD);
});
