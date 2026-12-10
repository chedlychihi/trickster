// #887: `story set <id> --branch <b> --force "<reason>"` moves a link whose branch has no PR and no remote copy; a pushed
// branch, a PR, an unknown remote or a missing reason keeps "one story, one branch". The move is a forced fact that replays.
const test = require("node:test");
const assert = require("node:assert/strict");
const { inbox } = require("../helpers/inbox-work");
const { story } = require("../helpers/simplify");
const { bareRemote } = require("../helpers/project");
const { typedSet } = require("../../scripts/story/typed-set");

const T = { timeout: 180000 };
const OLD = "feature/a-1-old";
const NEW = "feature/a-1-new";
const setup = (t, link, { remote = true } = {}) => {
  const p = inbox(t, [story(1, { kind: "chore", link })]);
  if (remote) bareRemote(p);
  return p;
};
const move = (p, force = "wrong branch") => typedSet(p.store(), 1, { branch: NEW }, { agent: false, force });

test("an unpushed branch with no PR moves with a reason, as a forced fact that replays", T, (t) => {
  const p = setup(t, { pr: null, branch: OLD });
  const result = move(p);
  assert.equal(result.error, undefined);
  assert.equal(p.item(1).link.branch, NEW);
  const fact = p.facts().trim().split("\n").map((row) => JSON.parse(row)).find((one) => one.kind === "forced");
  assert.deepEqual([fact.data.fields.branch, fact.data.fields.movedFrom, fact.data.reason], [NEW, OLD, "wrong branch"]);
  assert.equal(p.store().read().items[0].link.branch, NEW, "a reread (fact replay) keeps the move");
});

test("a pushed branch, a missing reason and an unknown remote keep the refusal", T, (t) => {
  const pushed = setup(t, { pr: null, branch: OLD });
  pushed.git("push", "-q", "origin", `main:refs/heads/${OLD}`);
  assert.equal(move(pushed).status, 409);
  assert.equal(move(setup(t, { pr: null, branch: OLD }), "  ").status, 409);
  assert.equal(move(setup(t, { pr: null, branch: OLD }, { remote: false })).status, 409, "no origin: fail closed");
  assert.equal(pushed.item(1).link.branch, OLD);
});

test("a linked PR keeps the refusal", T, (t) => {
  const p = setup(t, { pr: 405, branch: OLD });
  assert.equal(move(p).status, 409);
});

test("replay: a forced fact with movedFrom frees only a branch move, never a PR relink or a wrong movedFrom", T, (t) => {
  const forced = (p, fields) => p.store().record({ story: "1", kind: "forced", by: "claude", via: "forced", data: { fields, reason: "r" } });
  const linked = setup(t, { pr: 405, branch: OLD });
  forced(linked, { pr: 999, movedFrom: "x" });
  forced(linked, { branch: NEW, movedFrom: OLD });
  assert.deepEqual([linked.store().read().items[0].link.pr, linked.store().read().items[0].link.branch], [405, OLD], "a PR link never moves");
  const wrong = setup(t, { pr: null, branch: OLD });
  forced(wrong, { branch: NEW, movedFrom: "x" });
  assert.equal(wrong.store().read().items[0].link.branch, OLD, "movedFrom must be the linked branch");
});
