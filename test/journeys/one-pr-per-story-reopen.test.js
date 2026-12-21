// One branch and one PR per main story (docs/specs/one-pr-per-story.md, story #1164), journey one-pr-per-story, Part C: a story reopened after its PR
// merged may take a new branch or an open PR (R7), the link text names a step of the same story or the owner's yes `--split`, and a reopened
// parent reads its own stage, Done only when its own work is (R8, Spec value 5). Story #5 reopened over merged PR #7 on feature/old.
// The rule tests of one story, one PR: test/journeys/one-pr.test.js. The reopen command: test/story/story-reopen.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { simplify, story, main, AT } = require("../helpers/simplify");

const SPLIT_TEXT = /one story, one (?:PR|branch)\. Put the rest in a step of the same story, or a split with the owner's yes \(`?--split`?\)/;
const DONE = { kind: "done", by: "you", at: AT };
const pr = (state, branch = "feature/new") => ({ state, branch });

/** story #5, reopened over its merged PR #7 (branch feature/old); PR #8 as `eight` says */
function reopened(t, eight) {
  const p = simplify(t);
  p.seed([story(5, { title: "Cart totals", link: { pr: 7, branch: "feature/old" }, reopenedPr: 7, reopened: 1 })]);
  p.view({ prs: { 7: pr("MERGED", "feature/old"), ...(eight ? { 8: eight } : {}) } });
  return p;
}

test("one-pr-per-story: a reopened story with its old PR merged takes a new branch", { timeout: 180000 }, (t) => {
  const p = reopened(t);
  p.ok("set", "5", "--branch", "feature/new");
  assert.equal(p.item(5).link.branch, "feature/new");
});

test("one-pr-per-story: a reopened story takes a different PR that is open, and no other number after it", { timeout: 180000 }, (t) => {
  const p = reopened(t, pr("OPEN"));
  p.ok("set", "5", "--pr", "8");
  assert.equal(p.item(5).link.pr, 8);
  p.view({ prs: { 7: pr("MERGED", "feature/old"), 8: pr("OPEN"), 9: pr("OPEN", "feature/more") } });
  p.refuses(["set", "5", "--pr", "9"], SPLIT_TEXT);
  assert.equal(p.item(5).link.pr, 8);
});

test("one-pr-per-story: a reopened story refuses a PR that is closed, unseen or the old one, with the new link text", { timeout: 180000 }, (t) => {
  const p = reopened(t, pr("CLOSED"));
  p.refuses(["set", "5", "--pr", "8"], SPLIT_TEXT);
  p.refuses(["set", "5", "--pr", "9"], SPLIT_TEXT);
  p.refuses(["set", "5", "--pr", "7"], SPLIT_TEXT);
  assert.equal(p.item(5).link.pr, 7);
});

test("one-pr-per-story: a story that was never reopened keeps one story, one PR, in the new words", { timeout: 180000 }, (t) => {
  const p = simplify(t);
  p.seed([story(5, { link: { pr: 7, branch: "feature/old" } })]);
  p.view({ prs: { 7: pr("MERGED", "feature/old"), 8: pr("OPEN") } });
  p.refuses(["set", "5", "--pr", "8"], SPLIT_TEXT);
  p.refuses(["set", "5", "--branch", "feature/new"], SPLIT_TEXT);
});

test("one-pr-per-story: a reopened parent made main by hand reads its own stage, not Done because its children are", { timeout: 180000 }, (t) => {
  const p = simplify(t);
  p.seed([main(5, { title: "Cart totals", link: { pr: 7 }, reopenedPr: 7, reopened: 1 }),
    story(6, { parent: 5, resolution: DONE, doneAt: AT, doneWhen: [] })]);
  p.view({ prs: { 7: pr("MERGED", "feature/old") } });
  const stage = () => p.item(5).stage;
  assert.equal(stage(), "todo", "every child Done, its own work reopened: open");
  p.patch(6, { resolution: undefined, doneAt: null, link: { pr: 9 } });
  p.view({ prs: { 7: pr("MERGED", "feature/old"), 9: pr("OPEN", "feature/p") } });
  assert.equal(stage(), "todo", "a child with an open PR: still its own stage");
});

const AT0 = Date.parse("2026-12-01T09:00:00Z");
/** story #5 Done on PR 7 (a merged fact on file), reopened, with part steps A done, B and C open */
function merged(t) {
  const { makeStep } = require("../../scripts/story/steps");
  const at = Date.parse("2026-12-01T09:00:00Z");
  const step = (id, letter, done = false) => makeStep(id, `Part ${letter}: concern`, { now: at, serves: 1, done });
  const p = simplify(t);
  p.seed([story(5, { title: "Cart totals", link: { pr: 7, branch: "feature/old" }, doneWhen: ["it works"], steps: [step(1, "A", true), step(2, "B"), step(3, "C")], nextStep: 4 })]);
  p.view({ prs: { 7: pr("MERGED", "feature/old"), 8: pr("OPEN", "feature/new") } });
  assert.equal(p.record(5, "merged", { pr: 7 }).status, 200);
  assert.equal(p.item(5).stage, "done");
  p.ok("reopen", "5", "more work");
  return p;
}

test("one-pr-per-story: a reopened story that takes its new PR reads merge while it is open, Done on its merge; the old PR's merged fact stays out", { timeout: 180000 }, (t) => {
  const p = merged(t);
  assert.notEqual(p.item(5).stage, "done");
  p.ok("set", "5", "--pr", "8");
  assert.equal(p.item(5).stage, "merge", "PR 8 is open: the old merged fact for PR 7 does not close it");
  p.view({ prs: { 7: pr("MERGED", "feature/old"), 8: pr("MERGED", "feature/new") } });
  assert.equal(p.item(5).stage, "done");
});

test("one-pr-per-story: a late merged fact for the old PR is ignored: not Done, no part step ticked", { timeout: 180000 }, (t) => {
  const p = merged(t);
  const { makeStep } = require("../../scripts/story/steps");
  p.patch(5, { steps: [makeStep(1, "Part A: concern", { now: AT0, serves: 1, done: true }), makeStep(2, "Part B: concern", { now: AT0, serves: 1 })], nextStep: 3 });
  p.record(5, "merged", { pr: 7 });
  const item = p.item(5);
  assert.notEqual(item.stage, "done");
  assert.deepEqual(item.steps.map((step) => step.done), [true, false]);
  assert.ok(!item.resolution);
});

test("one-pr-per-story: a reopened story refuses an open PR that another story links", { timeout: 180000 }, (t) => {
  const p = merged(t);
  p.seed([{ ...p.item(5) }, story(6, { title: "Other", link: { pr: 8, branch: "feature/new" } })]);
  p.refuses(["set", "5", "--pr", "8"], SPLIT_TEXT);
});

test("one-pr-per-story: reopened twice, the story takes PR 9: it reads merge, not Done by the merges of 7 and 8; Done on the merge of 9", { timeout: 180000 }, (t) => {
  const p = merged(t);
  p.ok("set", "5", "--pr", "8");
  p.view({ prs: { 7: pr("MERGED", "feature/old"), 8: pr("MERGED", "feature/new") } });
  assert.equal(p.record(5, "merged", { pr: 8 }).status, 200);
  assert.equal(p.item(5).stage, "done");
  p.ok("reopen", "5", "even more work");
  p.view({ prs: { 7: pr("MERGED", "feature/old"), 8: pr("MERGED", "feature/new"), 9: pr("OPEN", "feature/third") } });
  p.ok("set", "5", "--pr", "9");
  assert.equal(p.item(5).stage, "merge", "PR 9 is open: the merged facts for 7 and 8 do not close it");
  assert.equal(p.item(5).link.branch, null, "the old merged branch is dropped with the new PR");
  p.view({ prs: { 7: pr("MERGED", "feature/old"), 8: pr("MERGED", "feature/new"), 9: pr("MERGED", "feature/third") } });
  assert.equal(p.record(5, "merged", { pr: 9 }).status, 200);
  assert.equal(p.item(5).stage, "done");
});
