// Spec ready (docs/specs/spec-ready.md, story #857), the Rules line: with builders 0 no agent starts, so `trickster check
// --light` prints the spec-ready answer once, beside its tests-written record; a saved `warn` stays a warning. #1078 value 8:
// with a builder a gap stops the start. The doors' own warn mode: test/story/spec-ready-journeys.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { shipping } = require("../helpers/ship");

test("rules: check --light prints the not-ready line once, as a warning, next to its tests-written record, and goes on", { timeout: 300000 }, (t) => {
  const p = shipping(t, { work: { profiles: { normal: { builders: 0, specReady: "warn" } } } });
  assert.equal(p.run("story", ["add", "Cart é", "--kind", "fix"], { cwd: p.main }).status, 0);
  p.commit("test/cart.test.js", "// failing\n", "Tests first: cart (failing)");
  p.commit("src/cart.js", "module.exports = 1;\n", "Fix cart");
  const run = p.run("check", ["--light", "--story", "1"]);
  const out = `${run.stdout}${run.stderr}`;
  assert.equal(run.status, 0, out);
  assert.match(out, /recorded tests-written for #1/);
  assert.match(out, /warning: #1: the spec is not ready: no spec found/);
  assert.equal(out.split("the spec is not ready").length - 1, 1, "once");
});

test("a clone still on light stops a builder start at a spec gap, with 1 builder as with 2", { timeout: 300000 }, (t) => {
  const p = shipping(t, { work: { profiles: { normal: { builders: 1 } } } });
  assert.equal(p.run("story", ["add", "Cart é", "--kind", "fix"], { cwd: p.main }).status, 0);
  p.git("config", "trickster.work", "light");
  const done = p.run("story", ["can-start", "1", "--as", "builder"], { cwd: p.main });
  assert.equal(done.status, 1, `${done.stdout}${done.stderr}`);
  assert.match(`${done.stdout}${done.stderr}`, /the spec is not ready/);
});
