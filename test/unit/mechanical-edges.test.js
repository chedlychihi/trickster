// #1002 (docs/specs/mechanical-check.md Part B, reviewer lows on the Part A step): the untracked-file fix line is safe to paste, a
// project's own same-named test never crashes the step, a source test the branch deleted is red (not "not applicable"), and a source
// function that never returns is a red naming the timeout. Sources are stubs (test/helpers/mechanical.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { put } = require("../helpers/parallel-builds");
const { gitIn, templateSet } = require("../helpers/project");
const { mechanical } = require("../helpers/mechanical");

const templates = templateSet();
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });

test("untracked test file: the fix line quotes the raw name, so no part of it runs as a command", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates);
  const name = "test/a $(x);b&c é.test.js";
  put(path.join(p.wt, name), "// not tracked yet\n");
  const run = p.check(["--mechanical"]);
  assert.equal(run.status, 1, run.out);
  assert.match(run.out, /fix: git add -N 'test\/a \$\(x\);b&c é\.test\.js'/, "single quotes around the whole name");
  assert.equal(run.out.split("\n").filter((line) => line.startsWith("fix:")).length, 1, "one fix line, nothing injected");
});

test("a project's own test with a source test's name and no mechanical export is not applicable, never a crash", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates, { sources: { lane: "module.exports = { somethingElse: 1 };\n" } });
  p.commit("test/new.test.js", "// t\n");
  const run = p.check(["--mechanical"]);
  assert.equal(run.status, 0, run.out);
  assert.doesNotMatch(run.out, /TypeError|is not a function|\n\s+at /);
  assert.match(run.out, /lane: not applicable/i);
});

test("a source test the branch deleted is red naming the file to restore, not not applicable", { timeout: 180000 }, (t) => {
  const p = mechanical(t, templates);
  gitIn(p.wt, "rm", "-q", "test/unit/lane-guard.test.js");
  gitIn(p.wt, "commit", "-qm", "delete the lane guard");
  const run = p.check(["--mechanical"]);
  assert.equal(run.status, 1, run.out);
  assert.match(run.out, /test\/unit\/lane-guard\.test\.js[^]*(deleted|removed)[^]*fix: [^\n]*restore/i);
  assert.doesNotMatch(run.out, /lane: not applicable/i);
});

test("a source function that never returns is a red naming the timeout and the file, not a hung check", { timeout: 150000 }, (t) => {
  // a bounded hang (2 min), so a step without its own timeout still ends the child
  const hang = "module.exports = { mechanical: () => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 120000); return []; } };\n";
  const p = mechanical(t, templates, { sources: { docs: hang } });
  p.commit("skills/a/SKILL.md", "Run `trickster check`.\n");
  const run = p.check(["--mechanical"]);
  assert.equal(run.status, 1, run.out);
  assert.match(run.out, /timed out[^]*test\/docs\/phase4b-docs\.test\.js|test\/docs\/phase4b-docs\.test\.js[^]*timed out/i);
});
