// Story #711 (docs/specs/fixture-once-per-file.md, value 7): a ratchet. A test file of the merge or ship lane may
// build a full git fixture (project(...)) in at most as many places as its budget in test/helpers/fixture-budget.js;
// the budget only shrinks. The counting is a function, so the guard is proven on small sources first.
const test = require.main === module ? require("node:test") : () => {}; // #996: the mechanical step requires this file for `mechanical` only
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const budgetFile = path.join(__dirname, "..", "helpers", "fixture-budget.js");
const load = () => {
  assert.ok(fs.existsSync(budgetFile), "test/helpers/fixture-budget.js is missing (spec value 7)");
  return require("../helpers/fixture-budget.js");
};

test("counts project( call sites in code, not in comments or strings", { timeout: 30000 }, () => {
  const { countBuilds } = load();
  const source = [
    'const p = project(t);', '// project(t) in a comment', 'const q = project(t, { config });', 'const s = "project(t)";',
    '/* project(t) */', 'const r = bareRemote(project(t));', 'const tpl = projectTemplate(); const c = tpl.copy(t);',
  ].join("\n");
  assert.equal(countBuilds(source), 3);
});

test("counts the helpers that build a fixture through project( too: gating( and train(, the heavy ones of the merge lane", { timeout: 30000 }, () => {
  const { countBuilds, BUILDERS } = load();
  assert.ok(["project", "gating", "train"].every((name) => BUILDERS.includes(name)), `BUILDERS: ${BUILDERS}`);
  assert.equal(countBuilds("const p = gating(t, { prGate });\nconst q = train(t, [1, 2]);\nconst x = notABuilder(t);"), 2);
});

test("a file over its budget is named with its count and budget", { timeout: 30000 }, () => {
  const { violations } = load();
  const found = violations({ "test/a.test.js": "project(t); project(t); project(t);" }, { "test/a.test.js": 2 });
  assert.equal(found.length, 1);
  assert.match(found[0], /test\/a\.test\.js/);
  assert.match(found[0], /3.*2|2.*3/);
});

test("a file with no budget entry may build none", { timeout: 30000 }, () => {
  const { violations } = load();
  assert.equal(violations({ "test/new.test.js": "project(t);" }, {}).length, 1);
  assert.deepEqual(violations({ "test/new.test.js": "tpl.copy(t);" }, {}), []);
});

test("a budget above the real count is stale: it must shrink to the count", { timeout: 30000 }, () => {
  const { violations } = load();
  const found = violations({ "test/a.test.js": "project(t);" }, { "test/a.test.js": 4 });
  assert.equal(found.length, 1);
  assert.match(found[0], /lower|shrink|stale/i);
});

test("a budget entry of a file that is gone is stale", { timeout: 30000 }, () => {
  const { violations } = load();
  const found = violations({}, { "test/gone.test.js": 1 });
  assert.equal(found.length, 1);
  assert.match(found[0], /test\/gone\.test\.js/);
});

test("every test file of the merge and ship lanes is within its budget, and no budget is stale", { timeout: 60000 }, () => {
  const { violations, laneFiles, BUDGET, mechanical } = load();
  const files = laneFiles(ROOT, ["merge", "ship"]);
  assert.ok(files.length > 20, `the merge and ship lanes list their test files (found ${files.length})`);
  const sources = Object.fromEntries(files.map((file) => [file, fs.readFileSync(path.join(ROOT, file), "utf8")]));
  assert.deepEqual(violations(sources, BUDGET), []);
  assert.deepEqual(mechanical(ROOT, files), []);
});

test("a builder call that names a template on its line copies one: it is no build", { timeout: 30000 }, () => {
  const { countBuilds } = load();
  assert.equal(countBuilds("const p = gating(t, { prGate, template: tpls });\nconst q = gating(t);"), 1);
});

// #996: for the mechanical step
module.exports = { mechanical: (root, files) => require("../helpers/fixture-budget.js").mechanical(root, files) };
