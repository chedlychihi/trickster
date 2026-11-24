const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

// Same patterns as phase1-neutral.test.js; split words keep this file from naming its own forbidden terms.
const FIRST_PROJECT_WORDS = new RegExp([["g", "n", "g"], ["qa", "-reports"], ["pri", "sma"], ["dis", "cord"], ["gui", "ld"],
  ["\bb", "ot\b"], ["\bdev", ":up\b"], ["\bw", "ow\b"], ["war", "craft"]].map((parts) => parts.join("")).join("|"), "i");
const PERSONAL_PATH = /[A-Za-z]:[\/]+Users[\/]+(?!x[\/])\w|\/home\/\w|\bDesk[t]op\b/;

function docsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? docsFiles(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);
}

test("every file under docs/ has no first-project word and no personal path", () => {
  for (const file of docsFiles(path.join(ROOT, "docs"))) {
    const text = fs.readFileSync(file, "utf8");
    const name = path.relative(ROOT, file);
    assert.doesNotMatch(text, FIRST_PROJECT_WORDS, name);
    assert.doesNotMatch(text, PERSONAL_PATH, name);
  }
});
