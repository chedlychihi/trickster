// The merge train on the GitHub CI route, review round 1 of Part 1 (story #702, docs/specs/github-merge-train.md contract 13-16;
// rows 38-45 of github-merge-train-tests.md): the train PR proven ours and green before every write, the merge commit on the
// base, left-out PRs screened before `ready`, names printed clean, and two rows the first round dropped. Same fixture as
// github-merge-train.test.js; hooks FAKE_GH_AFTER_REREAD (after certify, before ready).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { gtrain, T, say, needs } = require("../helpers/github-train");
const { minimalConfig, gitIn } = require("../helpers/project");
const { put } = require("../helpers/ship");
const Own = require("../../scripts/ship/train-github-own");

const merged = (p) => p.facts("merged").map((one) => one.data.pr).sort();
const gone = (p) => { assert.deepEqual(p.trainRefs(), [], "no train branch left"); assert.ok(!fs.existsSync(p.stateFile), "the state file is gone"); };
const other = (p) => p.remoteGit("update-ref", "refs/heads/release/x", p.base); // a branch a PR could be pointed at
const untouched = (p, run) => {
  assert.equal(run.status, 1, say(run));
  assert.equal(p.calledGh("pr", "ready").length, 0, "nothing written to the train PR: no ready");
  assert.equal(p.mergeCalls().length, 0, "no merge call");
  assert.deepEqual(p.facts("merged"), []);
  assert.deepEqual(p.tags(), ["v0.1.2", "v0.1.2-dev.1"], "no tag");
};

test("38. the train PR retargeted or closed by hand after certify: no ready, no merge, no fact, no tag, one needs-you line, our branch deleted", T, async (t) => {
  const hooks = { "retargeted": "retarget:release/x", "closed by hand": "closed:3" };
  for (const [name, hook] of Object.entries(hooks)) await t.test(name, T, (t) => {
    const p = gtrain(t, [{}, {}], { dev: true });
    other(p);
    const run = p.train([], { FAKE_GH_AFTER_REREAD: hook });
    untouched(p, run);
    assert.equal(p.remoteGit("rev-parse", "refs/heads/release/x"), p.base, "the other branch is untouched");
    assert.equal(p.merges().length, 0);
    assert.equal(needs(run).filter((line) => /#3\b/.test(line)).length, 1, say(run));
    gone(p);
  });
});

test("40. mergedProof: a merge commit with the tip's tree and every member head in it, but not on origin/<base>, is refused (no tag, no fact follow)", T, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster ünit "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const git = (...args) => gitIn(dir, "-c", "user.name=t", "-c", "user.email=t@example.test", ...args).trim();
  git("init", "-q");
  fs.writeFileSync(path.join(dir, "a.txt"), "a\n"); git("add", "-A"); git("commit", "-qm", "base");
  const base = git("rev-parse", "HEAD");
  git("update-ref", "refs/remotes/origin/main", base);
  fs.writeFileSync(path.join(dir, "b.txt"), "b\n"); git("add", "-A"); git("commit", "-qm", "member");
  const tip = git("rev-parse", "HEAD");
  const merge = git("commit-tree", `${tip}^{tree}`, "-p", base, "-p", tip, "-m", "merged into another branch");
  const before = process.env.TRICKSTER_GH;
  process.env.TRICKSTER_GH = path.join(dir, "no gh.js"); // never the real gh: a call fails, so the proof cannot lean on a check read
  try {
    const why = Own.mergedProof({ root: dir }, {}, "acme/shop", { tip, pr: 3, base: "main", members: [{ pr: 1, head: tip }] }, merge);
    assert.match(String(why), /merge commit is not on main/);
  } finally { if (before === undefined) delete process.env.TRICKSTER_GH; else process.env.TRICKSTER_GH = before; }
});

test("41. a required check red, cancelled or rerun after certify: no ready, no merge, no split, the train PR closed, exit 1", T, async (t) => {
  for (const kind of ["red", "cancel", "pending"]) await t.test(kind, T, (t) => {
    const p = gtrain(t, [{}, {}], { dev: true });
    const run = p.train([], { FAKE_GH_AFTER_REREAD: `checks:${kind}` });
    untouched(p, run);
    assert.equal(p.created().length, 1, "no split: one train PR");
    assert.equal(p.trainPrs()[0].state, "CLOSED");
    gone(p);
  });
});

test("42. a draft, a fork, a protected head and a config PR with a standing verdict: left out before ready, no approved fact written for it", T, async (t) => {
  const cases = {
    "a draft": { prs: [{}, {}, {}], after: (p) => p.edit(2, { isDraft: true }) },
    "a fork": { prs: [{}, {}, {}], after: (p) => p.edit(2, { isCrossRepository: true, fork: true }) },
    "a protected head": { prs: [{}, {}, {}], opts: { branches: { base: "main", protected: ["feature/pr2"] } } },
    "a config PR": { prs: [{}, { files: { "trickster.config.json": `${minimalConfig()}\n` } }, {}] },
  };
  for (const [name, { prs, opts, after }] of Object.entries(cases)) await t.test(name, T, (t) => {
    const p = gtrain(t, prs.map((pr, at) => (at === 1 ? { ...pr, story: { approved: false } } : pr)), opts);
    p.fact(2, "verdict", "hook", { role: "card-reviewer", verdict: "APPROVED", sha: p.heads[1] }); // the verdict `settleAtHead` would turn into approved
    if (after) after(p);
    const run = p.train();
    assert.equal(run.status, 0, say(run));
    assert.equal(say(run).split(/\r?\n/).filter((line) => /PR #2 left the train: \S/.test(line)).length, name === "a draft" ? 0 : 1, say(run)); // #956: a draft is skipped without a line
    assert.deepEqual(p.facts("approved").filter((one) => String(one.story) === "2" && one.via !== "forced"), [], "no approved fact for a PR the train leaves out");
    assert.deepEqual(merged(p), [1, 3], say(run));
  });
});

test("43. a ref name with bidi and zero-width characters is printed without them", T, (t) => {
  const p = gtrain(t, [{}, {}, {}]);
  const name = "Trickster-Train/x\u202e\u200bq";
  p.remoteGit("update-ref", `refs/heads/${name}`, p.heads[1]); p.remoteGit("update-ref", "-d", "refs/heads/feature/pr2");
  p.edit(2, { headRefName: name });
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.doesNotMatch(say(run), /[\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/, "no hiding character printed");
  assert.match(say(run), /PR #2 left the train: .*Trickster-Train\/xq/);
});

test("44. (row 5) a PR changing a file the base changed after it forked: red fact `conflicts with main`, the rest merge", T, (t) => {
  const p = gtrain(t, [{}, { files: { "A/same.txt": "pr\n" } }, {}], { base: { "A/same.txt": "base\n" } });
  put(p.main, "A/same.txt", "moved\n");
  p.git("add", "-A"); p.git("commit", "-qm", "base: moved the file"); p.git("push", "-q", "origin", "main");
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.facts("red").map((one) => [String(one.story), one.data.reason]), [["2", "conflicts with main"]]);
  assert.ok(needs(run).some((line) => /#2\b/.test(line)), say(run));
  assert.deepEqual(merged(p), [1, 3]);
});

test("45. (row 10, config half) a PR renaming trickster.config.json is left out; the base's config stays", T, (t) => {
  // the tip-diff refusal of the config file by a base rename cannot be built: git treats a rename to the root as a conflict (row 44),
  // so the rename this row can build is the PR's own, which `screen` leaves out before the tip is made
  const p = gtrain(t, [{}, {}, {}]);
  const config = p.remoteGit("rev-parse", "refs/heads/main:trickster.config.json");
  gitIn(p.wt, "checkout", "-q", "-B", "feature/pr2", p.base);
  gitIn(p.wt, "mv", "trickster.config.json", "trickster.config.old.json");
  gitIn(p.wt, "commit", "-qm", "PR 2 renames the config");
  const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
  gitIn(p.wt, "push", "-q", "-f", "origin", "HEAD:refs/heads/feature/pr2");
  gitIn(p.wt, "checkout", "-q", "feature/x");
  p.remoteGit("update-ref", "refs/pull/2/head", sha);
  p.edit(2, { headRefOid: sha });
  p.fact(2, "approved", "reviewer", { sha });
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.equal(say(run).split(/\r?\n/).filter((line) => /PR #2 left the train: \S/.test(line)).length, 1, say(run));
  assert.equal(p.remoteGit("rev-parse", "refs/heads/main:trickster.config.json"), config, "the base's config stays");
  assert.deepEqual(merged(p), [1, 3]);
});
