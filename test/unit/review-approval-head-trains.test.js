// #730 (docs/specs/approval-head.md): an approval counts only at the PR head sha, or over version commits and clean base merges on it: both trains;
// `merge <pr>` and the strict route are in review-approval-head.test.js (#788: one file passed the 300 s file limit on the Windows runner)
// rule 2f (CHANGES at the head, a Done story, an open round-cap question) still ends a carried one.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gitIn } = require("../helpers/project");
const { train } = require("../helpers/merge-train");
const { gtrain } = require("../helpers/github-train");
const { put, read } = require("../helpers/ship");
const { say, said, VERSIONS, baseMerge, COUNTS, STALE, refuses } = require("../helpers/approval-head");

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
