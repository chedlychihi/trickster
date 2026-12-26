// #1256 Part D, journey merge-start (Spec values 7, 8): approved and green, autoMerge on: `merge --auto` starts by itself,
// once. Then the recap is asked for; a red run at the merge commit is one ci-fixer call. Helper: test/helpers/next-step.js
// over test/helpers/merge-gate.js (lanes, fake gh, bare remote).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world, until, put } = require("../helpers/next-step");
const { gating } = require("../helpers/merge-gate");
const { openPr } = require("../helpers/ship");

const T = { timeout: 400000 };
const merges = (p) => p.calls().filter((args) => args[0] === "pr" && args[1] === "merge");

/** story #1 built, shipped and published at the head; `file` gets the branch's change */
function ready(t, { on = true, file = "A/input.txt" } = {}) {
  const p = world(t, { ci: "local", base: gating });
  t.after(() => { try { require("../../scripts/codex/sweep").sweep(p.dir); } catch { /* a later cleanup still runs */ } }); // a detached merge
  if (on) {
    const done = p.run("switch", ["autoMerge", "on"], { env: { ...p.env, TRICKSTER_AGENT: "", CLAUDECODE: "" } });
    assert.equal(done.status, 0, p.say(done));
  }
  const at = path.join(p.wt, file);
  p.commit(file, file.endsWith(".json") ? `${fs.readFileSync(at, "utf8")}\n` : "two");
  p.publish(); openPr(p);
  p.row({ kind: "check", story: "1", sha: p.head(), status: "green" });
  p.fact(1, "built", { branch: "feature/x", commit: p.head() });
  p.row({ kind: "ship", story: "1", sha: p.head(), status: "green" });
  for (const kind of ["pr", "shipped"]) p.fact(1, kind, { pr: 1, branch: "feature/x" }, 0, "ship");
  p.approveIt = () => p.review("card-reviewer", { verdict: "APPROVED", sha: p.head() });
  return p;
}

test("approved and green with autoMerge on: the merge starts by itself, once, and the recap is asked for", T, async (t) => {
  const p = ready(t);
  p.next(); // the first run sets the start mark: only merges after it count
  p.approveIt(); p.again("card-reviewer", { verdict: "APPROVED", sha: p.head() }); // a second start at one head is refused (value 6)
  await until(() => merges(p).length > 0 && p.factsOf("merged").length > 0);
  assert.equal(merges(p).length, 1);
  assert.match(p.next(), /"A change" \(#1\).*story recap 1/);
});

test("the head moved after the ship (a base merge, a fix): the verdict there starts the merge", T, async (t) => {
  const p = ready(t);
  p.commit("A/input.txt", "three"); p.publish(); openPr(p); // the built commit is behind the head now
  p.row({ kind: "check", story: "1", sha: p.head(), status: "green" });
  p.approveIt();
  await until(() => merges(p).length > 0 && p.factsOf("merged").length > 0);
  assert.equal(merges(p).length, 1);
});

test("autoMerge off: nothing merges, the merge is a call", T, (t) => {
  const p = ready(t, { on: false });
  p.approveIt();
  assert.equal(merges(p).length, 0);
  assert.match(p.next(), /"A change" \(#1\).*trickster merge 1\b/);
});

test("a config change is never merged by itself: the refusal is the call", T, async (t) => {
  const p = ready(t, { file: "trickster.config.json" });
  p.review("security-reviewer", { verdict: "APPROVED", sha: p.head() }); // a config change runs strict: without it the gate asks for this review first
  p.approveIt();
  await until(() => /"A change" \(#1\).*config or workflow change/.test(p.next()));
  assert.equal(merges(p).length, 0);
});

test("main red after a merge is one ci-fixer call per commit, first in the list", T, (t) => {
  const p = world(t);
  p.next(); // the start mark
  p.work("two");
  p.git("merge", "-q", "--no-ff", "-m", "Merge pull request #1", "feature/x");
  p.git("push", "-q", "origin", "main");
  const sha = p.git("rev-parse", "main").trim();
  p.fact(1, "merged", { pr: 1, sha }, 0, "merge");
  put(p.dir, "github.json.runs", JSON.stringify([{ databaseId: 7, headSha: sha, status: "completed", conclusion: "failure", url: "https://github.com/acme/shop/actions/runs/7", workflowName: "trickster-ci",
    jobs: [{ databaseId: 70, name: "check (ubuntu-latest)", status: "completed", conclusion: "failure", annotations: [] }] }]));
  p.doctor(); p.doctor();
  const said = p.next();
  const red = new RegExp(`main is red at ${sha.slice(0, 7)} after "A change" \\(#1\\).*Start trickster:ci-fixer`, "g");
  assert.equal((said.match(red) || []).length, 1, said);
  assert.match(said.split("\n").find((line) => line.trim()), /main is red/);
});

test("a recap line saved before the merge counts; a second pull request merged after it wants a new one (#1375)", T, (t) => {
  const p = world(t);
  p.next(); // the start mark
  p.story("recap", "1", "new", "Quiet watch", "Only news wakes the conversation.");
  p.fact(1, "merged", { pr: 1, sha: p.head() }, 0, "merge");
  assert.doesNotMatch(p.next(), /story recap 1/);
  p.fact(1, "merged", { pr: 2, sha: p.head() }, 0, "merge");
  assert.match(p.next(), /story recap 1/);
});
