// Spec ready (docs/features/reviews-and-building.md, story #857), the Codex door of journey ready-refused (value 6): `trickster codex run`
// asks the same function as the other doors, before the tests-first gate. The fixture's story 1 keeps its tests-written fact
// out of the way (value 11 would let it pass): the facts of that kind are removed first. Fake Codex only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { fixture } = require("../helpers/codex");
const { readySpec } = require("../helpers/spec-ready");

/** The codex fixture whose story 1 has no tests-written fact and no spec, until the test commits one on feature/a-1-value */
function bare(t) {
  const p = fixture(t, true, "patches", {}, { ready: false });
  fs.writeFileSync(p.store.factsFile, fs.readFileSync(p.store.factsFile, "utf8").split("\n").filter((line) => !line.includes('"tests-written"')).join("\n"));
  p.spec = (options) => readySpec(p, 1, { branch: "feature/a-1-value", file: "value.md", ...options });
  return p;
}

test("ready-refused: codex run with no spec found is refused, naming the spec and not the tests", { timeout: 300000 }, (t) => {
  const p = bare(t);
  const run = p.run(["run", "1"]);
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /#1: the spec is not ready: no spec found/);
  assert.doesNotMatch(run.stderr, /tests-written/, "the spec step comes first");
});

test("ready-refused: codex run names the first missing step: no critique, then no Owner line; a ready spec reaches the tests-first gate", { timeout: 300000 }, (t) => {
  const p = bare(t);
  p.spec({ critique: false });
  assert.match(p.run(["run", "1"]).stderr, /#1: the spec is not ready: no critique/);
  p.spec({ owner: null });
  assert.match(p.run(["run", "1"]).stderr, /#1: the spec is not ready: no "Owner: agreed" line/);
  p.spec({});
  const ready = p.run(["run", "1"]);
  assert.doesNotMatch(ready.stderr, /not ready/);
  assert.match(ready.stderr, /tests-written/, "now the old gate speaks");
});
