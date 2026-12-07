// #667 value 6 (docs/specs/tests-in-lane-folders.md): every tracked test file runs in exactly one lane, whether the lane
// names its tests in `command` or selects them with `testGlob`. This file itself sits in a lane's list.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./helpers/project");
const { expandLane } = require("../scripts/lanes/globs");

const config = () => JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8"));
const tracked = () => spawnSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 60000 })
  .stdout.split("\0").filter((file) => /\.test\.js$/.test(file) && !/^test\/(helpers|fixtures)\//.test(file));

test("every tracked test file is in exactly one lane's expanded set", { timeout: 120000 }, () => {
  const lanes = config().lanes.map((lane) => expandLane(ROOT, lane));
  const where = (file) => lanes.filter((lane) => lane.command.split(/\s+/).includes(file)).map((lane) => lane.name);
  const files = tracked();
  assert.ok(files.length > 100, "the tracked test files were found");
  assert.deepEqual(files.filter((file) => where(file).length !== 1).map((file) => `${file}: ${where(file)}`), []);
});
