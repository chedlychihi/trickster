// The story invariants as pure rules (docs/specs/self-maintaining-stories.md Invariants; Test plan "Part 1, rules"):
// checkInvariants({ items, facts, prs }) → [{ invariant, story, cause, fix }], prs null when gh is absent. Each edge
// beside the break it borders.
const test = require("node:test");
const assert = require("node:assert/strict");

const AT = "2026-11-20T10:00:00.000Z";
const item = (id, fields = {}) => ({ id, title: `Story ${id}`, kind: "feature", stage: "todo", needs: null, agent: null, link: null, steps: [], log: [], stageLog: [], ...fields });
const fact = (story, kind, data = {}) => ({ ts: AT, story: String(story), kind, by: "trickster", data });
const steps = (count) => Array.from({ length: count }, (_, at) => ({ id: at + 1, text: `Step ${at + 1}`, done: false }));
// required in each test, so each fails on its own until the checker exists
const breaks = (input) => require("../scripts/story/check-invariants").checkInvariants({ facts: [], prs: [], worktrees: [], ...input }).map((one) => `${one.invariant}:${String(one.story).replace(/^#/, "")}`);

test("invariant 1: a part story whose link moved to the next open PR is clean; still on the merged part, it breaks", () => {
  const facts = [fact(1, "pr", { pr: 201 }), fact(1, "merged", { pr: 201, part: true }), fact(1, "pr", { pr: 202 })];
  const prs = [{ number: 201, state: "MERGED" }, { number: 202, state: "OPEN" }];
  assert.deepEqual(breaks({ items: [item(1, { stage: "building", parts: 2, link: { pr: 202, part: true } })], facts, prs }), []);
  assert.deepEqual(breaks({ items: [item(1, { stage: "building", parts: 2, link: { pr: 201, part: true } })], facts, prs }), ["1:1"]);
});

test("invariant 2: a Done story resolved --no-pr is clean; Done with no merge record and no resolution breaks", () => {
  const noPr = item(1, { stage: "done", doneAt: AT, resolution: { kind: "done", reason: "docs only", by: "you", at: AT } });
  assert.deepEqual(breaks({ items: [noPr], facts: [fact(1, "resolved", { kind: "done", reason: "docs only" })] }), []);
  assert.deepEqual(breaks({ items: [item(1, { stage: "done", doneAt: AT })] }), ["2:1"]);
});

test("invariant 4: exactly 10 open steps is clean; the 11th breaks", () => {
  assert.deepEqual(breaks({ items: [item(1, { steps: steps(10) })] }), []);
  assert.deepEqual(breaks({ items: [item(1, { steps: steps(11) })] }), ["4:1"]);
});

test("invariant 8: without gh (prs null) a closed PR is not judged; with gh it breaks", () => {
  const items = [item(1, { stage: "checks", link: { pr: 108 } })];
  assert.deepEqual(breaks({ items, prs: null }), []);
  assert.deepEqual(breaks({ items, prs: [{ number: 108, state: "CLOSED" }] }), ["8:1"]);
});
