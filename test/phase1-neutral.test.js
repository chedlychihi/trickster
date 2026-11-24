const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

function filesOf(...parts) {
  const files = [];
  const walk = (file) => (fs.statSync(file).isDirectory() ? fs.readdirSync(file).forEach((name) => walk(path.join(file, name))) : files.push(file));
  for (const part of parts) walk(path.join(ROOT, part));
  return files;
}

// Split words keep the neutrality test from naming its own forbidden terms.
const FIRST_PROJECT_WORDS = new RegExp([["g", "n", "g"], ["qa", "-reports"], ["pri", "sma"], ["dis", "cord"], ["gui", "ld"],
  ["\\bb", "ot\\b"], ["\\bdev", ":up\\b"], ["\\bw", "ow\\b"], ["war", "craft"]].map((parts) => parts.join("")).join("|"), "i");

test("code, docs and README carry no first-project words", () => {
  for (const file of filesOf("bin", "scripts", "hooks", ".claude-plugin", "docs", "README.md", "package.json")) {
    assert.doesNotMatch(fs.readFileSync(file, "utf8"), FIRST_PROJECT_WORDS, path.relative(ROOT, file));
  }
});

test("no personal paths in code, docs or tests", () => {
  for (const file of filesOf("bin", "scripts", "hooks", "docs", "test", "README.md")) {
    assert.doesNotMatch(fs.readFileSync(file, "utf8"), /[A-Za-z]:[\\/]+Users[\\/]+(?!x[\\/])\w|\/home\/\w|\bDesk[t]op\b/, path.relative(ROOT, file));
  }
});
