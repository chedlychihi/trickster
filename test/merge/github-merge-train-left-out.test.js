// The merge train on the GitHub CI route, row 4 of docs/specs/github-merge-train-tests.md: the PRs a train leaves out.
// A draft is skipped without a line (docs/specs/builder-check-on-github.md, value 5).
const test = require("node:test");
const assert = require("node:assert/strict");
const { gtrain, T, say, merged, gone } = require("../helpers/github-train");
const { minimalConfig } = require("../helpers/project");

test("4. left out, each its own case: one line `PR #2 left the train: <why>` (a draft: no line, #956), no fact for it, the others merge", T, async (t) => {
  const A = "a".repeat(40);
  const cases = {
    ".github/**": { prs: [{}, { files: { ".github/note.md": "x\n" } }, {}] },
    "trickster.config.json": { prs: [{}, { files: { "trickster.config.json": `${minimalConfig()}\n` } }, {}] },
    "a fork": { prs: [{}, {}, {}], after: (p) => p.edit(2, { isCrossRepository: true, fork: true }) },
    "a protected head": { prs: [{}, {}, {}], opts: { branches: { base: "main", protected: ["feature/pr2"] } } },
    "a draft": { prs: [{}, {}, {}], after: (p) => p.edit(2, { isDraft: true }) },
    "no approved fact": { prs: [{}, { story: { approved: false } }, {}] },
    "approved at another head": { prs: [{}, { story: { approved: false } }, {}], after: (p) => p.fact(2, "approved", "reviewer", { sha: A }) },
    "a head trickster-train/x": { prs: [{}, {}, {}], after: (p) => rename(p, "trickster-train/x") },
    "a head Trickster-Train/x": { prs: [{}, {}, {}], after: (p) => rename(p, "Trickster-Train/x") },
    "CONFLICTING on GitHub": { prs: [{}, {}, {}], env: { FAKE_GH_MERGE_REFUSE: "2" } },
    "head moved": { prs: [{}, {}, {}], after: (p) => p.edit(2, { headRefOid: "b".repeat(40), stale: true }) },
  };
  const rename = (p, name) => { p.remoteGit("update-ref", `refs/heads/${name}`, p.heads[1]); p.remoteGit("update-ref", "-d", "refs/heads/feature/pr2"); p.edit(2, { headRefName: name }); };
  for (const [name, { prs, opts, after, env }] of Object.entries(cases)) await t.test(name, T, (t) => {
    const p = gtrain(t, prs, opts);
    if (after) after(p);
    const run = p.train([], env);
    assert.equal(run.status, 0, say(run));
    assert.equal(say(run).split(/\r?\n/).filter((line) => /PR #2 left the train: \S/.test(line)).length, name === "a draft" ? 0 : 1, say(run));
    assert.deepEqual(p.facts().filter((one) => String(one.story) === "2" && ["merged", "red"].includes(one.kind)), [], "no fact for the PR left out");
    assert.deepEqual(merged(p), [1, 3], say(run));
    assert.ok(p.facts("merged").every((one) => one.data.train === 2));
    gone(p);
  });
});
