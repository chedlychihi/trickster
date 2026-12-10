// #730 (docs/specs/approval-head.md): an approval counts only at the PR head sha, or over version commits and clean base merges on it: `merge <pr>`,
// the strict route and both trains; rule 2f (CHANGES at the head, a Done story, an open round-cap question) still ends a carried one.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { gating } = require("../helpers/merge-gate");
const { train } = require("../helpers/merge-train");
const { gtrain } = require("../helpers/github-train");
const { put, read } = require("../helpers/ship");

const say = (r) => `${r.stdout}\n${r.stderr}`;
const said = (p, story, sha, verdict = "APPROVED", role = "card-reviewer") => p.fact(story, "verdict", "hook", { role, verdict, sha });
const forced = (p, story) => fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story, kind: "approved", by: "you", via: "forced", data: {} })}\n`);
const withFacts = (p) => {
  const file = path.join(p.state, "facts.jsonl");
  p.fact = (story, kind, by, data = {}) => fs.appendFileSync(file, `${JSON.stringify({ ts: new Date().toISOString(), story, kind, by, data })}\n`);
  p.facts = (kind) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(JSON.parse) : []).filter((one) => !kind || one.kind === kind);
  return p;
};

// #730 (reviews-beside-check.md, "The head an approval counts at"): the approved sha, or only version commits and clean base merges on it
const VERSIONS = { "package.json": '{ "name": "shop", "version": "1.0.0" }\n', ".claude-plugin/plugin.json": '{ "name": "shop", "version": "1.0.0" }\n' };
const commit = (p, files, message) => {
  for (const [file, text] of Object.entries(files)) put(p.wt, file, text);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", message);
};
const bump = (p, extra = "", version = "1.0.1") => commit(p, Object.fromEntries(Object.keys(VERSIONS).map((file) => [file, `{ "name": "shop", "version": "${version}"${extra} }\n`])), `Version ${version}`);
const onBase = (p) => { put(p.main, "B/base.txt", "moved\n"); p.git("add", "-A"); p.git("commit", "-qm", "base moved"); p.git("push", "-q", "origin", "main"); };
const baseMerge = (p) => { onBase(p); gitIn(p.wt, "merge", "-q", "--no-ff", "--no-edit", "main"); };
/** what lands on top of the approved sha and keeps the approval */
const COUNTS = {
  "a version commit": bump, "a clean merge of the base": baseMerge, "a base merge, then a version commit": (p) => { baseMerge(p); bump(p); },
  "a version commit, then a base merge": (p) => { bump(p); baseMerge(p); },
  "two version commits in a row": (p) => { bump(p); bump(p, "", "1.0.2"); },
};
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

test("#730 `merge <pr>` refuses an approval left behind by", { timeout: 300000 }, async (t) => {
  for (const [name, move] of Object.entries(STALE)) await t.test(name, { timeout: 300000 }, (t) => {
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

test("#730 `merge <pr>` still merges after", { timeout: 300000 }, async (t) => {
  const cases = {
    ...COUNTS,
    "a code commit with a forced accept": (p) => { STALE["a code commit"](p); forced(p, 1); },
    "a code commit with an APPROVED held at the new head": (p) => { STALE["a code commit"](p); said(p, 1, gitIn(p.wt, "rev-parse", "HEAD").trim()); },
  };
  for (const [name, move] of Object.entries(cases)) await t.test(name, { timeout: 300000 }, (t) => {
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

test("#730 strict route: the security APPROVED still counts after", { timeout: 300000 }, async (t) => {
  for (const [name, move] of Object.entries(COUNTS)) await t.test(name, { timeout: 300000 }, (t) => {
    const { p } = strict(t);
    move(p);
    p.publish();
    mergedOne(p);
  });
});

test("#730 strict route: a code commit after the security APPROVED is refused, naming both shas", { timeout: 300000 }, (t) => {
  const { p, sha } = strict(t);
  STALE["a code commit"](p);
  const head = p.publish();
  const done = p.merge();
  assert.notEqual(done.status, 0, say(done));
  refuses(say(done), sha, head, "security-reviewer");
  assert.equal(read(p.file)[0].state, "OPEN");
});

test("#730 strict route: a security CHANGES at a version commit wins over the APPROVED under it", { timeout: 300000 }, (t) => {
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
  test(`#730 ${route} train takes a PR whose approval still counts after`, { timeout: 300000 }, async (t) => {
    for (const [name, move] of Object.entries(COUNTS)) await t.test(name, { timeout: 300000 }, (t) => {
      const p = make(t, ONE);
      moved(p, move);
      const done = p.train();
      assert.equal(done.status, 0, say(done));
      assert.deepEqual(p.facts("merged").map((one) => one.data.pr), [1], say(done));
    });
  });

  /** a carried approval still meets rule 2f: a CHANGES at the head, a Done story and an open round-cap question end it */
  const store = (p) => require("../../scripts/story/store").openStore(p.main);
  const CLOSED = {
    "a card CHANGES at the carried head": (p, head) => said(p, 1, head, "CHANGES"),
    "a Done story": (p) => assert.equal(store(p).record({ story: "1", kind: "merged", by: "trickster", data: { pr: 102 } }).status, 200),
    "an open round-cap question": (p, head) => assert.ok(!store(p).change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => (item.id === 1
      ? require("../../scripts/story/round-cap").ask(item, { sha: head, findings: ["A/pr1.txt:1 a problem"], fixRounds: 3, more: 0, now: Date.now() }) : item)) } })).error),
  };
  test(`#730 ${route} train refuses a carried approval when rule 2f ends it`, { timeout: 300000 }, async (t) => {
    for (const [name, close] of Object.entries(CLOSED)) await t.test(name, { timeout: 300000 }, (t) => {
      const p = make(t, ONE);
      close(p, moved(p, baseMerge));
      const done = p.train();
      assert.deepEqual(p.facts("merged").filter((one) => one.data.pr === 1), [], say(done));
      assert.equal(p.states()[1], "OPEN", say(done));
    });
  });

  test(`#730 ${route} train leaves a stale approval out, naming both shas, after`, { timeout: 300000 }, async (t) => {
    for (const [name, move] of Object.entries(STALE)) await t.test(name, { timeout: 300000 }, (t) => {
      const p = make(t, ONE);
      const head = moved(p, move);
      const done = p.train();
      assert.match(say(done), left);
      refuses(say(done), p.heads[0], head, "card-reviewer");
      assert.deepEqual(p.facts("merged"), []);
    });
  });
}
