// Faults found before the critic (docs/specs/early-findings.md, Test plan "Texts", story #1187): the four steps an agent
// would skip if its text did not ask for them.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n");

test("the row Any data asks for the cases two at once and sums", () => {
  const row = /^\| Any data \|[^\n]*$/m.exec(read("rules/component-sheet.md"))?.[0] ?? "";
  assert.match(row, /two at once/i);
  assert.match(row, /\bsums?\b/i);
});

test("ux-draw.md: the drafter answers the lenses before the hand-in and writes each no", () => {
  const text = read("skills/orchestrate/ux-draw.md");
  assert.match(text, /The four lenses/);
  assert.match(text, /each ["`]?no["`]?\b/i);
});

test("ux-round.md: no reader starts while a break is open, and the Breaks: line is the proof", () => {
  const text = read("skills/orchestrate/ux-round.md");
  assert.match(text, /no (reader|read)[^\n]*break:|break:[^\n]*no (reader|read)/i);
  assert.match(text, /`Breaks: /);
});

test("ux-read.md: each finding ends with where it could have been caught", () => {
  assert.match(read("skills/orchestrate/ux-read.md"), /finding[^\n]*`brief`[^\n]*`drawing`[^\n]*`script`[^\n]*`critic`/i);
});
