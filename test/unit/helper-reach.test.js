// early: checks project helper reach
// #710 (docs/specs/helper-lanes.md, Test plan "Rule tests in helper-reach"): which lanes reach a changed helper.
// Interface chosen by these tests: `helperReach(root, lanes, { now })` in scripts/lanes/helper-reach.js (`lanes` as in the
// config; each lane's tests are read with expandLane, from the tracked tree at `root`) returns `reach(file)`:
// null for a file that is no .js file under test/helpers/ (and for a root with no test/helpers/: today's plan), else
// `{ lanes: [names] }` when the tests reach it, or `{ lanes: [], reason }` when no lane can be named (the reason says
// `no test reaches <file>` or why the scan gave up) and every lane the globs select runs.
// `makePlan(config, files, { reach })` and `checkPlan` take that function; without it the plan is today's.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, gitIn } = require("../helpers/project");
const { put } = require("../helpers/lanes");

const MODULE = path.join(ROOT, "scripts", "lanes", "helper-reach.js");
const reaching = () => { assert.ok(fs.existsSync(MODULE), "scripts/lanes/helper-reach.js is not built"); return require(MODULE).helperReach; };
const LANES = [{ name: "L", command: `node --test --test-timeout=1000 test/t.test.js`, files: ["test/**"] }];

/** a git repository in a temp folder with `files` tracked */
function repo(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster reach é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  for (const [file, text] of Object.entries(files)) put(dir, file, text);
  gitIn(dir, "init", "-q"); gitIn(dir, "add", "-A");
  return dir;
}
/** reach(helper) where test/t.test.js has `text` and the helpers (and other files) `files` */
function reachOf(t, text, helper, files = {}, options = {}) {
  const root = repo(t, { "test/t.test.js": text, ...Object.fromEntries(["a", "b", "c", "d", "n"].map((name) => [`test/helpers/${name}.js`, ""])), ...files });
  return reaching()(root, options.lanes || LANES, options.options)(`test/helpers/${helper}.js`);
}
const names = (one) => one.lanes;
const MISS = /no test reaches/;

test("every literal require and import form of a test reaches its helper; a helper no test names is not reached", (t) => {
  const text = 'require("./helpers/a"); import("./helpers/b.js"); require.resolve("./helpers/c");\nimport d from "./helpers/d.js";';
  for (const name of ["a", "b", "c", "d"]) assert.deepEqual(names(reachOf(t, text, name)), ["L"], name);
  const none = reachOf(t, text, "n");
  assert.deepEqual(none.lanes, []); assert.match(none.reason, MISS);
});

test("a helper named in code by its file name, by `helpers` then its name, or as ./name between helpers is reached", (t) => {
  assert.deepEqual(names(reachOf(t, 'run("test/helpers/a.js");', "a")), ["L"]);
  assert.deepEqual(names(reachOf(t, 'path.join(__dirname, "helpers", "b.js");', "b")), ["L"]);
  const root = { "test/helpers/a.js": 'fork(path.join(__dirname, "./c.js"));' };
  assert.deepEqual(names(reachOf(t, 'require("./helpers/a");', "c", root)), ["L"], "a name between helpers");
});

test("a helper naming another helper by its bare name, with or without .js, passes the edge on", (t) => {
  const files = { "test/helpers/a.js": 'fork(path.join(__dirname, "b.js")); spawn(join(__dirname, "c"));' };
  for (const name of ["b", "c"]) assert.deepEqual(names(reachOf(t, 'require("./helpers/a");', name, files)), ["L"], name);
});

test("helpers pass edges on, and a cycle between two helpers ends", (t) => {
  const files = { "test/helpers/a.js": 'require("./b");', "test/helpers/b.js": 'require("./c"); require("./a");', "test/helpers/c.js": 'require("./a");' };
  for (const name of ["a", "b", "c"]) assert.deepEqual(names(reachOf(t, 'require("./helpers/a");', name, files)), ["L"], name);
});

test("a comment line makes no edge", (t) => {
  const text = '// require("./helpers/a"); and test/helpers/b.js\n/* helpers c.js */\nconst x = 1;';
  for (const name of ["a", "b", "c"]) assert.match(reachOf(t, text, name).reason, MISS, name);
});

test("a file that lists the helper folder makes its lane reach every helper", (t) => {
  const listing = 'fs.readdirSync(path.join(__dirname, "helpers"));';
  assert.deepEqual(names(reachOf(t, listing, "n")), ["L"]);
});

test("a computed require beside a quoted helpers piece is opaque: its lane reaches every helper; a computed require alone is not", (t) => {
  assert.deepEqual(names(reachOf(t, 'const name = x(); require("../" + "helpers/" + name);', "n")), ["L"]);
  assert.match(reachOf(t, "const name = x(); require(name);", "n").reason, MISS);
});

test("a helper that is not .js, is deleted, or is named by code outside test/ and docs/ gives a reason and no lanes", (t) => {
  const files = { "test/helpers/data.json": "{}", "scripts/run.js": 'module.exports = "test/helpers/a.js";' };
  const text = 'require("./helpers/a"); require("./helpers/data.json");';
  assert.equal(reachOf(t, text, "b", files).lanes.length, 0, "b is not reached");
  const root = repo(t, { "test/t.test.js": text, "test/helpers/a.js": "", "scripts/run.js": files["scripts/run.js"] });
  const reach = reaching()(root, LANES);
  assert.deepEqual(reach("test/helpers/a.js").lanes, [], "named outside test/");
  assert.match(reach("test/helpers/a.js").reason, /scripts\/run\.js/);
  assert.deepEqual(reach("test/helpers/gone.js").lanes, [], "deleted");
  assert.match(reach("test/helpers/data.json").reason, /\.js|json/);
  assert.deepEqual(reachOf(t, text, "a", { "docs/notes.md": "test/helpers/a.js" }).lanes, ["L"], "a docs file naming it changes nothing");
});

test("a lane with no test list reaches every helper; a file that is no helper gives null", (t) => {
  const lanes = [...LANES, { name: "tool", command: "node A.js", files: ["test/helpers/**"] }];
  assert.deepEqual(names(reachOf(t, 'require("./helpers/a");', "a", {}, { lanes })).sort(), ["L", "tool"]);
  assert.deepEqual(names(reachOf(t, "", "n", {}, { lanes })), ["tool"]);
  const root = repo(t, { "test/t.test.js": "", "src/x.js": "" });
  assert.equal(reaching()(root, LANES)("src/x.js"), null);
});

test("a project without test/helpers/ keeps today's plan: no reach function narrows", (t) => {
  const root = repo(t, { "test/t.test.js": "", "src/x.js": "" });
  assert.equal(reaching()(root, LANES)("test/helpers/a.js"), null);
});

test("a scan over 20 seconds gives a reason and no lanes", (t) => {
  let at = 0;
  const now = () => (at += 15000);
  const reason = reachOf(t, 'require("./helpers/a");', "a", {}, { options: { now } }).reason;
  assert.match(reason, /20 seconds/);
});

test("makePlan with reach plans the lanes reach names; a reason keeps every lane the globs select; no reach is today's plan", () => {
  const { makePlan, checkPlan } = require("../../scripts/lanes/plan");
  const lanes = ["A", "B", "C"].map((name) => ({ name, command: `node ${name}.js`, files: ["test/helpers/**"] }));
  const config = { lanes, fallbackLane: "" };
  const file = "test/helpers/h.js";
  const named = (reach, opts = {}) => makePlan(config, [file], { reach, ...opts }).lanes.map((lane) => lane.name);
  assert.deepEqual(named(() => ({ lanes: ["B"] })), ["B"]);
  assert.deepEqual(named(() => ({ lanes: [], reason: `no test reaches ${file}` })), ["A", "B", "C"]);
  assert.deepEqual(named(() => null), ["A", "B", "C"]);
  assert.deepEqual(makePlan(config, [file]).lanes.map((lane) => lane.name), ["A", "B", "C"]);
  assert.deepEqual(checkPlan(config, [file], { noPost: true, reach: () => ({ lanes: ["C"] }) }).lanes.map((lane) => lane.name), ["C"]);
});

test("the six test files with computed requires have literal ones now", () => {
  const { scan } = require("../../scripts/lanes/import-map");
  for (const file of ["test/unit/fixture-budget.test.js", "test/lib/state.test.js", "test/lib/one-away-mode.test.js",
    "test/story/review-round-1.test.js", "test/unit/check-github.test.js", "test/helpers/affected.js"]) {
    assert.equal(scan(fs.readFileSync(path.join(ROOT, file), "utf8")).opaque, false, `${file} still has a computed require`);
  }
});

test("on this repository a fake-cpu.js edit plans at most 5 lanes and project.js plans more", { timeout: 120000 }, () => {
  const { allLanes } = require("../../scripts/lanes/plan");
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8"));
  const reach = reaching()(ROOT, allLanes(config));
  const cpu = reach("test/helpers/fake-cpu.js"), project = reach("test/helpers/project.js");
  // 5 since #1140: workflow-gaps names fake-cpu.js for its faked idle machine; no narrower helper exists
  assert.ok(cpu.lanes.length >= 1 && cpu.lanes.length <= 5, `fake-cpu.js: ${JSON.stringify(cpu)}`);
  assert.ok(project.lanes.length > cpu.lanes.length, `project.js: ${JSON.stringify(project)}`);
});

test("the workflow-gaps lane reaches fake-cpu.js because workflow-gaps.test.js names it for a faked idle machine (#1140)", { timeout: 120000 }, () => {
  const { allLanes } = require("../../scripts/lanes/plan");
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8"));
  const cpu = reaching()(ROOT, allLanes(config))("test/helpers/fake-cpu.js");
  assert.ok(cpu.lanes.includes("workflow-gaps"), JSON.stringify(cpu));
  assert.match(fs.readFileSync(path.join(ROOT, "test/workflow-gaps/workflow-gaps.test.js"), "utf8"), /"fake-cpu\.js"/);
});
