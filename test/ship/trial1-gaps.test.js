// The gaps Trial 1 (#41, trickster installed on itself) found: the welcome names only playbook files that exist;
// `--help` after any command prints the usage; ship says "none yet" when CI has not started; the merge gate on a base
// without a config (the install PR) is refused cleanly, and a command's synchronous error never prints a stack;
// check names each lane before it runs; a test:<x> lane covers test/<x>/** (test/install/setup.test.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, bareRemote, ROOT } = require("../helpers/project");
const { fixture, seed, check } = require("../helpers/lanes");

const cli = (cwd, args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 60000 });
const welcome = (cwd) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "welcome.js")], {
  cwd, input: "{}", encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: cwd },
});

test("welcome: a playbook file that does not exist is named only as missing; one that exists is named to read", (t) => {
  const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" } }) });
  const none = welcome(p.main);
  assert.equal(none.status, 0);
  assert.doesNotMatch(none.stdout, /Read the team playbook|also read/);
  assert.match(none.stdout, /Playbook missing: docs\/rules\/team-playbook\.md/);
  fs.mkdirSync(path.join(p.main, "docs", "rules"), { recursive: true });
  fs.writeFileSync(path.join(p.main, "docs", "rules", "team-playbook.md"), "# Team playbook\n");
  const team = welcome(p.main);
  assert.match(team.stdout, /team-playbook\.md/);
  assert.doesNotMatch(team.stdout, /also read|Playbook missing: docs\/rules\/team/);
  assert.match(team.stdout, /Playbook missing: docs\/rules\/owner-playbook\.md/);
});

test("--help after a command prints the usage", (t) => {
  const p = project(t);
  for (const args of [["dashboard", "--help"], ["story", "--help"], ["check", "-h"]]) {
    const run = cli(p.main, args);
    assert.equal(run.status, 0, args.join(" ") + run.stderr);
    assert.match(run.stdout, /^trickster \d/m, args.join(" "));
  }
});

test("ship's report says none yet when CI has not started", () => {
  const lines = [];
  const log = console.log;
  console.log = (line) => lines.push(line);
  try { require("../../scripts/ship/pr-checks").report({ checks: [] }); } finally { console.log = log; }
  assert.deepEqual(lines, ["PR checks: none yet"]);
});

test("the merge gate on a base without a config (the install PR) is refused cleanly, naming GitHub", (t) => {
  const p = project(t, { config: null });
  bareRemote(p);
  assert.throws(() => require("../../scripts/ship/context").baseGate(p.main, "main"), /install.+GitHub/is);
});

test("a command's synchronous error is one line, never a stack", (t) => {
  const p = project(t);
  const run = cli(p.main, ["merge", "abc"]);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /^trickster: merge <pr>/m);
  assert.doesNotMatch(run.stderr, /^\s+at /m);
});

test("check names each lane and its command before it runs", (t) => {
  const p = fixture(t);
  seed(p);
  const run = check(p, ["--all"]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const running = run.stdout.indexOf("A: running");
  assert.ok(running >= 0 && running < run.stdout.indexOf("A: green"), run.stdout);
});

// #375 fix round 1 (security 12): the hook refuses gh pr merge, so the install PR's refusal never names it
test("the install PR's refusal says to merge it on GitHub's page, never gh pr merge", (t) => {
  const p = project(t, { config: null });
  bareRemote(p);
  assert.throws(() => require("../../scripts/ship/context").baseGate(p.main, "main"), (error) => /GitHub's page/.test(error.message) && !/gh pr merge/.test(error.message));
});

// #377 fix round 1 (security F1): git reads refs/tags/origin/<base> before refs/remotes/origin/<base>
test("the merge gate never reads its config from a tag named origin/<base>", (t) => {
  const p = project(t, { config: minimalConfig({ project: { name: "reviewed" } }) });
  bareRemote(p);
  p.git("switch", "-q", "-c", "planted");
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), minimalConfig({ project: { name: "planted" } }));
  p.git("commit", "-qam", "a branch's own gate");
  p.git("tag", "origin/main");
  p.git("switch", "-q", "main");
  assert.equal(require("../../scripts/ship/context").baseGate(p.main, "main").config.project.name, "reviewed");
});
