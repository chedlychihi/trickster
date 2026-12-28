// Spec ready (docs/features/reviews-and-building.md, story #857), the Rules line, value 8: with builders 0 no agent starts, so `trickster check
// --light` prints the spec-ready answer once, as a warning (a saved `warn`), with no tests-written
// record (#1467). The doors' own warn mode: test/story/spec-ready-journeys.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { shipping } = require("../helpers/ship");

test("rules: check --light prints the not-ready line once, as a warning, with no tests-written record, and goes on", { timeout: 300000 }, (t) => {
  const p = shipping(t, { work: { profiles: { normal: { builders: 0, specReady: "warn" } } } });
  assert.equal(p.run("story", ["add", "Cart é", "--kind", "fix"], { cwd: p.main }).status, 0);
  p.commit("test/cart.test.js", "// failing\n", "Tests first: cart (failing)");
  p.commit("src/cart.js", "module.exports = 1;\n", "Fix cart");
  const run = p.run("check", ["--light", "--story", "1"]);
  const out = `${run.stdout}${run.stderr}`;
  assert.equal(run.status, 0, out);
  assert.doesNotMatch(out, /recorded tests-written/);
  assert.match(out, /warning: #1: the spec is not ready: no spec found/);
  assert.equal(out.split("the spec is not ready").length - 1, 1, "once");
});
