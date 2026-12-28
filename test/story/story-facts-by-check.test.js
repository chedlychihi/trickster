// #313 part 3, fix round 1 item 6 (owner 29-11): with builders 0 no fact is forced. The check (check --light, which ship
// runs too) records built (via tool) when it goes green with code after the "Tests first:" commit and no agent wrote it.
// Test first is read from git in every mode (#1467): no tests-written fact is recorded or asked.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { shipping, put } = require("../helpers/ship");

/** the shipping project with story #1 (a fix) and the branch's commits; p.facts() the facts log */
function lightProject(t, { builders = 0, code = true } = {}) { // builders 0: the main conversation builds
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

test("builders 0: a green check records built via tool, once, and no tests-written", (t) => {
  const p = lightProject(t);
  const first = p.check();
  assert.equal(first.status, 0, first.stdout + first.stderr);
  const [built] = kinds(p, "built");
  assert.deepEqual([built?.via, built?.data.commit], ["tool", p.code]);
  assert.equal(p.facts().filter((one) => one.via === "forced").length, 0, "nothing forced");
  assert.equal(p.check().status, 0);
  assert.deepEqual([kinds(p, "tests-written").length, kinds(p, "built").length], [0, 1], "a second check adds no fact");
});

test("builders 0: with only the Tests first commit, nothing is recorded", (t) => {
  const p = lightProject(t, { code: false });
  p.check();
  assert.deepEqual([kinds(p, "tests-written").length, kinds(p, "built").length], [0, 0]);
});

test("with a builder: the test commit before the code passes with no record", (t) => {
  const p = lightProject(t, { builders: 2 });
  const run = p.check();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.deepEqual([kinds(p, "tests-written").length, kinds(p, "built").length], [0, 0]);
});
