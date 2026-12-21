// #996 (docs/specs/mechanical-check.md, Test plan: journeys step-alone, fix-line, untracked-tests, not-applicable, and the rule
// "only the touched checks run"): `trickster check --mechanical` runs the four source tests' functions over the files the branch
// changed and names the exact fix line of a red. The four source tests are stubs (test/helpers/mechanical.js); the real
// functions are tested in test/unit/mechanical-check.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { put } = require("../helpers/parallel-builds");
const { gitIn, templateSet } = require("../helpers/project");
const { mechanical, SOURCES, lanesRun } = require("../helpers/mechanical");

const templates = templateSet();
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });

const checks = (p) => [...new Set(p.mech().map((call) => call.check))].sort();

test("step alone: no lane starts, each check says ok, exit 0; --story is allowed", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates);
  p.commit("skills/a/SKILL.md", "Run `trickster check`.\n");
  const run = p.check(["--mechanical"]);
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, /\bok\b/);
  assert.deepEqual(checks(p), ["docs"], "the step ran");
  assert.deepEqual(lanesRun(p), [], "no lane started");
  assert.equal(p.check(["--mechanical", "--story", "1"]).status, 0);
});

test("--mechanical is refused with --all, --lane and --light, and runs nothing", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates);
  p.commit("skills/a/SKILL.md", "Run `trickster check`.\n");
  for (const other of [["--all"], ["--lane", "A"], ["--light"]]) {
    const run = p.check(["--mechanical", ...other]);
    assert.notEqual(run.status, 0, `${other}: ${run.out}`);
    assert.match(run.out, new RegExp(`--mechanical[^]*${other[0]}|${other[0]}[^]*--mechanical`), `${other}: the refusal names both options`);
  }
  assert.deepEqual(p.mech(), [], "no check ran");
  assert.deepEqual(lanesRun(p), []);
});

test("every red prints its problem, then fix: <file>: <entry>; exit 1", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates);
  p.commit("skills/a/SKILL.md", "Run `trickster frobnicate`.\n");
  p.commit("test/new.test.js", "// a new test\n");
  p.commit("scripts/hooks/h.js", "// a changed hook\n");
  p.red("docs", "lane", "budget", "refusal");
  const run = p.check(["--mechanical"]);
  assert.equal(run.status, 1, run.out);
  for (const name of Object.keys(SOURCES)) {
    assert.match(run.out, new RegExp(`stub problem ${name}[^]*fix: stub-fix-${name}\\.js: entry ${name}`), `${name}: problem then fix line`);
  }
});

test("only the checks the changed files touch run: a doc the docs check, a test the lane and budget, a hook the refusal check", { timeout: 180000 }, async (t) => {
  const cases = [
    ["a doc", { "docs/x.md": "text\n" }, ["docs"]],
    ["a skill", { "skills/a/SKILL.md": "text\n" }, ["docs"]],
    ["a new test file", { "test/new.test.js": "// t\n" }, ["budget", "lane"]],
    ["a hook", { "scripts/hooks/h.js": "// h\n" }, ["refusal"]],
  ];
  for (const [name, changed, expected] of cases) await t.test(name, { timeout: 180000 }, (t) => {
    const p = mechanical(t, templates);
    for (const [file, text] of Object.entries(changed)) p.commit(file, text);
    const run = p.check(["--mechanical"]);
    assert.equal(run.status, 0, run.out);
    assert.deepEqual(checks(p), expected.sort());
    assert.ok(p.mech().every((call) => call.files.some((file) => Object.hasOwn(changed, file))), "each call got the changed files");
  });
});

test("a new untracked test file is refused naming git add -N; after it the lane check sees the file", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates);
  put(path.join(p.wt, "test", "new é.test.js"), "// not tracked yet\n");
  const refused = p.check(["--mechanical"]);
  assert.equal(refused.status, 1, refused.out);
  assert.match(refused.out, /git add -N [^\n]*new é\.test\.js/);
  gitIn(p.wt, "add", "-N", "test/new é.test.js");
  const run = p.check(["--mechanical"]);
  assert.equal(run.status, 0, run.out);
  assert.doesNotMatch(run.out, /git add -N/);
  assert.ok(checks(p).includes("lane"), `the lane check ran: ${JSON.stringify(p.mech())}`);
});

test("another project, none of the four source tests: every check is skipped as not applicable, exit 0", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates, { stubs: false });
  p.commit("skills/a/SKILL.md", "Run `trickster check`.\n");
  p.commit("test/new.test.js", "// t\n");
  const run = p.check(["--mechanical"]);
  assert.equal(run.status, 0, run.out);
  assert.match(run.out, /not applicable/i);
});
