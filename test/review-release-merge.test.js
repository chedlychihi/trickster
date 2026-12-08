// #715 (docs/specs/reviews-beside-check.md, Test plan rows 31-36): the merge and the train. A held approval is released at the
// merge (`merge <pr>` after its gates, `ready` before the train's refusal); a refused merge writes none; a forced fact never counts.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("./helpers/project");
const { gating } = require("./helpers/merge-gate");
const { train } = require("./helpers/merge-train");
const { gtrain } = require("./helpers/github-train");
const { put, read } = require("./helpers/ship");
const { NAMES, run } = require("./helpers/ci-clock");

const T = { timeout: 300000 };
const say = (r) => `${r.stdout}\n${r.stderr}`;
const approvals = (p) => p.facts("approved").filter((one) => one.via !== "forced");
const said = (p, story, sha, verdict = "APPROVED", role = "card-reviewer") => p.fact(story, "verdict", "hook", { role, verdict, sha });
/** story `n` built on its branch, so its approval needs the green (a held approval) */
const builtAs = (p, story, branch, sha) => p.fact(story, "built", "hook", { branch, commit: sha });
const forced = (p, story) => fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story, kind: "approved", by: "you", via: "forced", data: {} })}\n`);

function single(t) {
  const p = withFacts(gating(t));
  assert.equal(p.run("story", ["add", "A change", "--kind", "chore", "--branch", "feature/x"], { cwd: p.main }).status, 0);
  p.commit("A/input.txt", "two");
  const sha = p.publish();
  builtAs(p, 1, "feature/x", sha);
  return { p, sha };
}
// gating's fixture writes facts through the helper below (as helpers/merge-train.js does)
const withFacts = (p) => {
  const file = path.join(p.state, "facts.jsonl");
  p.fact = (story, kind, by, data = {}) => fs.appendFileSync(file, `${JSON.stringify({ ts: new Date().toISOString(), story, kind, by, data })}\n`);
  p.facts = (kind) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(JSON.parse) : []).filter((one) => !kind || one.kind === kind);
  return p;
};

test("#715 row 31: a held approval and `trickster merge <pr>` passing its gates: the approved fact (by merge, with sha) is written and the PR merges", T, (t) => {
  const { p, sha } = single(t); withFacts(p);
  said(p, 1, sha);
  const done = p.merge();
  assert.equal(done.status, 0, say(done));
  assert.equal(read(p.file)[0].state, "MERGED");
  assert.deepEqual(approvals(p).map((one) => [one.by, one.data.sha]), [["merge", sha]]);
});

test("#715 row 32: the merge's gate refuses (no green status): no approved fact, the refusal unchanged", T, (t) => {
  const { p, sha } = single(t); withFacts(p);
  said(p, 1, sha);
  put(p.dir, "github.json.statuses", JSON.stringify({ [sha]: [{ context: "local checks", state: "failure" }] }));
  const done = p.merge();
  assert.notEqual(done.status, 0);
  assert.match(say(done), /has no green local checks status/);
  assert.equal(approvals(p).length, 0);
  assert.equal(read(p.file)[0].state, "OPEN");
});

test("#715 row 33: train: a forced approved and no APPROVED verdict is not ready; the released one merges", T, (t) => {
  const p = train(t, [{ story: { approved: false } }, {}]);
  forced(p, 1);
  const done = p.train();
  assert.equal(done.status, 0, say(done));
  assert.match(say(done), /PR #1 not ready/);
  assert.deepEqual(p.states(), { 1: "OPEN", 2: "MERGED" });
});

test("#715 row 34: train, local route: a held approval, then the check's green releases it and the train takes the PR", T, (t) => {
  const p = train(t, [{ story: { approved: false } }]);
  builtAs(p, 1, "feature/pr1", p.heads[0]); said(p, 1, p.heads[0]);
  gitIn(p.wt, "checkout", "-q", "feature/pr1");
  const check = p.run("check", ["--light", "--story", "1"]);
  assert.equal(check.status, 0, say(check));
  assert.deepEqual(approvals(p).map((one) => [one.by, one.data.sha]), [["check", p.heads[0]]]);
  const done = p.train();
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.states(), { 1: "MERGED" });
});

test("#715 row 35: train: the PR status is green with no checks.json entry here: `ready` settles (by merge) and the train takes it", T, (t) => {
  const p = train(t, [{ story: { approved: false } }]);
  builtAs(p, 1, "feature/pr1", p.heads[0]); said(p, 1, p.heads[0]);
  assert.equal(fs.existsSync(path.join(p.trust, "checks.json")), false);
  const done = p.train();
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(approvals(p).map((one) => [one.by, one.data.sha]), [["merge", p.heads[0]]]);
  assert.deepEqual(p.states(), { 1: "MERGED" });
});

test("#715 row 35: train: with a CHANGES at the head instead the PR is not ready and no approved is written", T, (t) => {
  const p = train(t, [{ story: { approved: false } }]);
  builtAs(p, 1, "feature/pr1", p.heads[0]); said(p, 1, p.heads[0], "CHANGES");
  const done = p.train();
  assert.match(say(done), /PR #1 not ready/);
  assert.equal(approvals(p).length, 0);
  assert.deepEqual(p.states(), { 1: "OPEN" });
});

test("#715 row 36: readChecks and finalChecks read, print and refuse as before (no timeout asked)", T, (t) => {
  const p = gating(t);
  p.publish();
  put(p.dir, "github.json.checks", JSON.stringify({ 1: [run(NAMES[0], "fail"), run(NAMES[1])] }));
  const saved = { ...process.env };
  Object.assign(process.env, p.env);
  t.after(() => { for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key]; Object.assign(process.env, saved); });
  const { context } = require("../scripts/ship/context");
  const { readChecks } = require("../scripts/ship/pr-checks");
  const { finalChecks } = require("../scripts/ship/ci-merge");
  const { withDefaults } = require("../scripts/lib/config");
  const ctx = context(p.wt);
  assert.deepEqual(readChecks(ctx, p.repo, 1).checks.map((one) => [one.name, one.bucket]), [[NAMES[0], "fail"], [NAMES[1], "pass"]]);
  const gate = { config: withDefaults({ ...read(path.join(p.wt, "trickster.config.json")), prGate: { ci: "github", requiredChecks: NAMES } }) };
  const pr = { number: 1, headRefOid: gitIn(p.wt, "rev-parse", "HEAD").trim() };
  const lines = [], log = console.log;
  console.log = (text) => lines.push(String(text));
  try { assert.throws(() => finalChecks(ctx, gate, p.repo, pr), /required PR checks not green: check \(ubuntu-latest\) fail/); } finally { console.log = log; }
  assert.deepEqual(lines, [`PR check ${NAMES[0]}: fail`, `PR check ${NAMES[1]}: pass`]);
});

// #730 (reviews-beside-check.md, "The head an approval counts at"): the approved sha, or only version commits and clean base merges on it
const VERSIONS = { "package.json": '{ "name": "shop", "version": "1.0.0" }\n', ".claude-plugin/plugin.json": '{ "name": "shop", "version": "1.0.0" }\n' };
const commit = (p, files, message) => {
  for (const [file, text] of Object.entries(files)) put(p.wt, file, text);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", message);
};
const bump = (p, extra = "") => commit(p, Object.fromEntries(Object.keys(VERSIONS).map((file) => [file, `{ "name": "shop", "version": "1.0.1"${extra} }\n`])), "Version 1.0.1");
const onBase = (p) => { put(p.main, "B/base.txt", "moved\n"); p.git("add", "-A"); p.git("commit", "-qm", "base moved"); p.git("push", "-q", "origin", "main"); };
const baseMerge = (p) => { onBase(p); gitIn(p.wt, "merge", "-q", "--no-ff", "--no-edit", "main"); };
/** what lands on top of the approved sha and keeps the approval */
const COUNTS = { "a version commit": bump, "a clean merge of the base": baseMerge, "a base merge, then a version commit": (p) => { baseMerge(p); bump(p); } };
/** and what ends it */
const STALE = {
  "a code commit": (p) => commit(p, { "A/more.txt": "more\n" }, "more code"),
  "a version commit that changes more than the version": (p) => bump(p, ', "bin": "x.js"'),
  "a base merge with an edit of its own": (p) => {
    onBase(p); gitIn(p.wt, "merge", "-q", "--no-ff", "--no-commit", "main");
    commit(p, { "A/extra.txt": "slipped in\n" }, "Merge main");
  },
  "a merge of another branch": (p) => {
    const branch = gitIn(p.wt, "rev-parse", "--abbrev-ref", "HEAD").trim();
    gitIn(p.wt, "checkout", "-q", "-b", "side"); commit(p, { "A/side.txt": "side\n" }, "side");
    gitIn(p.wt, "checkout", "-q", branch); gitIn(p.wt, "merge", "-q", "--no-ff", "--no-edit", "side");
  },
};
/** story 1 on feature/x with the version files, published at `sha` */
function versioned(t, { file = "A/input.txt", extra } = {}) {
  const p = withFacts(gating(t, extra));
  assert.equal(p.run("story", ["add", "A change", "--kind", "chore", "--branch", "feature/x"], { cwd: p.main }).status, 0);
  commit(p, { ...VERSIONS, [file]: "two\n" }, "change");
  return { p, sha: p.publish() };
}
/** the one line that refuses: the approved sha, the head, the reviewer to run */
const refuses = (output, sha, head, role) => assert.ok(output.split(/\r?\n/).some((line) => [sha.slice(0, 7), head.slice(0, 7), role].every((part) => line.includes(part))),
  `one line names ${sha.slice(0, 7)}, ${head.slice(0, 7)} and ${role}:\n${output}`);
const mergedOne = (p) => {
  const done = p.merge();
  assert.equal(done.status, 0, say(done));
  assert.equal(read(p.file)[0].state, "MERGED");
};

test("#730 `merge <pr>` refuses an approval left behind by", T, async (t) => {
  for (const [name, move] of Object.entries(STALE)) await t.test(name, T, (t) => {
    const { p, sha } = versioned(t);
    p.fact(1, "approved", "hook", { sha });
    move(p);
    const head = p.publish();
    const done = p.merge();
    assert.notEqual(done.status, 0, say(done));
    refuses(say(done), sha, head, "card-reviewer");
    assert.equal(read(p.file)[0].state, "OPEN");
  });
});

test("#730 `merge <pr>` still merges after", T, async (t) => {
  const cases = {
    ...COUNTS,
    "a code commit with a forced accept": (p) => { STALE["a code commit"](p); forced(p, 1); },
    "a code commit with an APPROVED held at the new head": (p) => { STALE["a code commit"](p); said(p, 1, gitIn(p.wt, "rev-parse", "HEAD").trim()); },
  };
  for (const [name, move] of Object.entries(cases)) await t.test(name, T, (t) => {
    const { p, sha } = versioned(t);
    p.fact(1, "approved", "hook", { sha });
    move(p);
    p.publish();
    mergedOne(p);
  });
});

/** a PR on a risky path (strict) whose security-reviewer APPROVED `sha` */
function strict(t) {
  const { p, sha } = versioned(t, { file: "A/zone/x.txt", extra: { prGate: { router: { riskyPaths: ["A/zone/**"] } } } });
  said(p, 1, sha, "APPROVED", "security-reviewer");
  return { p, sha };
}

test("#730 strict route: the security APPROVED still counts after", T, async (t) => {
  for (const [name, move] of Object.entries(COUNTS)) await t.test(name, T, (t) => {
    const { p } = strict(t);
    move(p);
    p.publish();
    mergedOne(p);
  });
});

test("#730 strict route: a code commit after the security APPROVED is refused, naming both shas", T, (t) => {
  const { p, sha } = strict(t);
  STALE["a code commit"](p);
  const head = p.publish();
  const done = p.merge();
  assert.notEqual(done.status, 0, say(done));
  refuses(say(done), sha, head, "security-reviewer");
  assert.equal(read(p.file)[0].state, "OPEN");
});

test("#730 strict route: a security CHANGES at a version commit wins over the APPROVED under it", T, (t) => {
  const { p } = strict(t);
  bump(p);
  said(p, 1, p.publish(), "CHANGES", "security-reviewer");
  const done = p.merge();
  assert.notEqual(done.status, 0, say(done));
  assert.equal(read(p.file)[0].state, "OPEN");
});

/** PR #1 of a train moved on by `move`, as GitHub shows it (green status at the new head) → that head */
function moved(p, move) {
  gitIn(p.wt, "checkout", "-q", "feature/pr1");
  move(p);
  const head = gitIn(p.wt, "rev-parse", "HEAD").trim();
  gitIn(p.wt, "push", "-q", "origin", "HEAD:refs/heads/feature/pr1");
  gitIn(p.dir, "--git-dir", p.remote, "update-ref", "refs/pull/1/head", head);
  put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr) => (pr.number === 1 ? { ...pr, headRefOid: head } : pr))));
  put(p.dir, "github.json.statuses", JSON.stringify({ [head]: [{ context: "local checks", state: "success" }] }));
  return head;
}
const ONE = [{ files: { ...VERSIONS, "A/pr1.txt": "one\n" } }];

for (const [route, make, left] of [["local", train, /PR #1 not ready/], ["GitHub", gtrain, /PR #1 left the train/]]) {
  test(`#730 ${route} train takes a PR whose approval still counts after`, T, async (t) => {
    for (const [name, move] of Object.entries(COUNTS)) await t.test(name, T, (t) => {
      const p = make(t, ONE);
      moved(p, move);
      const done = p.train();
      assert.equal(done.status, 0, say(done));
      assert.deepEqual(p.facts("merged").map((one) => one.data.pr), [1], say(done));
    });
  });

  test(`#730 ${route} train leaves a stale approval out, naming both shas, after`, T, async (t) => {
    for (const [name, move] of Object.entries(STALE)) await t.test(name, T, (t) => {
      const p = make(t, ONE);
      const head = moved(p, move);
      const done = p.train();
      assert.match(say(done), left);
      refuses(say(done), p.heads[0], head, "card-reviewer");
      assert.deepEqual(p.facts("merged"), []);
    });
  });
}
