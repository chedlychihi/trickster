// Shared by the tests of "Your PC stays usable while trickster tests" (#1260, docs/specs/pc-stays-usable.md and -data.md):
// test/merge/end-check-place.test.js (part A), test/lib/run-limits.test.js and test/unit/run-limits-rules.test.js (B),
// test/install/tests-run.test.js (C).
//
// THE INTERFACES these tests assume (the spec leaves the shapes open; a builder follows them, or changes them here first):
// A  - The place lines, printed by `trickster settings`, `trickster work`, `story card rules builder` and the check:
//      "end check: on GitHub" | "end check: on this PC (<reason>)" | "end check: no tests (builderCheck none)". With
//      prGate.ci not github the reason is "prGate.ci is not github", else with nothing set "not chosen: /trickster:settings asks". `--here` prints "end check: on this PC".
//    - The built-in defaults hold no builderCheckOn: not set, it is this PC and setup asks.
//    - The rules of the place are tested in test/unit/check-github.test.js (settingOf).
//    - A `tests run` row in <state>/runs.jsonl (C writes it, A reads it): { kind: "tests", branch, sha (the full commit),
//      status: "green" | "red", files: ["test/…"], names: [] (the --name words; [] is a whole-file run),
//      system: "Windows" | "Linux" | "macOS", dirty: true when the tree was not clean, at }.
// B  - Config: work.profiles.<name>.maxMemory, integer 1 to 100, default 40.
//    - Test seam: env TRICKSTER_MAX_MEMORY_BYTES, read by the CLI process that starts the run: the run's limit in bytes is
//      min(configured, seam). It only lowers; with maxMemory 100 it does nothing.
//    - Second seam: env TRICKSTER_RUN_READ_MS, read by the same CLI process: the time to the first reading and between
//      readings. It only shortens: min(shipped 10000 / 5000, seam), never under 200.
//    - Row <lockFolder()>/test-run-<id>.json: { pid, start (lib/process-start), bytes, limit (bytes), biggest (test file),
//      at (Date.now() of the last reading), marked? }. A row without a live pid, or with `at` over 60 s old, does not count.
//    - A lane's environment holds TRICKSTER_RUN_WATCHED=1; a runner that finds it watches nothing.
//    - A stopped lane: the check prints "<lane>: red memory (…)" or "<lane>: red timeout (…)" as today, plus the
//      "stopped:" line of spec value 4 (stdout or stderr). A Codex job: state "red", reason "memory".
//    - scripts/lanes/run-watch.js exports
//        isAgentRun(env, { stdin, stdout }) -> boolean; stdin, stdout: is that stream a terminal
//        toEnd(rows) -> the row to end, or null; rows are the live agent rows { id, bytes, limit, marked? }
//        track(list, table) -> the run's new list [{ pid, start }]; table: [{ pid, parent, start }] of all processes
//        stillOurs(list, table) -> the pids of the list alive in the table with an unchanged start
//        timesOf(env) -> { first, every } in ms, from TRICKSTER_RUN_READ_MS
//        startWatch({ read, times, onTable, warn }) -> { stop() }: the watch. read() -> a promise of the process table;
//          first call after times.first, then every times.every. Each table goes to onTable(table), the only place that
//          ends anything. A read that throws is skipped, warn(line) is called once for the whole run, the watch goes on.
// C  - `trickster tests run <test file>… [--name "<words>"]…`: exit 0 green, 1 failed, 2 no test ran, 4 stopped.
//    - The refusal is a shell-gates gate (exit 2), its line as in spec value 6.
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, gitIn, killIfOurs } = require("./project");
const { record } = require("../../scripts/lanes/approval");

const MB = 1024 * 1024;
const CLI = path.join(ROOT, "bin", "trickster.js");
const COMMAND = (files) => `node --test --test-timeout=120000 ${files.join(" ")}`;
const q = JSON.stringify;
const READ_MS = "500"; // the first reading and the next ones: the shipped 10 s and 5 s would take minutes

/** A child not waited for → a promise of { status, out }; ended after the test */
function go(t, args, { cwd, env }) {
  const child = spawn(process.execPath, [CLI, ...args], { cwd, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  child.stdout.on("data", (data) => { out += data; });
  child.stderr.on("data", (data) => { out += data; });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  return new Promise((resolve, reject) => { child.on("error", reject); child.on("close", (status) => resolve({ status, out })); });
}

/** The environment of an agent's run (or `user`'s), free of what the tests' own run may hold; the seam only when asked */
function envOf(p, { user = false, limit, extra = {} } = {}) {
  const env = { ...process.env };
  for (const name of ["CLAUDECODE", "TRICKSTER_AGENT", "TRICKSTER_RUN_WATCHED", "TRICKSTER_MAX_MEMORY_BYTES", "TRICKSTER_RUN_READ_MS"]) delete env[name];
  return { ...env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_LOCKS_DIR: p.locks, TRICKSTER_HEAVY_HELD: String(process.pid), TRICKSTER_RUN_READ_MS: READ_MS,
    ...(user ? {} : { CLAUDECODE: "1" }), ...(limit ? { TRICKSTER_MAX_MEMORY_BYTES: String(limit) } : {}), ...extra };
}

/** A test file of one test that runs `body` and ends after `holdMs`, unless the run is stopped before */
const holding = (body, holdMs) => `const fs = require("node:fs"), path = require("node:path"), { spawn } = require("node:child_process");
require("node:test")("é holds", { timeout: 110000 }, () => new Promise((done) => {
  const hold = ${holdMs};
${body}
  setTimeout(done, hold);
}));
`;
/** Lines that note this process in `p.pids`, count the run in `p.ran` and take `mb` MB outside the heap */
const grow = (p, mb) => `  fs.appendFileSync(${q(p.pids)}, process.pid + "\\n");
  fs.appendFileSync(${q(p.ran)}, "run\\n");
  global.keep = Buffer.alloc(${mb} * ${MB}, 1);
  fs.writeFileSync(${q(p.grown)}, "grown");`;

/**
 * A project whose origin/main holds the config, the approved lane `name` and `files` ({ path: text | (p) => text });
 * p.wt (branch feature/x) is at it. Every process the test files note in p.pids is ended after the test.
 */
function watched(t, files, { name = "grow", config = {}, lane = {}, approve = true } = {}) {
  const tests = Object.keys(files).filter((file) => file.endsWith(".test.js"));
  const command = COMMAND(tests);
  let p;
  // registered before the project's removal: the processes go first
  t.after(() => { if (p) killIfOurs(pidsOf(p), p.dir); });
  p = project(t, { config: minimalConfig({ branches: { base: "main" }, lanes: [{ name, command, files: ["test/**"], ...lane }], fallbackLane: name,
    heavySlots: 4, ...config }) });
  Object.assign(p, { command, locks: path.join(p.dir, "locks"), pids: path.join(p.dir, "pids é"), ran: path.join(p.dir, "ran é"), grown: path.join(p.dir, "grown é"),
    state: path.join(p.main, ".trickster"), trust: path.join(p.main, ".git", "trickster") });
  for (const [file, text] of Object.entries(files)) put(path.join(p.main, file), typeof text === "function" ? text(p) : text);
  p.git("add", "-A");
  p.git("commit", "-qm", "tests");
  p.git("update-ref", "refs/remotes/origin/main", "HEAD");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  if (approve) record(p.trust, command);
  put(path.join(p.locks, "codex-run-test.json"), q({ pid: process.pid })); // the runs take no heavy slot, so two can run at once
  p.run = (args, env = {}, cwd = p.wt) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 150000, env: envOf(p, env) });
  /** `check`, not waited for, so the tests of a file can wait side by side */
  p.check = (env = {}) => go(t, ["check", "--all", "--no-post"], { cwd: p.wt, env: envOf(p, env) });
  p.rows = (kind) => (fs.existsSync(path.join(p.state, "runs.jsonl"))
    ? fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)).filter((row) => row.kind === kind) : []);
  p.times = () => (fs.existsSync(p.ran) ? fs.readFileSync(p.ran, "utf8").split("\n").filter(Boolean).length : 0);
  return p;
}

const said = (done) => ({ status: done.status, out: `${done.stdout}\n${done.stderr}` });
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const pidsOf = (p) => (fs.existsSync(p.pids) ? fs.readFileSync(p.pids, "utf8").split("\n").filter(Boolean).map(Number) : []);

/** Polls until `done()` is true, with a deadline */
async function until(done, ms, what) {
  const end = Date.now() + ms;
  while (!done()) {
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

module.exports = { MB, CLI, COMMAND, READ_MS, go, envOf, holding, grow, watched, said, put, pidsOf, until };
