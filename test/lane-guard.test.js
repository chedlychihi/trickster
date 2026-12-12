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

// #708: five slow test files are split by moving whole tests; each part runs in the lanes (and lists) of its source file,
// and no test is lost or doubled. The counts are the top-level `test(` calls of the files before the split.
const SPLIT = [
  { source: "test/journeys/lane-reuse.test.js", parts: ["test/journeys/lane-reuse-2.test.js", "test/journeys/lane-reuse-3.test.js"], count: 12 },
  { source: "test/journeys/merge-train-split.test.js", parts: ["test/journeys/merge-train-split-2.test.js"], count: 12 },
  { source: "test/journeys/merge-train.test.js", parts: ["test/journeys/merge-train-2.test.js"], count: 6 },
  { source: "test/journeys/lanes.test.js", parts: ["test/journeys/lanes-2.test.js"], count: 17 },
  { source: "test/version-only-checks.test.js", parts: ["test/version-only-checks-2.test.js"], count: 12 },
];
const names = (file) => [...fs.readFileSync(path.join(ROOT, file), "utf8").matchAll(/^ {0,2}test\((["`])(.*?)\1\s*,/gm)].map((hit) => hit[2]);

test("#708 each part of a split slow test file exists", { timeout: 120000 }, () => {
  assert.deepEqual(SPLIT.flatMap((one) => one.parts).filter((file) => !fs.existsSync(path.join(ROOT, file))), []);
});

test("#708 each part is in the same lane lists as its source file", { timeout: 120000 }, () => {
  const lanes = config().lanes;
  const wrong = [];
  for (const { source, parts } of SPLIT) {
    const homes = lanes.flatMap((lane) => ["files", "testGlob"].map((key) => ({ at: `${lane.name}.${key}`, list: lane[key] || [] })));
    assert.ok(homes.some((home) => home.list.includes(source)), `${source} is named in a lane list`);
    for (const part of parts) for (const home of homes) {
      if (home.list.includes(source) !== home.list.includes(part)) wrong.push(`${part} vs ${source} in ${home.at}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test("#708 a source file and its parts hold today's tests, each name once", { timeout: 120000 }, () => {
  const wrong = [];
  for (const { source, parts, count } of SPLIT) {
    const all = [source, ...parts].filter((file) => fs.existsSync(path.join(ROOT, file))).flatMap(names);
    if (all.length !== count) wrong.push(`${source}: ${all.length} tests, expected ${count}`);
    const twice = all.filter((name, i) => all.indexOf(name) !== i);
    if (twice.length) wrong.push(`${source}: a name twice: ${twice.join(" | ")}`);
  }
  assert.deepEqual(wrong, []);
});
