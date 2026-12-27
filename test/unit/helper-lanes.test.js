// #710 (docs/specs/helper-lanes.md, Test plan "Journey helper-lanes"): a helper edit under test/helpers/ selects only the
// lanes whose tests reach it, each run whole; when that is not certain, every lane the globs select runs, with the reason.
// Real CLI in fixture projects (check --plan, check --light, trickster merge); nothing is read from a printed command.
// Project: lanes one, two, three (each holds test/helpers/** in its files and lists its own tests) and the fallback rest.
// Interface chosen by these tests: the check prints `not selected: <lanes> (no test reaches <file>)` for a narrowed
// helper edit and the words `no test reaches <file>` beside the lanes it keeps for a helper nobody reaches.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, check, put } = require("../helpers/lanes");
const { gitIn, templateSet } = require("../helpers/project");
const { gating } = require("../helpers/merge-gate");
const { journey, body, listed, edit } = require("../helpers/affected");
const { NAMES } = require("../helpers/ci-clock");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const lane = (name, folder, tests) => ({ name, command: listed(folder, tests), files: [`test/${folder}/**`, "test/helpers/**"] });
const LANES = [lane("one", "one", ["a", "b"]), lane("two", "two", ["c"]), lane("three", "three", ["d"]),
  { name: "rest", command: listed("rest", ["r"]), files: ["test/rest/**"] }];
const BASE = {
  "test/one/a.test.js": body("test/helpers/solo", "test/helpers/shared", "test/helpers/gone"),
  "test/one/b.test.js": body(),
  "test/two/c.test.js": body("test/helpers/shared", "test/helpers/outer"),
  "test/three/d.test.js": `${body("test/helpers/shared")}require("node:path").join(__dirname, "..", "helpers", "child.js");\n`,
  "test/rest/r.test.js": body(),
  ...Object.fromEntries(["solo", "shared", "outer", "inner", "child", "loose", "orphan", "gone", "fresh"].map((name) => [`test/helpers/${name}.js`, ""])),
  "test/helpers/outer.js": 'require("./inner");\n',
  "test/helpers/data.json": "{}\n",
};

/** a project whose base holds BASE and `more`; the branch has them merged and no change of its own yet */
function project(t, more = {}, extra = {}) {
  const p = fixture(t, { template: tpls, lanes: LANES, fallbackLane: "rest", ...extra });
  for (const [file, text] of Object.entries({ ...BASE, ...more })) put(p.main, file, text);
  p.git("add", "-A"); p.git("commit", "-qm", "helper fixtures");
  gitIn(p.wt, "merge", "-q", "main");
  return p;
}
const commit = (p, changed, removed = []) => {
  for (const [file, text] of Object.entries(changed)) put(p.wt, file, text);
  for (const file of removed) fs.rmSync(path.join(p.wt, file));
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change");
};
/** the lanes `check --plan` names for a branch that changed `changed` (and removed `removed`) */
function plan(p, changed, removed) {
  commit(p, changed, removed);
  const run = check(p, ["--plan"]);
  const out = `${run.stdout}\n${run.stderr}`;
  assert.equal(run.status, 0, out);
  return { lanes: JSON.parse(run.stdout.split(/\r?\n/)[0].replace(/^lanes=/, "")), out };
}
const edits = (...names) => Object.fromEntries(names.map((name) => [`test/helpers/${name}`, "// changed\n"]));

test("a helper one lane uses plans only that lane, and the others are named", { timeout: 300000 }, (t) => {
  const { lanes, out } = plan(project(t), edits("solo.js"));
  assert.deepEqual(lanes, ["one"], out);
  assert.match(out, /not selected: [^\n]*\btwo\b[^\n]*\bthree\b[^\n]*no test reaches test\/helpers\/solo\.js/);
});

test("a helper every lane's tests load plans every lane and names none as not selected", { timeout: 300000 }, (t) => {
  const { lanes, out } = plan(project(t), edits("shared.js"));
  assert.deepEqual(lanes, ["one", "two", "three"], out);
  assert.doesNotMatch(out, /not selected/);
});

test("a helper used through another helper selects the lane of the test that loads the first", { timeout: 300000 }, (t) => {
  const { lanes, out } = plan(project(t), edits("inner.js"));
  assert.deepEqual(lanes, ["two"], out);
});

test("a helper a test spawns by its path pieces (helpers, then its name) selects that test's lane", { timeout: 300000 }, (t) => {
  const { lanes, out } = plan(project(t), edits("child.js"));
  assert.deepEqual(lanes, ["three"], out);
});

test("a comment line and a quoted name only in a comment make no edge: the helper nobody reaches runs every lane, with the reason", { timeout: 300000 }, (t) => {
  const note = '// require("../helpers/orphan"); helpers orphan.js\n';
  const { lanes, out } = plan(project(t, { "test/two/c.test.js": `${BASE["test/two/c.test.js"]}${note}` }), edits("orphan.js"));
  assert.deepEqual(lanes, ["one", "two", "three"], out);
  assert.match(out, /no test reaches test\/helpers\/orphan\.js/);
});

test("an opaque test (a computed require and a quoted helpers piece) makes its lane reach every helper", { timeout: 300000 }, (t) => {
  const opaque = 'const name = process.argv[2];\nrequire("../" + "helpers/" + name);\n';
  const p = project(t, { "test/three/d.test.js": `${BASE["test/three/d.test.js"]}${opaque}` });
  const { lanes, out } = plan(p, edits("loose.js"));
  assert.deepEqual(lanes, ["three"], out);
  assert.doesNotMatch(out, /no test reaches/);
});

test("a deleted helper and a non-JS helper keep every lane the globs select, with the reason", { timeout: 300000 }, (t) => {
  const deleted = plan(project(t), {}, ["test/helpers/gone.js"]);
  assert.deepEqual(deleted.lanes, ["one", "two", "three"], deleted.out);
  assert.match(deleted.out, /test\/helpers\/gone\.js/);
  const json = plan(project(t), { "test/helpers/data.json": '{ "a": 1 }\n' });
  // every fixture body names data.json (#1400), so the rest lane's test is a reader no selected lane covers
  assert.deepEqual(json.lanes, ["one", "two", "three", "_reads"], json.out);
  assert.match(json.out, /^_reads: rest: test\/rest\/r\.test\.js\r?$/m);
  assert.match(json.out, /test\/helpers\/data\.json/);
});

test("code outside test/ and docs/ that names the helper keeps every lane; docs naming it do not", { timeout: 300000 }, (t) => {
  const outside = plan(project(t, { "scripts/runner.js": 'module.exports = "test/helpers/solo.js";\n' }), edits("solo.js"));
  assert.deepEqual(outside.lanes, ["one", "two", "three"], outside.out);
  const docs = plan(project(t, { "docs/notes.md": "see test/helpers/solo.js\n" }), edits("solo.js"));
  assert.deepEqual(docs.lanes, ["one"], docs.out);
});

test("a lane with no test list runs on every helper edit", { timeout: 300000 }, (t) => {
  const tool = { name: "tool", command: `"${process.execPath}" "A.js"`, files: ["test/helpers/**"] };
  const { lanes, out } = plan(project(t, {}, { lanes: [...LANES, tool] }), edits("solo.js"));
  assert.deepEqual(lanes, ["one", "tool"], out);
});

test("a PR adding the only test that uses a helper is judged on its own tree: that lane, not every lane", { timeout: 300000 }, (t) => {
  const p = project(t);
  const { lanes, out } = plan(p, { ...edits("fresh.js"), "test/two/e.test.js": body("test/helpers/fresh") });
  assert.deepEqual(lanes, ["two"], out);
});

test("the merge gate plans the same lanes as the check from the same tree", { timeout: 300000 }, (t) => {
  const p = gating(t, { lanes: LANES, fallbackLane: "rest" });
  for (const [file, text] of Object.entries(BASE)) put(p.main, file, text);
  p.git("add", "-A"); p.git("commit", "-qm", "helper fixtures"); p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "main");
  p.commit("test/helpers/solo.js", "// changed\n"); p.publish();
  const run = p.merge();
  assert.match(p.say(run), /Merge gate: PR #1 at [0-9a-f]{7}: lanes one on 1 changed file/);
});

test("a narrowed lane runs whole under check --light: only its own tests run, none of the unreached lane's", { timeout: 300000 }, (t) => {
  const p = journey(t, { prGate: { ci: "github", requiredChecks: NAMES }, imports: { b: ["test/helpers/lone"] } });
  put(p.main, "test/helpers/lone.js", "");
  p.git("add", "-A"); p.git("commit", "-qm", "lone helper"); p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "main");
  p.commit(edit("test/helpers/lone.js"));
  const run = p.light();
  assert.equal(run.status, 0, run.out);
  assert.deepEqual(p.took(), ["a.test.js", "b.test.js", "c.test.js", "d.test.js", "e.test.js"], run.out);
});
