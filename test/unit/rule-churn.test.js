// #438 Fix 4 (docs/specs/workflow-simplify.md "Fix 4: rule churn"): `trickster check --light` refuses a branch whose diff
// against the base adds more lines than it deletes in the configured rule paths (`rules.churn`: paths, retroBranch,
// netMax), unless the branch is a `retro/` branch or the diff holds a new or changed file under scripts/ with its test.
// A real git project in a temp folder (spaces, non-ASCII letters); the check is run as a person runs it.
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture, seed, check, put } = require("../helpers/lanes");
const { gitIn } = require("../helpers/project");

const T = { timeout: 180000 };
const LINES = (count, tag = "line") => Array.from({ length: count }, (_, at) => `${tag} ${at + 1} é`).join("\n") + "\n";
const CHURN = { rules: { churn: { paths: ["rules/**"] } } };

/** A project whose base holds rules/a.md with 10 lines; the branch's own commit is made by `change(p)` */
function branch(t, config, change, name) {
  const p = fixture(t, config);
  put(p.wt, "rules/a.md", LINES(10, "base"));
  put(p.wt, "docs/x.md", LINES(3, "doc"));
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "rules base");
  p.git("reset", "--hard", "feature/x"); // main = the base
  if (name) gitIn(p.wt, "branch", "-m", name);
  seed(p);
  change(p);
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "change");
  p.run = () => check(p, ["--light"]);
  return p;
}
const said = (done) => `${done.stdout}${done.stderr}`;

test("refuses +5 -2 in a rule path, naming the counts", T, (t) => {
  const p = branch(t, CHURN, (w) => put(w.wt, "rules/a.md", `${LINES(8, "base")}${LINES(5, "new")}`));
  const done = p.run();
  assert.notEqual(done.status, 0, said(done));
  assert.match(said(done), /rule-churn: \+5 -2 in 1 files: a rule change deletes at least as many lines \(retro\/ branches are exempt\)/);
});

test("passes +2 -5 in a rule path", T, (t) => {
  const p = branch(t, CHURN, (w) => put(w.wt, "rules/a.md", `${LINES(5, "base")}${LINES(2, "new")}`));
  const done = p.run();
  assert.equal(done.status, 0, said(done));
});

test("passes +5 -2 on a retro/ branch", T, (t) => {
  const p = branch(t, CHURN, (w) => put(w.wt, "rules/a.md", `${LINES(8, "base")}${LINES(5, "new")}`), "retro/2026-w49");
  const done = p.run();
  assert.equal(done.status, 0, said(done));
});

test("passes a net-positive rule change that holds a new check file under scripts/ with its test", T, (t) => {
  const p = branch(t, CHURN, (w) => {
    put(w.wt, "rules/a.md", `${LINES(10, "base")}${LINES(3, "new")}`);
    put(w.wt, "scripts/checks/new-check.js", "module.exports = {};\n");
    put(w.wt, "test/new-check.test.js", "require('node:test')('x', () => {});\n");
  });
  const done = p.run();
  assert.equal(done.status, 0, said(done));
});

test("a file outside the configured paths is not counted", T, (t) => {
  const p = branch(t, CHURN, (w) => put(w.wt, "docs/x.md", LINES(9, "doc")));
  const done = p.run();
  assert.equal(done.status, 0, said(done));
});

test("a pure rename counts zero", T, (t) => {
  const p = branch(t, CHURN, (w) => { gitIn(w.wt, "mv", "rules/a.md", "rules/b.md"); });
  const done = p.run();
  assert.equal(done.status, 0, said(done));
});

test("the default paths are CLAUDE.md and AGENTS.md: +3 in CLAUDE.md is refused with no rules config", T, (t) => {
  const p = branch(t, {}, (w) => put(w.wt, "CLAUDE.md", LINES(3, "rule")));
  const done = p.run();
  assert.notEqual(done.status, 0, said(done));
  assert.match(said(done), /rule-churn: \+3 -0 in 1 files/);
});

test("rules.churn false turns the check off", T, (t) => {
  const p = branch(t, { rules: { churn: false } }, (w) => put(w.wt, "CLAUDE.md", LINES(3, "rule")));
  const done = p.run();
  assert.equal(done.status, 0, said(done));
});

// #772: trickster's own CLAUDE.md block, added by a project's first setup PR, is not rule growth
const SETUP = (w) => put(w.wt, "CLAUDE.md", LINES(7, "block"));

test("passes the first setup's +7 in CLAUDE.md when the merge base holds no trickster.config.json", T, (t) => {
  const p = fixture(t);
  const config = fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8");
  gitIn(p.wt, "rm", "-q", "trickster.config.json");
  gitIn(p.wt, "commit", "-qm", "before setup");
  p.git("reset", "--hard", "feature/x"); // main = the base, with no config
  seed(p);
  put(p.wt, "trickster.config.json", config);
  SETUP(p);
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "setup");
  const done = check(p, ["--light"]);
  assert.equal(done.status, 0, said(done));
});

test("refuses the same +7 in CLAUDE.md when the merge base holds trickster.config.json", T, (t) => {
  const done = branch(t, {}, SETUP).run();
  assert.notEqual(done.status, 0, said(done));
  assert.match(said(done), /rule-churn: \+7 -0 in 1 files/);
});
