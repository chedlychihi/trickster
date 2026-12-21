// A spec's parts become child stories (docs/specs/parts-as-stories.md, Behaviour 6, story #993), journey parts-as-stories: `ship
// --story <parent>` of a main story with open children ships part A, says which parts are open and exits 0. Own file: the
// first journey's fixture is a story project, this one a shipping project. Tests: parts-as-stories.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gating } = require("../helpers/merge-gate");

test("ship --story <parent> with two open children ships part A, prints the parts line and exits 0; the parent is not Done", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const add = (title) => assert.equal(p.run("story", ["add", title, "--kind", "chore", ...(title === "Parent" ? ["--branch", "feature/x"] : [])], { cwd: p.main }).status, 0);
  add("Parent"); add("Child B"); add("Child C");
  const file = path.join(p.main, ".trickster", "stories.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  list.items.find((one) => one.id === 1).level = "main";
  for (const one of list.items.filter((entry) => entry.id > 1)) one.parent = 1;
  fs.writeFileSync(file, JSON.stringify(list, null, 2));
  p.commit("A/input.txt", "two");
  const run = p.run("ship", [...p.args, "--story", "1"]);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  assert.match(run.stdout, /parts 1\/3 merged, open: #2, #3/);
  const item = require("../../scripts/story/store").openStore(p.main).read().items.find((one) => one.id === 1);
  assert.notEqual(item.stage, "done");
});
