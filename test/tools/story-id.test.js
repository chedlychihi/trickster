// The story-id helper (scripts/lib/story-id.js): a local id `<n>`, or `<clone>-<n>` as the other clone sees it
// (spec Flow 5: the clone's id is one letter). Existing numeric ids stay valid.
const test = require("node:test");
const assert = require("node:assert/strict");
const { isStoryId, trimStoryId } = require("../../scripts/lib/story-id");

test("a positive integer, an all-digit string or a clone-prefixed id is a story id", () => {
  for (const value of [713, 1, "713", "0042", "a-7", "z-120"]) assert.equal(isStoryId(value), true, String(value));
});

test("anything else is not", () => {
  for (const value of [undefined, null, "", "undefined", 0, "abc", "12a", "-3", -3, 1.5, "1.5", " ", "a-", "ab-7", "A-7", "a7", "7-a"]) {
    assert.equal(isStoryId(value), false, String(value));
  }
});

test("isStoryId trims: ' 713 ' and ' a-7 ' are story ids, blank is not, 0 stays false", () => {
  assert.equal(isStoryId(" 713 "), true);
  assert.equal(isStoryId("\t42\n"), true);
  assert.equal(isStoryId(" a-7\r\n"), true);
  assert.equal(isStoryId("  "), false);
  assert.equal(isStoryId(0), false);
  assert.equal(isStoryId(" 0 "), true, "an all-digit string stays a story id, as '0042' is");
  assert.equal(trimStoryId(" a-7 "), "a-7");
});
