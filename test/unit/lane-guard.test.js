// #667 value 6 (docs/specs/tests-in-lane-folders.md): every tracked test file runs in exactly one lane, whether the lane
// names its tests in `command` or selects them with `testGlob`. This file itself sits in a lane's list.
const test = require.main === module ? require("node:test") : () => {}; // #996: the mechanical step requires this file for `mechanical` only
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { expandLane } = require("../../scripts/lanes/globs");

const config = (root = ROOT) => JSON.parse(fs.readFileSync(path.join(root, "trickster.config.json"), "utf8"));
const isTest = (file) => /\.test\.js$/.test(file) && !/^test\/(helpers|fixtures)\//.test(file);
const tracked = (root = ROOT) => spawnSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 60000 })
  .stdout.split("\0").filter(isTest);

/** #996: the problems of the changed test files of the project at root: [{ file, problem, fix }] */
function mechanical(root, files) {
  const touched = files.filter(isTest);
  if (!touched.length) return [];
  const lanes = config(root).lanes.map((lane) => expandLane(root, lane));
  const have = new Set(tracked(root));
  return touched.flatMap((file) => {
    const where = lanes.filter((lane) => lane.command.split(/\s+/).includes(file)).map((lane) => lane.name);
    if (!have.has(file)) return where.length ? [{ file, problem: `${file} is in lane ${where} but is not a tracked file`, fix: `remove ${file} from the lane's files and command in trickster.config.json` }] : [];
    if (!where.length) return [{ file, problem: `${file} is in no lane`, fix: `add ${file} to the files (and command) of a lane in trickster.config.json` }];
    if (where.length > 1) return [{ file, problem: `${file} is in ${where.length} lanes: ${where}`, fix: `keep ${file} in one lane's files in trickster.config.json, remove it from the others` }];
    return [];
  });
}

test("every tracked test file is in exactly one lane's expanded set", { timeout: 120000 }, () => {
  const files = tracked();
  assert.ok(files.length > 100, "the tracked test files were found");
  assert.deepEqual(mechanical(ROOT, files), []);
});

// #708: five slow test files are split by moving whole tests; each part runs in the lanes (and lists) of its source file,
// and no test is lost or doubled. The counts are the top-level `test(` calls of the files before the split.
const SPLIT = [
  { source: "test/unit/lane-reuse.test.js", parts: ["test/unit/lane-reuse-2.test.js", "test/unit/lane-reuse-3.test.js"], count: 12 },
  { source: "test/merge/merge-train-split.test.js", parts: ["test/merge/merge-train-split-2.test.js"], count: 12 },
  { source: "test/merge/merge-train-journey.test.js", parts: ["test/merge/merge-train-journey-2.test.js"], count: 6 },
  { source: "test/unit/lanes.test.js", parts: ["test/unit/lanes-2.test.js"], count: 17 },
  { source: "test/merge/version-only-checks.test.js", parts: ["test/merge/version-only-checks-2.test.js"], count: 12 },
];
const names = (file) => [...fs.readFileSync(path.join(ROOT, file), "utf8").matchAll(/^ {0,2}test\((["`])(.*?)\1\s*,/gm)].map((hit) => hit[2]);

test("#708 each part of a split slow test file exists", { timeout: 120000 }, () => {
  assert.deepEqual(SPLIT.flatMap((one) => one.parts).filter((file) => !fs.existsSync(path.join(ROOT, file))), []);
});

test("#708 each part is in the same lane lists as its source file", { timeout: 120000 }, () => {
  const lanes = config().lanes;
  const wrong = [];
  for (const { source, parts } of SPLIT) {
    const homes = lanes.map((lane) => ({ at: lane.name, list: expandLane(ROOT, lane).command.split(/\s+/) })); // the lane's expanded test list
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

module.exports = { mechanical };
