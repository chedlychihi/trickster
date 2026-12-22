// #1151 values 4 and 5 (docs/specs/board-keeps-itself.md, Test plan "Rules"): which stories the board check lists first.
// The stories and PRs are test/fixtures/board-check-22-12.json; every story not to be listed is older than the three
// that are, so one wrongly listed takes one of the three places.
const test = require("node:test");
const assert = require("node:assert/strict");
const { open, main, ago } = require("../helpers/triage-pass");
const { board } = require("../helpers/board-check");
const data = require("../fixtures/board-check-22-12.json");

const item = (one, at) => {
  const fields = { addedAt: ago(one.listed ? 2 : 100 - at), ...(one.title ? { title: one.title } : {}), ...(one.parent ? { parent: one.parent } : {}),
    ...(one.pr ? { link: { pr: one.pr, branch: `fix/pr-${one.pr}` } } : {}),
    ...(one.done || one.main ? { resolution: { kind: "done", pr: one.pr, at: ago(3), by: "you", merged: true } } : {}) };
  return (one.main ? main : open)(one.id, fields);
};

test("the built parts and the twin of 22-12 are listed first, and none of the look-alikes is", { timeout: 120000 }, (t) => {
  const p = board(t, data.stories.map(item), { config: { work: { profiles: { normal: { checkStories: 3 } } } } });
  p.prs(data.prs.map((pr) => ({ ...pr, files: pr.files.map((path) => ({ path })) })));
  const listed = data.stories.filter((one) => one.listed).map((one) => one.id);
  assert.deepEqual(p.boardPack().ids.sort((a, b) => a - b), listed.sort((a, b) => a - b));
});
