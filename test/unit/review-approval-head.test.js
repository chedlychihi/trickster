// #730 (docs/specs/approval-head.md): an approval counts only at the PR head sha, or over version commits and clean base merges on it: `merge <pr>`
// and the strict route; both trains are in review-approval-head-trains.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { gating } = require("../helpers/merge-gate");
const { read } = require("../helpers/ship");
const { say, said, withFacts, VERSIONS, commit, bump, COUNTS, STALE, refuses } = require("../helpers/approval-head");

const forced = (p, story) => fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story, kind: "approved", by: "you", via: "forced", data: { sha: gitIn(p.wt, "rev-parse", "HEAD").trim() } })}\n`); // #1307: an accept names its commit

/** story 1 on feature/x with the version files, published at `sha` */
function versioned(t, { file = "A/input.txt", extra } = {}) {
  const p = withFacts(gating(t, extra));
  assert.equal(p.run("story", ["add", "A change", "--kind", "chore", "--branch", "feature/x"], { cwd: p.main }).status, 0);
  commit(p, { ...VERSIONS, [file]: "two\n" }, "change");
  return { p, sha: p.publish() };
}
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
  said(p, 1, sha); // #1307: the card-reviewer reads a risky change too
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
  commit(p, { "A/zone/x.txt": "three\n" }, "a risky change"); // #1265: an ordinary file keeps the security approval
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

test("#1180 a forced accept given before the story's merge does not release a later PR", { timeout: 300000 }, async (t) => {
  const cases = {
    "a card CHANGES was accepted": (p, sha) => said(p, 1, sha, "CHANGES"),
    "an approval was left behind": (p, sha) => p.fact(1, "approved", "hook", { sha }),
  };
  for (const [name, before] of Object.entries(cases)) await t.test(name, { timeout: 300000 }, (t) => {
    const { p, sha } = versioned(t);
    before(p, sha);
    forced(p, 1);
    p.fact(1, "merged", "watcher", { pr: 99 });
    STALE["a code commit"](p);
    p.publish();
    const done = p.merge();
    assert.notEqual(done.status, 0, say(done));
    assert.match(say(done), /card-reviewer/);
    assert.equal(read(p.file)[0].state, "OPEN");
  });
});
