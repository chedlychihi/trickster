// #1355: a spec names the established concept of each side once; every later step uses the same names instead of searching again.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (...file) => fs.readFileSync(path.join(__dirname, "..", "..", ...file), "utf8").replace(/\s+/g, " ");

test("the spec template has one Concepts line right after the goal, with the four sides", () => {
  const rule = read("rules", "feature-spec.md");
  assert.match(rule, /Goal: <[^>]+> Concepts: problem <[^>]+>; design <[^>]+>; implementation <[^>]+>; code <[^>]+>/);
  assert.match(rule, /only the sides that apply/i);
  assert.match(rule, /`none known`, never a made-up name/);
});

test("the writer names the concepts first and searches with them, without a search only for names", () => {
  const writer = read("agents", "spec-writer.md");
  assert.match(writer, /1\. Name the concepts \(`Concepts:`[^)]*\)/);
  assert.match(writer, /no search only for a name/i);
});

test("the critic checks the names, and the card hands them on", () => {
  assert.match(read("agents", "spec-reviewer.md"), /`Concepts:`[^.]*(wrong|made-up)/);
  assert.match(read("skills", "orchestrate", "job-card.md"), /`Concepts:`[^.]*card, tests, findings and lessons/);
});
