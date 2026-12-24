// #1089 Part A: a temp project, fake gh, real commits; never a real merge.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gitIn, templateSet } = require("../helpers/project");
const { train, say } = require("../helpers/merge-train");
const { gtrain } = require("../helpers/github-train");
const { routeOf } = require("../helpers/review-hook");
const { put, read } = require("../helpers/ship");

// the git fixture built once per file and copied per test (#711)
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const roles = ["card-reviewer", "security-reviewer"]; // #1092: isolation is part of the security review
function risky(t, extra = {}) {
  const make = extra.prGate?.ci === "github" ? gtrain : train;
  // #1265: the security approval stays only on a branch with a risky file
  const p = make(t, [{ files: { "app/hooks/guard.js": "// guard\n" }, story: { approved: false } }], { ...extra, template: tpls });
  routeOf(p, 1, "risky");
  for (const role of roles) p.fact(1, "verdict", "hook", { role, verdict: "APPROVED", sha: p.heads[0] });
  return p;
}
function move(p, files) {
  gitIn(p.wt, "checkout", "-q", "feature/pr1");
  for (const [file, text] of Object.entries(files)) put(p.wt, file, text);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "follow-up");
  const head = gitIn(p.wt, "rev-parse", "HEAD").trim();
  gitIn(p.wt, "push", "-q", "origin", "HEAD:refs/heads/feature/pr1");
  p.remoteGit("update-ref", "refs/pull/1/head", head);
  put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr) => ({ ...pr, headRefOid: head }))));
  put(p.dir, "github.json.statuses", JSON.stringify({ [head]: [{ context: "local checks", state: "success" }] }));
  return head;
}

for (const command of ["merge", "train"]) test(`review-once: changelog keeps approvals in ${command}`, { timeout: 300000 }, (t) => {
  const p = risky(t);
  const head = move(p, { "CHANGELOG.md": "release note\n", "docs/changes/1089.md": "change\n" });
  const done = command === "train" ? p.train() : p.run("merge", ["1"]);
  assert.equal(done.status, 0, say(done));
  assert.equal(p.states()[1], "MERGED", say(done));
  const fact = p.facts("approved").find((one) => one.data.sha === head);
  assert.ok(fact?.data.carried, say(done));
  for (const role of ["card", "security"]) assert.equal(fact.data.carried.roles[role], p.heads[0]);
});

for (const command of ["merge", "train"]) test(`review-once: ${command} gives every missing role, open CHANGES and already red required check`, { timeout: 300000 }, (t) => {
  const required = ["check (ubuntu-latest)", "lint", "pending-check"];
  const p = risky(t, { prGate: { ci: "github", requiredChecks: required } });
  p.fact(1, "verdict", "hook", { role: "security-reviewer", verdict: "CHANGES", sha: p.heads[0] });
  p.fact(1, "verdict", "hook", { role: "ux-reviewer", verdict: "CHANGES", sha: p.heads[0] });
  const head = move(p, { "A/code.js": "module.exports = 2;\n" });
  put(p.dir, "github.json.checks", JSON.stringify({ 1: [
    ...required.map((name) => ({ name, bucket: name === "pending-check" ? "pending" : "fail", workflow: "trickster-ci", event: "pull_request" })),
    { name: "optional-check", bucket: "fail" },
  ] }));
  const done = command === "train" ? p.train() : p.run("merge", ["1"]);
  const refusal = command === "train" ? done.stdout.split(/\r?\n/).find((line) => /PR #1 left the train/.test(line)) : done.stderr;
  for (const word of [...roles, "ux-reviewer", "CHANGES", "check (ubuntu-latest)", "lint", head.slice(0, 7)]) assert.ok(refusal?.includes(word), `${word}: ${say(done)}`);
  assert.ok(!refusal.includes("optional-check"), refusal);
  assert.ok(!refusal.includes("isolation-reviewer"), refusal);
  assert.equal(p.calls().filter((args) => args[0] === "pr" && args[1] === "checks").length, 1, "no polling or extra wait");
  assert.equal(p.states()[1], "OPEN");
  assert.equal(p.calls().some((args) => args[1] === "merge"), false);
});

test("review-once: test change keeps security, card must approve the new head", { timeout: 300000 }, (t) => {
  const p = risky(t);
  const head = move(p, { "test/plain.test.js": "// fixed test\n" });
  const refused = p.run("merge", ["1"]);
  assert.notEqual(refused.status, 0, say(refused));
  assert.match(refused.stderr, /card-reviewer/);
  assert.doesNotMatch(refused.stderr, /security-reviewer/);
  p.fact(1, "verdict", "hook", { role: "card-reviewer", verdict: "APPROVED", sha: head });
  const done = p.run("merge", ["1"]);
  assert.equal(done.status, 0, say(done));
  assert.equal(p.states()[1], "MERGED");
});

test("review-once: old isolation CHANGES survives a changelog commit until the security-reviewer approves the head", { timeout: 300000 }, (t) => {
  const p = risky(t);
  p.fact(1, "verdict", "hook", { role: "isolation-reviewer", verdict: "CHANGES", sha: p.heads[0] });
  const head = move(p, { "CHANGELOG.md": "release note\n" });
  const done = p.run("merge", ["1"]);
  assert.notEqual(done.status, 0, say(done));
  assert.match(done.stderr, /isolation-reviewer.*CHANGES|CHANGES.*isolation-reviewer/);
  assert.equal(p.states()[1], "OPEN");
  p.fact(1, "verdict", "hook", { role: "security-reviewer", verdict: "APPROVED", sha: head });
  const merged = p.run("merge", ["1"]);
  assert.equal(merged.status, 0, say(merged));
  assert.equal(p.states()[1], "MERGED");
});

test("review-once: a security APPROVED at a commit already in the base never carries over a test-only build", { timeout: 300000 }, (t) => {
  // the PR's whole diff is tests: nothing else would void the spec-pass approval
  const p = train(t, [{ files: { "test/spec.test.js": "// tests first\n" }, story: { approved: false } }], { template: tpls });
  routeOf(p, 1, "risky");
  p.fact(1, "verdict", "hook", { role: "security-reviewer", verdict: "APPROVED", sha: p.base }); // the spec pass
  const head = move(p, { "test/plain.test.js": "// build\n" });
  p.fact(1, "verdict", "hook", { role: "card-reviewer", verdict: "APPROVED", sha: head });
  const done = p.run("merge", ["1"]);
  assert.notEqual(done.status, 0, say(done));
  assert.match(done.stderr, /security-reviewer/);
  assert.equal(p.states()[1], "OPEN");
});
