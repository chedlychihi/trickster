// #1256: who the call names on a screen change.
const test = require("node:test");
const assert = require("node:assert/strict");
const Gate = require("../../scripts/ship/design-gate");
const { reviewersFor } = require("../../scripts/story/steps-review");

test("on a screen change the ux-reviewer is named alone until the picture check has a verdict", (t) => {
  let results = [];
  for (const [name, answer] of [["on", () => true], ["screenAt", () => true], ["exempt", () => false], ["results", () => results]]) t.mock.method(Gate, name, answer);
  const of = () => reviewersFor({ root: ".", dir: ".", config: { branches: { base: "main" } } }, { id: 1 }, { route: "risky" }, [], "a".repeat(40));
  assert.deepEqual(of().called, ["ux-reviewer"]);
  assert.deepEqual(of().needed, ["card-reviewer", "security-reviewer", "ux-reviewer"], "the approval still waits for all");
  results = [{ data: { verdict: "CHANGES" } }];
  assert.ok(of().called.includes("card-reviewer") && of().called.includes("ux-reviewer"));
  results = [{ data: { verdict: "APPROVED" } }];
  assert.ok(of().called.includes("card-reviewer") && !of().called.includes("ux-reviewer"));
});
