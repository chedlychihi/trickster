// #677 part 1a (docs/specs/gates-read-profile.md, P5, P9, D1, Test plan rows 6, 13, 14, 15): `check --light`, `ship` and
// `merge` print one `profile:` line; an unreadable base is strict and says so; a choice made during merge's wait applies
// to the next run; tests first is asked under every profile. Fake gh, a bare remote, fake lanes, a fake clock.
// Interface chosen by these tests: `profile: <name> (<reason>) · local <v> · CI <systems> · review <v>`; an unread base
// has the reason `forced: base not read`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, gitIn } = require("../helpers/project");
const { fixture, seed, check, put } = require("../helpers/lanes");
const { gating } = require("../helpers/merge-gate");
const { train } = require("../helpers/merge-train");
const { hosted, merged } = require("../helpers/ci-hosted");
const { both } = require("../helpers/ci-clock");

const say = (run) => `${run.stdout}\n${run.stderr}`;
const lines = (run) => say(run).match(/^profile: .*$/gm) || [];
const SHAPE = /^profile: \w+ \(.+\) · local \w+ · CI [a-z, ]+ · review \w+ · proof (ci|local|train) · parallel (on|off)$/;

test("check --light prints one profile line: a hook in the diff is strict, forced, with its file", { timeout: 300000 }, (t) => {
  const p = gating(t);
  p.commit("scripts/hooks/x.js", "module.exports = 1;\n");
  const run = p.run("check", ["--light"]);
  assert.equal(lines(run).length, 1, say(run));
  assert.match(lines(run)[0], /^profile: strict \(forced: scripts\/hooks\/x\.js\) · local \w+ · CI [a-z, ]+ · review risky · proof local · parallel on$/);
});

test("check --light: a base that cannot be read (no origin) is strict from the defaults, and says so", { timeout: 300000 }, (t) => {
  const p = fixture(t);
  seed(p);
  put(p.wt, "A/input.txt", "changed é");
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "change lane A");
  const run = check(p, ["--light"]);
  assert.equal(lines(run).length, 1, say(run));
  assert.match(lines(run)[0], /^profile: strict \(forced: base not read\)/);
});

test("ship prints one profile line", { timeout: 300000 }, (t) => {
  const p = gating(t);
  p.commit("A/input.txt", "two");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 0, say(run));
  assert.equal(lines(run).length, 1, say(run));
  assert.match(lines(run)[0], SHAPE);
});

test("merge prints one profile line", { timeout: 300000 }, (t) => {
  const p = gating(t);
  p.commit("A/input.txt", "two");
  p.publish();
  const run = p.merge();
  assert.equal(run.status, 0, say(run));
  assert.equal(lines(run).length, 1, say(run));
  assert.match(lines(run)[0], SHAPE);
});

test("check --no-post and a plain check print no profile line (G1, guard)", { timeout: 300000 }, (t) => {
  const p = gating(t);
  p.commit("scripts/hooks/x.js", "module.exports = 1;\n");
  assert.deepEqual(lines(p.run("check", ["--no-post"])), []);
  assert.deepEqual(lines(p.run("check", [])), []);
});

test("merge keeps the profile it printed: `trickster profile` run at the wait's first sleep applies to the next run", { timeout: 300000 }, (t) => {
  const on = (n, tools) => {
    if (n === 1) {
      const owner = require("node:child_process").spawnSync(process.execPath, [process.env.RACE_CLI, "profile", "strict", "--story", "1"],
        { cwd: process.env.RACE_CWD, encoding: "utf8", windowsHide: true, env: { ...process.env, NODE_OPTIONS: "" } });
      require("node:fs").writeFileSync(`${process.env.FAKE_GH_FILE}.race`, `${owner.status} ${owner.stderr}`);
    }
    if (n === 2) tools.green();
  };
  const p = hosted(t, { checks: both("pending"), on });
  Object.assign(p.env, { RACE_CLI: path.join(ROOT, "bin", "trickster.js"), RACE_CWD: p.wt });
  assert.equal(p.run("story", ["add", "A change", "--kind", "chore", "--branch", "feature/x"]).status, 0);
  put(p.trust, "profile.json", JSON.stringify({ stories: { 1: { profile: "quick", at: new Date().toISOString(), by: "owner" } } }));
  const run = p.merge();
  merged(p, run);
  assert.match(fs.readFileSync(`${p.file}.race`, "utf8"), /^0 /, "the owner's command ran during the wait");
  assert.equal(JSON.parse(fs.readFileSync(path.join(p.trust, "profile.json"), "utf8")).stories[1].profile, "strict");
  assert.equal(lines(run).length, 1, say(run));
  assert.match(lines(run)[0], /^profile: quick /, "this merge keeps the profile it printed");
});

test("tests first is asked under quick: a feature story without its test first is refused (D1, guard)", { timeout: 300000 }, (t) => {
  const p = train(t, [{ story: { kind: "feature" } }]);
  put(p.trust, "profile.json", JSON.stringify({ stories: { 1: { profile: "quick", at: new Date().toISOString(), by: "owner" } } }));
  const run = p.run("merge", ["1"]);
  assert.equal(run.status, 1, say(run));
  assert.match(say(run), /#1: branch needs a commit with a "Tests first:" line/);
  assert.equal(p.states()[1], "OPEN");
});
