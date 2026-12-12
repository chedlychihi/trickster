// Spec ready (docs/specs/spec-ready.md, story #857), the Rules line, value 8: in Light mode no agent starts, so `trickster check
// --light` prints the spec-ready answer once, as a warning (the light profile's default is warn), next to its tests-written
// record. The doors' own warn mode: test/story/spec-ready-journeys.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { shipping } = require("../helpers/ship");

test("rules: check --light prints the not-ready line once, as a warning, next to its tests-written record, and goes on", { timeout: 300000 }, (t) => {
  const p = shipping(t);
  assert.equal(p.run("story", ["add", "Cart é", "--kind", "fix"], { cwd: p.main }).status, 0);
  p.git("config", "trickster.mode", "Light");
  p.commit("test/cart.test.js", "// failing\n", "Tests first: cart (failing)");
  p.commit("src/cart.js", "module.exports = 1;\n", "Fix cart");
  const run = p.run("check", ["--light", "--story", "1"]);
  const out = `${run.stdout}${run.stderr}`;
  assert.equal(run.status, 0, out);
  assert.match(out, /Light mode: recorded tests-written for #1/);
  assert.match(out, /warning: #1: the spec is not ready: no spec found/);
  assert.equal(out.split("the spec is not ready").length - 1, 1, "once");
});
