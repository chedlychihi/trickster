// #1304: comments in code stay true. One home for the rule, and its readers name it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n");

test("comments rule: the home holds both values, the kinds not judged and the reviewer cases", { timeout: 120000 }, () => {
  const text = read("rules/no-shortcuts.md");
  const section = /^## Comments\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(text)?.[1];
  assert.ok(section, "no ## Comments section");
  for (const word of [/code cannot show/i, /history/i, /same commit/i, /Oldest first/, /story number/i,
    /licen[cs]e/i, /doc comments/i, /directives/i, /`early:`/, /`trickster:`/, /`shortcut:`/,
    /do not change/i, /changed lines/i, /file:line/, /\blow\b/i, /not reported/i]) assert.match(section, word);
  assert.match(text.split("\n## ")[0], /Codex/, "Read by does not name Codex");
});

test("comments rule: the Codex rules and the feature-build skill name it", { timeout: 120000 }, () => {
  assert.match(read("skills/codex/codex-prompt-rules.md"), /comment/i);
  assert.match(read("skills/feature-build/SKILL.md"), /comment/i);
});

test("comments rule: the reviewer's step 3 names a wrong comment, within 40 lines and 6 KB", { timeout: 120000 }, () => {
  const text = read("agents/card-reviewer.md");
  const step = /^3\. ([\s\S]*?)\n\n/m.exec(text)?.[1];
  assert.match(step, /wrong comment/i);
  assert.ok(text.trimEnd().split("\n").length <= 40);
  assert.ok(Buffer.byteLength(text) <= 6144);
});
