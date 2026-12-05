// #656 (docs/specs/ci-route.md value 8, Build parts 9c-b item 2): `check --no-post`, lane trust read in one place
// (scripts/lanes/check.js) and honoured only when every runner marker agrees, and the doctor lines for the
// GITHUB_ACTIONS rule. Runner markers are set only in a child's env, never in this test process.
// Choices of these tests (the spec leaves them): a trusted or --no-post run prints no "certified locally" line (the
// line a check prints when it leaves the posting to ship); doctor names the hook as `shell-traps` and the fork-PR
// setting as "outside collaborators", on a prGate.ci "github" project.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { fixture, seed, check, count, put } = require("./helpers/lanes");
const { ROOT, gitIn } = require("./helpers/project");

const MARKERS = ["GITHUB_ACTIONS", "CI", "RUNNER_OS", "GITHUB_WORKSPACE", "GITHUB_EVENT_PATH"];
const THIS_OS = { win32: "Windows", linux: "Linux", darwin: "macOS" }[process.platform];
const POSTS = /certified locally|ship posts it/;

/** a child env with no runner marker of the machine, then the markers of a real runner on this checkout, then `over` */
function env(p, over = {}) {
  const base = { ...process.env };
  for (const key of MARKERS) delete base[key];
  const event = path.join(p.wt, ".trickster", "event.json");
  put(p.wt, ".trickster/event.json", "{}");
  return { ...base, GITHUB_ACTIONS: "true", CI: "true", RUNNER_OS: THIS_OS, GITHUB_WORKSPACE: fs.realpathSync.native(p.wt), GITHUB_EVENT_PATH: event, ...over };
}
const plain = () => { const base = { ...process.env }; for (const key of MARKERS) delete base[key]; return base; };
const out = (run) => run.stdout + run.stderr;

test("with every runner marker, check runs an unapproved lane of the checked-out config and posts no status", (t) => {
  const p = fixture(t);
  const run = check(p, ["--all"], { env: env(p) });
  assert.equal(run.status, 0, out(run));
  assert.equal(count(p, "A"), 1);
  assert.equal(count(p, "B"), 1);
  assert.doesNotMatch(out(run), POSTS);
});

test("a marker missing or wrong: the unapproved lane is refused as without a runner", (t) => {
  const p = fixture(t);
  const event = path.join(p.wt, ".trickster", "no-such-event.json");
  const cases = {
    "GITHUB_ACTIONS missing": { GITHUB_ACTIONS: undefined }, "GITHUB_ACTIONS not true": { GITHUB_ACTIONS: "false" },
    "CI missing": { CI: undefined }, "RUNNER_OS of another system": { RUNNER_OS: THIS_OS === "Windows" ? "Linux" : "Windows" },
    "RUNNER_OS missing": { RUNNER_OS: undefined }, "GITHUB_WORKSPACE of another folder": { GITHUB_WORKSPACE: fs.realpathSync.native(p.main) },
    "GITHUB_WORKSPACE missing": { GITHUB_WORKSPACE: undefined }, "GITHUB_EVENT_PATH unreadable": { GITHUB_EVENT_PATH: event },
    "GITHUB_EVENT_PATH missing": { GITHUB_EVENT_PATH: undefined },
  };
  for (const [name, over] of Object.entries(cases)) {
    const child = env(p, over);
    for (const key of Object.keys(over)) if (over[key] === undefined) delete child[key];
    const run = check(p, ["--all"], { env: child });
    assert.equal(run.status, 1, `${name}: ${out(run)}`);
    assert.match(run.stderr, /approve/, name);
    assert.equal(count(p, "A"), 0, `${name}: the lane ran`);
  }
});

test("a trusted run saves no approval: the same clone without markers still refuses the lane", (t) => {
  const p = fixture(t);
  assert.equal(check(p, ["--all"], { env: env(p) }).status, 0);
  const again = check(p, ["--all"], { env: plain() });
  assert.equal(again.status, 1, out(again));
  assert.match(again.stderr, /approve/);
});

test("lane trust is read in scripts/lanes/check.js only: approval, ship and screenshots never name the markers", () => {
  const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
  assert.match(read("scripts/lanes/check.js"), /GITHUB_ACTIONS/);
  const others = ["scripts/lanes/approval.js", "scripts/lanes/screenshots.js",
    ...fs.readdirSync(path.join(ROOT, "scripts", "ship")).filter((name) => name.endsWith(".js")).map((name) => `scripts/ship/${name}`)];
  for (const file of others) assert.doesNotMatch(read(file), /GITHUB_ACTIONS|GITHUB_WORKSPACE|GITHUB_EVENT_PATH|RUNNER_OS/, file);
});

test("check --no-post runs the approved lanes and posts no status", (t) => {
  const p = fixture(t);
  seed(p);
  const posted = check(p, ["--all"], { env: plain() });
  assert.equal(posted.status, 0, out(posted));
  assert.match(out(posted), POSTS, "control: a plain check leaves the status to ship");
  const run = check(p, ["--all", "--no-post"], { env: plain() });
  assert.equal(run.status, 0, out(run));
  assert.doesNotMatch(out(run), POSTS);
});

test("check --all --no-post runs every lane without the cache, every time", (t) => {
  const p = fixture(t);
  seed(p);
  for (let again = 1; again <= 2; again += 1) {
    const run = check(p, ["--all", "--no-post"], { env: plain() });
    assert.equal(run.status, 0, out(run));
    assert.equal(count(p, "A"), again, `run ${again}`);
    assert.equal(count(p, "B"), again, `run ${again}`);
  }
});

test("check --no-post runs only the lane the changed files select", (t) => {
  const p = fixture(t);
  seed(p);
  put(p.wt, "A/input.txt", "changed");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change A");
  const run = check(p, ["--no-post"], { env: plain() });
  assert.equal(run.status, 0, out(run));
  assert.equal(count(p, "A"), 1);
  assert.equal(count(p, "B"), 0);
});

test("check --no-post runs every lane when the changed files select none", (t) => {
  const p = fixture(t);
  seed(p);
  put(p.wt, "elsewhere/other.txt", "uncovered");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "uncovered file");
  const run = check(p, ["--no-post"], { env: plain() });
  assert.equal(run.status, 0, out(run));
  assert.equal(count(p, "A"), 1);
  assert.equal(count(p, "B"), 1);
});

test("doctor names the GITHUB_ACTIONS rule and hints the fork-PR approval setting on the github route", (t) => {
  const names = ["check (ubuntu-latest)", "check (windows-latest)"];
  const p = fixture(t, { prGate: { ci: "github", requiredChecks: names } });
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "doctor"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000, env: plain() });
  assert.match(out(run), /GITHUB_ACTIONS[^\n]*shell-traps|shell-traps[^\n]*GITHUB_ACTIONS/);
  assert.match(out(run), /outside collaborators/i);
});

test("a clone with any approval-store entry cannot trust runner markers, even from its worktree", async (t) => {
  for (const entry of ["approvals.json", "cache.json", "other", "nested/"]) await t.test(entry, (t) => {
    const p = fixture(t);
    if (entry === "approvals.json") seed(p, [p.config.lanes[0].command]);
    else if (entry.endsWith("/")) fs.mkdirSync(path.join(p.trust, entry), { recursive: true });
    else put(p.trust, entry, "{}");
    const run = check(p, ["--all", "--no-post"], { env: env(p) });
    assert.equal(run.status, 1, out(run));
    assert.match(run.stderr, /approve/);
    assert.equal(count(p, "A"), 0, "a refusal runs no lane, including an approved one");
    assert.equal(count(p, "B"), 0);
  });
});

test("an empty approval store allows trust, which never writes to the store", (t) => {
  const p = fixture(t);
  fs.mkdirSync(p.trust, { recursive: true });
  const run = check(p, ["--all", "--no-post"], { env: env(p) });
  assert.equal(run.status, 0, out(run));
  assert.deepEqual(fs.readdirSync(p.trust), []);
});

test("the runner workspace may contain exactly project/, including a real-path alias", (t) => {
  const p = fixture(t);
  const moved = path.join(p.dir, "project");
  p.git("worktree", "move", p.wt, moved);
  p.wt = moved;
  const alias = path.join(p.dir, "workspace alias é");
  fs.symlinkSync(p.dir, alias, process.platform === "win32" ? "junction" : "dir");
  const run = check(p, ["--no-post"], { env: env(p, { GITHUB_WORKSPACE: alias }) });
  assert.equal(run.status, 0, out(run));
  assert.equal(count(p, "A"), 1);
  assert.equal(count(p, "B"), 1);
});

// Spy on certification APIs in the CLI child, including calls that would otherwise leave no file behind.
function certificationProbe(p) {
  const modulePath = path.join(ROOT, "scripts/ship/status.js");
  const file = path.join(p.wt, ".trickster/certification-probe.cjs");
  const calls = path.join(p.wt, ".trickster/certification-calls.jsonl");
  put(p.wt, ".trickster/certification-probe.cjs", `const status = require(${JSON.stringify(modulePath)});
    for (const name of ['save', 'invalidate', 'uncertify', 'post']) {
      const original = status[name];
      status[name] = (...args) => { require('node:fs').appendFileSync(${JSON.stringify(calls)}, name + '\\n'); return original(...args); };
    }`);
  return { NODE_OPTIONS: `--require=${JSON.stringify(file.replace(/\\/g, "/"))}`, calls };
}

test("a red trusted run calls no certification API and leaves no approval store", (t) => {
  const p = fixture(t);
  put(p.wt, "A.js", "process.exitCode = 1;");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "red lane");
  const probe = certificationProbe(p);
  const run = check(p, ["--all", "--no-post"], { env: { ...env(p), NODE_OPTIONS: probe.NODE_OPTIONS } });
  assert.equal(run.status, 1, out(run));
  assert.match(out(run), /A: red/);
  assert.equal(count(p, "B"), 1, "the trusted run continues through its plan");
  assert.equal(fs.existsSync(probe.calls), false, "it certified nothing, so it uncertifies nothing");
  assert.equal(fs.existsSync(p.trust), false);
});

test("an untrusted local --no-post run saves no green certification or partial lane evidence", (t) => {
  const p = fixture(t);
  seed(p);
  const probe = certificationProbe(p);
  const run = check(p, ["--all", "--no-post"], { env: { ...plain(), NODE_OPTIONS: probe.NODE_OPTIONS } });
  assert.equal(run.status, 0, out(run));
  assert.equal(count(p, "A"), 1);
  assert.equal(count(p, "B"), 1);
  assert.equal(fs.existsSync(probe.calls), false);
  assert.equal(fs.existsSync(path.join(p.trust, "checks.json")), false);
});
