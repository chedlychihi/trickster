// #886: a screen story designs before it draws, and a product gap is fixed on the spot (owner 10-12).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const read = (rel) => fs.readFileSync(path.join(__dirname, "..", "..", rel), "utf8");

test("feature-build: design before drawing, the ux-reviewer's target from ux-references, never a hand mock", () => {
  const text = read("skills/feature-build/SKILL.md");
  assert.match(text, /Design before drawing/);
  assert.match(text, /ux-research/);
  assert.match(text, /never offer a hand-made mock/i);
});

test("playbook-loop: a product gap is fixed in the same session, never for later", () => {
  const text = read("rules/playbook-loop.md");
  assert.match(text, /product gap[^\n]*\n?[^\n]*same session/i);
  assert.match(text, /never a note or a story for later/);
});
