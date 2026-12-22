// #438 Fix 5 (docs/specs/workflow-simplify-part2.md "runs.jsonl rows gain red", Spec value 4): a red check writes its run
// row with `red: [{ lane, test }]`: the red lanes with their first failing test, at most 10 rows, a test at most 200
// characters; a green row has none. A real git project in a temp folder (spaces, non-ASCII letters), the check run as a
// person runs it, the row read from `<state>/runs.jsonl`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, seed, check, put, command } = require("../helpers/lanes");

const T = { timeout: 240000 };
const rows = (p) => fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
const failing = (name) => `console.log(${JSON.stringify(`✖ ${name} (3ms)`)});process.exit(1);\n`;

test("a red check's row names each red lane with its first failing test", T, (t) => {
  const p = fixture(t);
  seed(p);
  put(p.wt, "A.js", failing("the cart rounds down é"));
  const done = check(p, ["--lane", "A"]);
  assert.equal(done.status, 1, done.stdout + done.stderr);
  const row = rows(p).at(-1);
  assert.equal(row.status, "red");
  assert.deepEqual(row.red, [{ lane: "A", test: "the cart rounds down é" }]);
});

test("a failing test name over 200 characters is cut to 200", T, (t) => {
  const p = fixture(t);
  seed(p);
  put(p.wt, "A.js", failing("x".repeat(300)));
  check(p, ["--lane", "A"]);
  assert.ok(rows(p).at(-1).red, "the red row has a red list");
  assert.equal(rows(p).at(-1).red[0].test.length, 200);
});

test("at most 10 red lanes are kept in a row", T, (t) => {
  const lanes = Array.from({ length: 12 }, (_, at) => ({ name: `L${at}`, command: command(`L${at}.js`), files: [`L${at}/**`] }));
  const p = fixture(t, { lanes, fallbackLane: "L0" });
  seed(p, lanes.map((lane) => lane.command));
  for (const lane of lanes) put(p.wt, `${lane.name}.js`, failing(`test of ${lane.name}`));
  const done = check(p, ["--all"]);
  assert.equal(done.status, 1, done.stdout + done.stderr);
  assert.ok(rows(p).at(-1).red, "the red row has a red list");
  assert.equal(rows(p).at(-1).red.length, 10);
});

test("a green check's row has no red rows", T, (t) => {
  const p = fixture(t);
  seed(p);
  const done = check(p, ["--lane", "A"]);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.deepEqual(rows(p).at(-1).red ?? [], []);
});
