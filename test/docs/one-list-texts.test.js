// docs/specs/story-list-line.md, value 6 and part F (#1191): no skill, rule or agent names a command that is gone.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const GONE = [/\bstory batch\b/, /`batch (set|add|remove|order|done|clear|line|show)\b/, /\bstatus step\b/, /\btrack (order|move|remove|loose|keep|decline|first)\b(?=[`" ]*(<|\d|--|`))/,
  /\bnext-list\b/, /\bstory plan\b/];

const texts = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
  const name = `${dir}/${entry.name}`;
  return entry.isDirectory() ? texts(name) : name.endsWith(".md") ? [name] : [];
});

test("texts: no skill, rule or agent names a command that is gone", { timeout: 120000 }, () => {
  const files = [...["skills", "rules", "agents", "docs/rules"].flatMap(texts), "docs/checks.md"];
  const found = files.flatMap((file) => fs.readFileSync(path.join(ROOT, file), "utf8").split("\n")
    .flatMap((line, at) => (GONE.some((gone) => gone.test(line)) ? [`${file}:${at + 1}: ${GONE.find((gone) => gone.test(line)).exec(line)[0]}`] : [])));
  assert.deepEqual(found, []);
});
