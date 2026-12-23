// #1208 part E (docs/specs/refuse-early.md value 7, Test plan "Journey wide-run"): where the base runs its checks on
// GitHub, no agent and no main conversation starts a whole test run on this PC. The shell-gates hook, as Claude Code runs
// it; commands are only judged, never run.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn, templateSet, minimalConfig } = require("../helpers/project");

const HOOK = path.join(ROOT, "scripts", "hooks", "shell-gates.js");
const CLI = path.join(ROOT, "bin", "trickster.js");
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const lane = (name) => `node --test --test-timeout=60000 test/${name}/one.test.js test/${name}/two.test.js`;
const config = (extra = {}) => minimalConfig({
  branches: { base: "main" },
  lanes: ["a", "b"].map((name) => ({ name, command: lane(name), files: [`${name}/**`, `test/${name}/**`] })),
  fallbackLane: "a",
  prGate: { ci: "github", requiredChecks: ["check (ubuntu-latest)"] },
  ...extra,
});
const WIDE = { wideRun: "allow" };
const profiles = (set) => ({ work: { profiles: { normal: set } } });

/** A project whose fetched base holds `base`'s config and a package.json with `script`; p.judge(command) → { status, err } */
function repo(t, { base = config(), script = "node --test" } = {}) {
  const p = tpls.copy(t, { config: base });
  fs.writeFileSync(path.join(p.main, "package.json"), JSON.stringify({ scripts: { test: script } }));
  gitIn(p.main, "add", "-A");
  gitIn(p.main, "commit", "-qm", "package.json");
  gitIn(p.main, "update-ref", "refs/remotes/origin/main", "HEAD");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  p.judge = (command, { tool = "Bash", cwd = p.wt, ...more } = {}) => {
    const done = spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: tool, cwd, tool_input: { command }, ...more }),
      cwd, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
    return { status: done.status, err: done.stderr };
  };
  p.refused = (command, options) => {
    const done = p.judge(command, options);
    assert.equal(done.status, 2, `${command} must be refused: ${done.err}`);
    assert.match(done.err, /^Blocked: a whole test run on this PC\./m, command);
    return done.err;
  };
  p.passes = (command, options) => { const done = p.judge(command, options); assert.equal(done.status, 0, `${command} must pass: ${done.err}`); };
  return p;
}

const many = (count) => `node --test ${Array.from({ length: count }, (_, n) => `test/x/${n}.test.js`).join(" ")}`;

test("every spelling of a whole run is refused, for an agent and the main conversation", { timeout: 300000 }, (t) => {
  const p = repo(t);
  const said = p.refused("npm test");
  assert.match(said, /Run the affected files, then ship: GitHub runs the rest\. A whole run is the user's, in their own terminal\./);
  p.refused("npm test", { agent_id: "a1", agent_type: "trickster:builder" });
  for (const command of ["npm run test", "npm test 2>&1 | tail -20", "node --test", "node --test test/", 'node --test "test/**/*.test.js"',
    "cd . && node --test --test-timeout=60000 test/a", many(21), `${lane("a")} && ${lane("b")}`, "rtk npm test", 'bash -c "npm test"', "trickster check --all"]) p.refused(command);
  p.refused("npm.cmd test", { tool: "PowerShell" });
});

test("named files, one lane, words that only mention a run and another repository pass", { timeout: 300000 }, (t) => {
  const p = repo(t);
  p.refused("node --test"); // the gate is there
  for (const command of ["node --test test/a/one.test.js", 'node --test --test-name-pattern "gone" test/a/one.test.js', "npm test -- test/a/one.test.js",
    many(20), lane("a"), 'git commit -m "run npm test and node --test"', 'grep -r "npm test" docs', "echo node --test", 'cat "npm test.md"']) p.passes(command);
  const other = path.join(p.dir, "other repo é");
  fs.mkdirSync(other);
  gitIn(other, "init", "-q");
  p.passes("npm test", { cwd: other });
  p.passes(`cd "${other.replace(/\\/g, "/")}" && npm test`);
});

test("a test script with its own pattern is a whole run even with a file named; the message names the project's runner", { timeout: 300000 }, (t) => {
  const own = repo(t, { script: "node --test test/**/*.test.js" });
  own.refused("npm test -- test/a/one.test.js");
  const vitest = repo(t, { script: "vitest run", base: config({ lanes: [{ name: "a", command: "npx vitest run test/a/one.test.js", files: ["a/**"] }] }) });
  assert.match(vitest.refused("npm test"), /vitest/);
});

test("wideRun: allow on the branch alone changes nothing; in the clone's settings or on the base it passes", { timeout: 300000 }, (t) => {
  const p = repo(t);
  const allow = config(profiles(WIDE));
  fs.writeFileSync(path.join(p.wt, "trickster.config.json"), allow);
  gitIn(p.wt, "commit", "-qam", "allow myself");
  p.refused("npm test");
  const set = spawnSync(process.execPath, [CLI, "set", "work.profiles.normal.wideRun", "allow"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: "" } });
  assert.equal(set.status, 0, set.stderr);
  p.passes("npm test");
  repo(t, { base: allow }).passes("npm test");
});

test("no GitHub checks on the base, or a config that cannot be read: nothing is refused", { timeout: 300000 }, (t) => {
  repo(t).refused("npm test"); // the control
  repo(t, { base: config({ prGate: { ci: "local" } }) }).passes("npm test");
  const broken = repo(t);
  fs.writeFileSync(path.join(broken.main, "trickster.config.json"), "{ not json");
  gitIn(broken.main, "commit", "-qam", "broken");
  gitIn(broken.main, "update-ref", "refs/remotes/origin/main", "HEAD");
  broken.passes("npm test");
});

test("a plain check --all is refused also where GitHub runs the end check; the end check with --all and builderCheck all pass", { timeout: 300000 }, (t) => {
  const pc = repo(t, { base: config(profiles({ builderCheckOn: "pc" })) });
  pc.refused("trickster check --all");
  pc.refused("trickster check --no-post --story 1 --all");
  const github = repo(t, { base: config(profiles({ builderCheckOn: "github" })) });
  github.refused("trickster check --all"); // #1260: the plain form always runs on this PC
  github.passes("trickster check --no-post --story 1 --all");
  repo(t).refused("trickster check --no-post --story 1 --all"); // nothing chosen: this PC
  const all = repo(t, { base: config(profiles({ builderCheck: "all" })) });
  all.passes("trickster check --no-post --story 1");
  all.passes("trickster check --no-post --story 1 --all");
  all.refused("npm test");
});

test("a word the shell fills in is not judged: the ways agents here run affected files pass, value flags too", { timeout: 300000 }, (t) => {
  const p = repo(t);
  p.refused("node --test"); // the gate is there
  for (const command of ['node --test "$f"', "node --test $files", "node --test $(git diff --name-only origin/main -- test)",
    "for f in test/a/one.test.js test/b/one.test.js; do node --test $f 2>&1 | tail -5; done", "node --test `ls test/a/*.js`",
    'node --test --test-name-pattern "^C:" test/a/one.test.js', "node --test --test-concurrency=2 test/a/one.test.js test/b/one.test.js 2>&1 | grep -E fail",
    "node --test --test-isolation none test/a/one.test.js", "node --env-file .env.test --test test/a/one.test.js", "npm.cmd test -- $files"]) p.passes(command);
  p.refused("npm test > $log");
  // only the file words are judged: a flag's value with a $ hides no folder run
  p.refused("node --test --test-name-pattern 'a$' test/");
  p.refused('node --test --test-reporter "$r"');
  p.passes("node --test --test-name-pattern 'a$' test/a/one.test.js");
});

test("two whole lanes in one command: a testGlob lane counts the files of its glob", { timeout: 300000 }, (t) => {
  const lanes = ["a", "b"].map((name) => ({ name, command: "node --test --test-timeout=60000", testGlob: `test/${name}/*.test.js`, files: [`test/${name}/**`] }));
  const p = repo(t, { base: config({ lanes }) });
  for (const file of ["test/a/one.test.js", "test/a/two.test.js", "test/b/one.test.js"]) {
    fs.mkdirSync(path.dirname(path.join(p.main, file)), { recursive: true });
    fs.writeFileSync(path.join(p.main, file), "\n");
  }
  gitIn(p.main, "add", "-A");
  p.passes("node --test test/a/one.test.js test/a/two.test.js");
  p.passes("node --test test/a/one.test.js test/b/one.test.js");
  p.refused("node --test test/a/one.test.js test/a/two.test.js test/b/one.test.js");
});

// #1260 (docs/specs/pc-stays-usable.md, value 6): a named file with an approved lane runs through `trickster tests run`
test("with an approved lane the plain form of a named file is refused, and a whole run's message names tests run", { timeout: 300000 }, (t) => {
  const p = repo(t);
  assert.match(p.refused("npm test"), /trickster tests run <test file>/);
  p.passes("node --test test/a/one.test.js"); // no approved lane, no such file yet
  fs.mkdirSync(path.join(p.wt, "test", "a"), { recursive: true });
  fs.writeFileSync(path.join(p.wt, "test", "a", "one.test.js"), "\n");
  require("../../scripts/lanes/approval").record(path.join(p.main, ".git", "trickster"), lane("a"));
  const done = p.judge("node --test test/a/one.test.js");
  assert.equal(done.status, 2, done.err);
  assert.match(done.err, /^Blocked: a test run without a memory limit on this PC\. Run: trickster tests run test\/a\/one\.test\.js/m);
});
