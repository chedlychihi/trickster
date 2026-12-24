// The merge train on the GitHub CI route, row 4 of docs/specs/github-merge-train-tests.md: the PRs a train leaves out.
// A draft is skipped without a line (docs/specs/builder-check-on-github.md, value 5).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { put } = require("../helpers/ship");
const { gtrain, NAMES, T, say, merged, gone } = require("../helpers/github-train");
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
  // #1282: a shipped draft waits for its check: the train opens a green one and says why it leaves a red one
  const shipped = (bucket) => (p) => {
    p.edit(2, { isDraft: true });
    const row = { kind: "ship", branch: "feature/pr2", status: "green", sha: p.heads[1], pr: 2, draft: true, lanes: [], seconds: 1, at: new Date().toISOString() };
    fs.appendFileSync(path.join(p.state, "runs.jsonl"), `${JSON.stringify(row)}\n`);
    if (bucket === "fail") put(p.dir, "github.json.checks", JSON.stringify({ 2: NAMES.map((name) => ({ name, bucket, workflow: "trickster-ci", event: "pull_request", link: "https://github.com/acme/shop/actions/runs/2/job/1" })) }));
  };
  cases["a shipped draft, check red"] = { prs: [{}, {}, {}], after: shipped("fail"), why: /draft until its check is green/ };
  cases["a shipped draft, check green"] = { prs: [{}, {}, {}], after: shipped("pass"), taken: [1, 2, 3] };
  const rename = (p, name) => { p.remoteGit("update-ref", `refs/heads/${name}`, p.heads[1]); p.remoteGit("update-ref", "-d", "refs/heads/feature/pr2"); p.edit(2, { headRefName: name }); };
  for (const [name, { prs, opts, after, env, why = /\S/, taken = [1, 3] }] of Object.entries(cases)) await t.test(name, T, (t) => {
    const p = gtrain(t, prs, opts);
    if (after) after(p);
    const run = p.train([], env);
    assert.equal(run.status, 0, say(run));
    const lines = say(run).split(/\r?\n/).filter((line) => /PR #2 left the train: /.test(line) && why.test(line));
    assert.equal(lines.length, name === "a draft" || taken.includes(2) ? 0 : 1, say(run));
    if (!taken.includes(2)) assert.deepEqual(p.facts().filter((one) => String(one.story) === "2" && ["merged", "red"].includes(one.kind)), [], "no fact for the PR left out");
    assert.deepEqual(merged(p), taken, say(run));
    assert.ok(p.facts("merged").every((one) => one.data.train === taken.length));
    gone(p);
  });
});
