// #1172 value 10 (docs/specs/workflow-gaps-run-22-12.md, Rules): a path in a spec or card is read without its line suffix.
const test = require("node:test");
const assert = require("node:assert/strict");
const { pathsIn } = require("../../scripts/story/cards");

for (const suffix of [":102", ":12-20", ":12,20"]) {
  test(`a path written with ${suffix} is read without it`, { timeout: 120000 }, () => {
    assert.deepEqual(pathsIn(`\`a/b.js${suffix}\``), ["a/b.js"], "in backticks");
    assert.deepEqual(pathsIn(`- a/b.js${suffix} is changed`), ["a/b.js"], "leading a bullet");
  });
}

test("a Windows drive path is no line suffix", { timeout: 120000 }, () => {
  assert.deepEqual(pathsIn("`C:/work/a.js` `D:\\x\\b.js`"), ["C:/work/a.js", "D:/x/b.js"]);
});
