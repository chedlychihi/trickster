// Story #1129, part A of docs/specs/test-layout-move.md (row 9, rule R1): every lane owns one folder under test/.
// Each lane's `testGlob` is exactly `test/<lane>/**/*.test.js`; every folder under test/ except helpers and fixtures is
// a lane's; no *.test.js sits outside a lane folder; each tracked test file is in exactly one `expandLane` result,
// and the results add up to the tracked total. Tracked files only (git ls-files); red until the move (part B/C).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { expandLane } = require("../../scripts/lanes/globs");

const ROOT = fs.realpathSync.native(path.join(__dirname, "..", ".."));
const config = JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8"));
const lanes = config.lanes.filter((lane) => lane.testGlob);
const SHARED = new Set(["helpers", "fixtures"]);
const tracked = spawnSync("git", ["ls-files", "-z", "test"], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 60000 })
  .stdout.split("\0").filter(Boolean);
const tests = tracked.filter((file) => /^test\/.*\.test\.js$/.test(file));

test("every lane's testGlob is exactly test/<lane>/**/*.test.js", () => {
  assert.ok(lanes.length > 0, "the config has glob lanes");
  const wrong = lanes.filter((lane) => lane.testGlob !== `test/${lane.name}/**/*.test.js`)
    .map((lane) => `${lane.name}: ${JSON.stringify(lane.testGlob).slice(0, 80)}`);
  assert.deepEqual(wrong, [], "lanes whose testGlob is not their own folder");
});

test("every folder under test/ except helpers and fixtures is a lane's, and no test file sits outside one", () => {
  const folders = new Set(tracked.map((file) => file.split("/")[1]).filter((name, at, all) => name && all.includes(name) && !name.endsWith(".js")));
  const names = new Set(lanes.map((lane) => lane.name));
  const strays = [...folders].filter((name) => !SHARED.has(name) && !names.has(name));
  assert.deepEqual(strays, [], "folders no lane owns");
  const outside = tests.filter((file) => { const [, folder, rest] = file.split("/"); return !rest || !names.has(folder); });
  assert.deepEqual(outside.slice(0, 5), [], `${outside.length} test files outside a lane folder`);
});

test("each tracked test file is in exactly one lane, and the lanes add up to the tracked total", () => {
  const seen = new Map();
  let sum = 0;
  for (const lane of lanes) {
    const { args } = expandLane(ROOT, lane);
    const files = args.filter((word) => /^test\/.*\.test\.js$/.test(word));
    sum += files.length;
    for (const file of files) seen.set(file, [...(seen.get(file) || []), lane.name]);
  }
  const none = tests.filter((file) => !seen.has(file));
  const twice = [...seen].filter(([, owners]) => owners.length > 1).map(([file, owners]) => `${file}: ${owners}`);
  assert.deepEqual(none, [], "tests in no lane");
  assert.deepEqual(twice, [], "tests in two lanes");
  assert.equal(sum, tests.length, "lane counts add up to the tracked total");
});
