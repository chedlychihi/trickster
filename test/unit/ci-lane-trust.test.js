// #656 (docs/specs/ci-route.md value 8, "Lane approval on the runner"): no runner trust, no marker is read. The workflow
// runs `approve --all` in its own fresh clone; `check --no-post` then runs approved lanes only, posts no status, saves no green.
// Choices of these tests (the spec leaves them): a --no-post run prints no "certified locally" line (the line a check
// prints when it leaves the posting to ship); doctor hints the fork-PR setting as "outside collaborators" on a
// prGate.ci "github" project and names no shell-traps rule.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { fixture, check, count, put } = require("../helpers/lanes");
const { ROOT, gitIn } = require("../helpers/project");

const MARKERS = ["GITHUB_ACTIONS", "CI", "RUNNER_OS", "GITHUB_WORKSPACE", "GITHUB_EVENT_PATH"];
const THIS_OS = { win32: "Windows", linux: "Linux", darwin: "macOS" }[process.platform];
const POSTS = /certified locally|ship posts it/;
const CLI = path.join(ROOT, "bin", "trickster.js");

const plain = () => { const base = { ...process.env }; for (const key of MARKERS) delete base[key]; return base; };
/** a child env with the markers of a real runner on this checkout */
function runner(p, over = {}) {
  put(p.wt, ".trickster/event.json", "{}");
  return { ...plain(), GITHUB_ACTIONS: "true", CI: "true", RUNNER_OS: THIS_OS, GITHUB_WORKSPACE: fs.realpathSync.native(p.wt),
    GITHUB_EVENT_PATH: path.join(p.wt, ".trickster", "event.json"), ...over };
}
const out = (run) => run.stdout + run.stderr;
const trickster = (p, args, env = plain()) => spawnSync(process.execPath, [CLI, ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000, env });
/** what the workflow does before its check step */
function approveAll(p, env) {
  const done = trickster(p, ["approve", "--all"], env);
  assert.equal(done.status, 0, `approve --all: ${out(done)}`);
}

test("every runner marker set and no approval store: check --no-post refuses the unapproved lanes and runs none", (t) => {
  const p = fixture(t);
  const run = check(p, ["--all", "--no-post"], { env: runner(p) });
  assert.equal(run.status, 1, out(run));
  assert.match(run.stderr, /approve/);
  assert.equal(count(p, "A"), 0);
  assert.equal(count(p, "B"), 0);
  assert.equal(fs.existsSync(path.join(p.trust, "approvals.json")), false, "no marker saves an approval");
});

test("every runner marker set and GIT_COMMON_DIR on an empty bare copy: check --no-post still refuses and runs none", (t) => {
  const p = fixture(t);
  const bare = path.join(p.dir, "bare copy é.git");
  gitIn(p.dir, "clone", "-q", "--bare", p.main, bare); // the repository's objects and refs, no trust folder
  const run = check(p, ["--no-post"], { env: runner(p, { GIT_COMMON_DIR: bare }) });
  assert.equal(run.status, 1, out(run));
  assert.match(run.stderr, /approve/);
  assert.equal(count(p, "A"), 0);
  assert.equal(count(p, "B"), 0);
});

test("after approve --all, check --no-post runs the lanes, posts no status and prints no certified-locally line", (t) => {
  const p = fixture(t);
  approveAll(p, runner(p));
  const run = check(p, ["--all", "--no-post"], { env: runner(p) });
  assert.equal(run.status, 0, out(run));
  assert.equal(count(p, "A"), 1);
  assert.equal(count(p, "B"), 1);
  assert.doesNotMatch(out(run), POSTS);
});

test("check --all --no-post runs every approved lane without the cache, every time", (t) => {
  const p = fixture(t);
  approveAll(p);
  for (let again = 1; again <= 2; again += 1) {
    const run = check(p, ["--all", "--no-post"], { env: plain() });
    assert.equal(run.status, 0, out(run));
    assert.equal(count(p, "A"), again, `run ${again}`);
    assert.equal(count(p, "B"), again, `run ${again}`);
  }
});

test("check --no-post runs only the approved lane the changed files select", (t) => {
  const p = fixture(t);
  approveAll(p);
  put(p.wt, "A/input.txt", "changed");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change A");
  const run = check(p, ["--no-post"], { env: plain() });
  assert.equal(run.status, 0, out(run));
  assert.equal(count(p, "A"), 1);
  assert.equal(count(p, "B"), 0);
});

test("check --no-post runs every approved lane when the changed files select none", (t) => {
  const p = fixture(t);
  approveAll(p);
  put(p.wt, "elsewhere/other.txt", "uncovered");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "uncovered file");
  const run = check(p, ["--no-post"], { env: plain() });
  assert.equal(run.status, 0, out(run));
  assert.equal(count(p, "A"), 1);
  assert.equal(count(p, "B"), 1);
});

test("check --no-post exits non-zero when no lane ran: an unapproved lane is refused, not skipped", (t) => {
  const p = fixture(t);
  const run = check(p, ["--no-post"], { env: plain() });
  assert.notEqual(run.status, 0, out(run));
  assert.equal(count(p, "A") + count(p, "B"), 0);
});

test("a plain check after approve --all still leaves the status to ship (control for --no-post)", (t) => {
  const p = fixture(t);
  approveAll(p);
  const run = check(p, ["--all"], { env: plain() });
  assert.equal(run.status, 0, out(run));
  assert.match(out(run), POSTS);
});

test("no code under scripts/lanes, scripts/ship or scripts/hooks reads a runner marker", () => {
  const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
  for (const dir of ["scripts/lanes", "scripts/ship", "scripts/hooks"]) {
    for (const name of fs.readdirSync(path.join(ROOT, dir)).filter((one) => one.endsWith(".js"))) {
      assert.doesNotMatch(read(`${dir}/${name}`), /GITHUB_ACTIONS|GITHUB_WORKSPACE|GITHUB_EVENT_PATH|RUNNER_OS/, `${dir}/${name}`);
    }
  }
});

test("doctor hints the fork-PR approval setting on the github route and names no GITHUB_ACTIONS shell-traps rule", (t) => {
  const names = ["check (ubuntu-latest)", "check (windows-latest)"];
  const p = fixture(t, { prGate: { ci: "github", requiredChecks: names } });
  const run = trickster(p, ["doctor"]);
  assert.doesNotMatch(out(run), /GITHUB_ACTIONS[^\n]*shell-traps|shell-traps[^\n]*GITHUB_ACTIONS/);
  assert.match(out(run), /outside collaborators/i);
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

test("a red approved --no-post run calls no certification API and saves no check record", (t) => {
  const p = fixture(t);
  put(p.wt, "A.js", "process.exitCode = 1;");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "red lane");
  approveAll(p);
  const probe = certificationProbe(p);
  const run = check(p, ["--all", "--no-post"], { env: { ...plain(), NODE_OPTIONS: probe.NODE_OPTIONS } });
  assert.equal(run.status, 1, out(run));
  assert.match(out(run), /A: red/);
  assert.equal(count(p, "B"), 1, "the run continues through its plan");
  assert.equal(fs.existsSync(probe.calls), false, "it certified nothing, so it uncertifies nothing");
  assert.equal(fs.existsSync(path.join(p.trust, "checks.json")), false);
});

test("a green approved --no-post run saves no green certification or partial lane evidence", (t) => {
  const p = fixture(t);
  approveAll(p);
  const probe = certificationProbe(p);
  const run = check(p, ["--all", "--no-post"], { env: { ...plain(), NODE_OPTIONS: probe.NODE_OPTIONS } });
  assert.equal(run.status, 0, out(run));
  assert.equal(count(p, "A"), 1);
  assert.equal(count(p, "B"), 1);
  assert.equal(fs.existsSync(probe.calls), false);
  assert.equal(fs.existsSync(path.join(p.trust, "checks.json")), false);
});
