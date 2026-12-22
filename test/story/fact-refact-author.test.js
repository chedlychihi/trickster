// #1001: `story refact` judges a line by its author's role (from the hook's agent facts), like the stop: a risky story's builder never records tests-written.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gating } = require("../helpers/review-gate");
const { branchOf, stopOf, refact } = require("../helpers/fact-refusals");

test("refact refuses a builder's tests-written line on a risky story", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const file = path.join(p.state, "stories.json");
  const state = JSON.parse(fs.readFileSync(file, "utf8"));
  state.items.find((one) => one.id === 1).route = { path: "risky" };
  fs.writeFileSync(file, JSON.stringify(state, null, 2));
  const [sha] = branchOf(p, "feature/t2", [["A/first.test.js", "Tests first: first (failing)"]]);
  assert.equal(p.start("builder", { branch: "feature/t2" }).status, 0);
  stopOf(p, `DONE: built\nProcesses left: none\nfact: tests-written branch=feature/t2 commit=${sha} failing=2`, "builder-1", "builder");
  assert.equal(p.factsOf("tests-written").length, 0);
  const done = refact(p);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /risky/);
  assert.equal(p.factsOf("tests-written").length, 0);
});
