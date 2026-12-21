// #438 Fix 9d, ship part (docs/specs/workflow-simplify-part3.md, "Fix 9d: tool gaps", Test plan 9d): `check --light` runs the
// audit of the files the branch changed (as `ship` does) and is red on a new finding; the merge gate's red record keeps each
// red lane's failing test lines as `red.tests` and `trickster merge` prints them. Choices of these tests (not fixed by the
// spec): the record is the state folder's runs.jsonl, a row of kind `merge`, status `red`, `red: [{ lane, tests: [line] }]`;
// the printed lines are each failing test's name, however long the lane's output was.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { shipping } = require("../helpers/ship");
const { gating, laneOf, lanesOf } = require("../helpers/merge-gate");

const RED = path.join(__dirname, "..", "helpers", "red-lane.js");

test("check --light is red on a new audit finding in a changed file: a header-less new script", { timeout: 180000 }, (t) => {
  const p = shipping(t, { runtime: { scanRoots: ["src"] } });
  p.commit("src/bare.js", "const x = 1;\n");
  const run = p.run("check", ["--light"]);
  assert.notEqual(run.status, 0, `${run.stdout}\n${run.stderr}`);
  assert.match(`${run.stdout}\n${run.stderr}`, /src\/bare\.js[^\n]*no-header/);
  assert.equal(fs.existsSync(path.join(p.trust, "checks.json")), false, "no green is saved for the head");
});

test("check --light stays green for the same script with its header (the finding is the cause)", { timeout: 180000 }, (t) => {
  const p = shipping(t, { runtime: { scanRoots: ["src"] } });
  p.commit("src/headed.js", "// does x\nconst x = 1;\n");
  const run = p.run("check", ["--light"]);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
});

test("a red merge gate saves each failing test line of the red lane as red.tests and merge prints them", { timeout: 180000 }, (t) => {
  const lanes = lanesOf().map((lane) => (lane.name === "A" ? { name: "A", command: `"${process.execPath}" "${RED}"`, files: ["A/**"] } : lane));
  const p = gating(t, { lanes });
  p.commit("A/input.txt", "two"); p.publish();
  const refused = p.merge();
  assert.equal(refused.status, 1, p.say(refused));
  const rows = fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse);
  const row = rows.findLast((one) => one.kind === "merge");
  assert.ok(row, JSON.stringify(rows));
  assert.equal(row.status, "red");
  assert.deepEqual(row.red.map((one) => [one.lane, one.tests]), [["A", ["my broken test one", "my broken test two"]]]);
  for (const name of ["my broken test one", "my broken test two"]) assert.match(p.say(refused), new RegExp(name), "merge prints the failing line the tail dropped");
});
