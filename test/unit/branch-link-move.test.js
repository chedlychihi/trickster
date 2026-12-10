// #887 gap 1 (owner 10-12): a story's link to a branch with no PR and no remote copy moves with a reason (--force);
// a pushed branch or a PR keeps today's "one story, one branch" refusal.
const test = require("node:test");
const assert = require("node:assert");
const { movableLink } = require("../../scripts/story/links");

const story = (link) => ({ id: 873, link });
const remote = (names) => (branch) => names.includes(branch);

test("an unpushed branch with no PR may move", () => {
  assert.strictEqual(movableLink(story({ branch: "feature/a-873-old" }), { onRemote: remote([]) }), true);
});

test("a pushed branch keeps the refusal", () => {
  assert.strictEqual(movableLink(story({ branch: "feature/a-873-old" }), { onRemote: remote(["feature/a-873-old"]) }), false);
});

test("a branch with a PR keeps the refusal", () => {
  assert.strictEqual(movableLink(story({ branch: "feature/a-873-old", pr: 405 }), { onRemote: remote([]) }), false);
});

test("no link, or a link without a branch, is not a move", () => {
  assert.strictEqual(movableLink(story(undefined), { onRemote: remote([]) }), false);
  assert.strictEqual(movableLink(story({ pr: 12 }), { onRemote: remote([]) }), false);
});

test("an unknown remote state keeps the refusal (fail closed)", () => {
  assert.strictEqual(movableLink(story({ branch: "feature/a-873-old" }), { onRemote: () => null }), false);
});
