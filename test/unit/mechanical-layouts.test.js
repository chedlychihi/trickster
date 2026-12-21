// #1149: the mechanical check finds a source test at its old or its lane-folder path (the pinned check runs against either layout).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { one } = require("../../scripts/checks/mechanical");

const OLD = "test/lane-guard.test.js", NEW = "test/unit/lane-guard.test.js";
const STUB = "module.exports = { mechanical: () => [] };\n";

/** a temp project (spaces, non-ASCII) holding the given files; removed at the end, never throws */
function project(t, ...files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mécanique layouts "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  for (const file of files) { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), STUB); }
  return dir;
}

test("the source test only at the lane-folder path: the check runs and is ok", (t) => {
  assert.equal(one(project(t, NEW), "lane", ["test/x.test.js"]).status, "ok");
});

test("the source test only at the old path: the check runs and is ok", (t) => {
  assert.equal(one(project(t, OLD), "lane", ["test/x.test.js"]).status, "ok");
});

test("neither path exists and one is in the changed files: red, deleted by this branch", (t) => {
  const result = one(project(t), "lane", [OLD]);
  assert.equal(result.status, "red");
  assert.match(result.problems[0].problem, /was deleted by this branch/);
});

test("neither path exists and none is changed: not applicable", (t) => {
  assert.equal(one(project(t), "lane", ["test/x.test.js"]).status, "not applicable");
});
