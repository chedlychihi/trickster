// early: checks every test folder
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

// Part C: a path left at the old layout (flat, or under test/journeys/) shows nowhere until something follows it.
// Red: a test path under scripts/ or test/ that matches no tracked file, in a comment, in a lane folder (or journeys),
// or flat under a name that a lane folder has. Other paths are fixtures' own.
const MADE_UP = {
  "test/merge/risk-follows.test.js": ["test/unit/plain.test.js"],
  "test/merge/settings-and-day-merge.test.js": ["test/unit/old.test.js", "test/unit/new.test.js"],
  "scripts/checks/mechanical.js": ["test/phase4b-docs.test.js", "test/lane-guard.test.js", "test/fixture-budget.test.js"], // old layout, still accepted (#1149)
  "test/unit/mechanical-layouts.test.js": ["test/lane-guard.test.js"], // the old layout on purpose
  "test/docs/config-format-8.test.js": ["test/journeys/c.test.js"],
  "test/install/tests-run.test.js": ["test/unit/base.test.js", "test/unit/broken.test.js", "test/unit/grow.test.js", "test/unit/names.test.js", "test/unit/red.test.js"],
  "test/helpers/probe-spec.js": ["test/unit/x.test.js"],
  "test/merge/lane-folder-gate.test.js": ["test/unit/already.test.js", "test/unit/moved.test.js", "test/merge/moved.test.js"],
  "test/merge/ship-merge-fixes.test.js": ["test/new.test.js"],
  "test/ship/red-evidence-writers.test.js": ["test/a.test.js"],
  "test/unit/affected-check.test.js": ["test/lib/a.test.js"],
  "test/unit/approval-subjects.test.js": ["test/unit/plain.test.js"],
  "test/unit/early-tests.test.js": ["test/unit/notes.test.js", "test/unit/ok.test.js", "test/unit/hang.test.js"],
  "test/unit/import-map.test.js": ["test/lib/a.test.js", "test/lib/b.test.js", "test/lib/d.test.js", "test/lib/e.test.js"],
  "test/unit/lane-reads.test.js": ["test/docs/d.test.js", "test/lib/reads.test.js", "test/lib/other.test.js", "test/docs/broken.test.js", "test/lib/b.test.js", "test/lib/walk.test.js"],
  "test/unit/lane-reads-rules.test.js": ["test/lib/a.test.js", "test/lib/b.test.js", "test/lib/c.test.js", "test/lib/empty.test.js", "test/lib/dot.test.js", "test/lib/blank.test.js", "test/lib/named.test.js", "test/lib/built.test.js", "test/lib/bare.test.js", "test/lib/other.test.js"],
  "test/unit/lanes-2.test.js": ["test/a.test.js"],
  "test/unit/spec-use-cases.test.js": ["test/unit/x.test.js"],
  "test/story/old-tests.test.js": ["test/story/listed.test.js", "test/story/sweep.test.js", "test/story/tag.test.js", "test/story/via-helper.test.js", "test/story/in-data.test.js", "test/story/count.test.js", "test/story/hit-first.test.js", "test/story/hit-array.test.js", "test/story/hit-after-story.test.js", "test/story/miss-event.test.js", "test/story/miss-title.test.js", "test/story/miss-longer.test.js", "test/story/miss-flag.test.js", "test/dashboard/plan.test.js"],
};

test("no file under scripts/ or test/ names a test path that does not exist", () => {
  const listed = spawnSync("git", ["ls-files", "-z", "scripts", "test"], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 60000 });
  const sources = listed.stdout.split("\0").filter((file) => file.endsWith(".js") && file !== "test/unit/lane-folders.test.js");
  assert.ok(sources.some((file) => file.startsWith("scripts/")) && sources.some((file) => file.startsWith("test/")), "both folders are read");
  const folders = new Set([...lanes.map((lane) => lane.name), "journeys"]);
  const moved = new Set(tests.map((file) => path.posix.basename(file)));
  const exists = (name) => {
    const glob = new RegExp(`^${name.replace(/[.]/g, "\\.").replace(/\*\*\/|\*+/g, (star) => (star === "**/" ? "(?:.*/)?" : "[^/]*"))}$`);
    return tests.some((file) => glob.test(file));
  };
  const dead = [];
  for (const file of sources) {
    fs.readFileSync(path.join(ROOT, file), "utf8").split("\n").forEach((line, at) => {
      const plain = line.replace(/\\+([/.])/g, "$1"); // a path inside a regex
      for (const found of plain.matchAll(/(?<![\w./-])test\/(?:[\w*.-]+\/)*[\w*.-]*\.test\.js/g)) {
        const [name] = found;
        const [, folder, rest] = name.split("/");
        const comment = /(^|\s)\/\/\s/.test(plain.slice(0, found.index));
        if (!comment && !(rest ? folders.has(folder) : moved.has(folder))) continue;
        if (!exists(name) && !MADE_UP[file]?.includes(name)) dead.push(`${file}:${at + 1} ${name}`);
      }
    });
  }
  assert.deepEqual(dead, []);
});
