// #313 part 3, fix round 1 item 6 (owner 29-11), #1078: with builders 0 no fact is forced. The check (check --light, which ship
// runs too) records tests-written (via tool) when it sees the branch's "Tests first:" commit, and built when it goes
// green with code after it, when no agent wrote them. With a builder the gate is as it was: a missing fact stays missing.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { shipping, put } = require("../helpers/ship");

/** the shipping project with story #1 (a fix) and the branch's commits; p.facts() the facts log */
// builders 0: the main conversation builds
function lightProject(t, { code = true, builders = 0 } = {}) {
  const p = shipping(t, { work: { profiles: { normal: { builders } } } });
  const added = p.run("story", ["add", "Cart é", "--kind", "fix"], { cwd: p.main });
  assert.equal(added.status, 0, added.stderr);
  p.tests = p.commit("test/cart.test.js", "// failing\n", "Tests first: cart (failing)");
  if (code) p.code = p.commit("src/cart.js", "module.exports = 1;\n", "Fix cart");
  p.facts = () => { const file = path.join(p.state, "facts.jsonl"); return fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []; };
  p.check = () => p.run("check", ["--light", "--story", "1"]);
  return p;
}
const kinds = (p, kind) => p.facts().filter((one) => one.kind === kind);

test("builders 0: a builder is refused, and a green check records tests-written and built via tool, once", (t) => {
  const p = lightProject(t);
  const start = p.run("story", ["can-start", "1", "--as", "builder"], { cwd: p.main });
  assert.match(`${start.stdout}${start.stderr}`, /builders is 0/);
  const first = p.check();
  assert.equal(first.status, 0, first.stdout + first.stderr);
  const [written] = kinds(p, "tests-written");
  assert.deepEqual([written?.via, written?.data.commit, written?.data.branch], ["tool", p.tests, "feature/x"]);
  const [built] = kinds(p, "built");
  assert.deepEqual([built?.via, built?.data.commit], ["tool", p.code]);
  assert.equal(p.facts().filter((one) => one.via === "forced").length, 0, "nothing forced");
  assert.equal(p.check().status, 0);
  assert.deepEqual([kinds(p, "tests-written").length, kinds(p, "built").length], [1, 1], "a second check adds no fact");
});

test("builders 0: with only the Tests first commit, tests-written is recorded and built is not", (t) => {
  const p = lightProject(t, { code: false });
  p.check();
  assert.equal(kinds(p, "tests-written").length, 1);
  assert.equal(kinds(p, "built").length, 0);
});

test("with a builder a missing tests-written stays missing; the check records nothing", (t) => {
  const p = lightProject(t, { builders: 2 });
  const run = p.check();
  assert.equal(run.status, 1);
  assert.match(run.stderr, /missing tests-written fact/);
  assert.deepEqual([kinds(p, "tests-written").length, kinds(p, "built").length], [0, 0]);
});

test("builders 0: a tests-written fact an agent wrote is kept, never doubled", (t) => {
  const p = lightProject(t);
  assert.equal(p.run("story", ["fact", "1", "tests-written", "--force", "test setup: no tool wrote it", "--data", JSON.stringify({ branch: "feature/x", commit: p.tests, failing: 2 })], { cwd: p.main }).status, 0);
  p.check();
  assert.equal(kinds(p, "tests-written").length, 1);
  assert.equal(kinds(p, "tests-written")[0].data.failing, 2);
});
