// #438 Fix 9d, Codex part (docs/specs/workflow-simplify-part3.md, "Fix 9d: tool gaps", Test plan 9d): `codex collect <story> --partial`
// applies a done or red job as one `wip: #<id> Codex run <n>` commit without the final tests (so it takes no heavy slot);
// `codex discard <story>` closes a job applying nothing, its clone and report set aside; a live runner refuses both; the
// tests-first check walks the whole branch. Only the fake Codex runs (test/helpers/codex.js). Choices of these tests (not
// fixed by the spec): the commit is made in the job's clone like a collect's; a partial collect closes the job as
// `collected`; every call passes --yes (whether a lone --partial needs it is not tested); a refusal names the live runner.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { gitIn } = require("../helpers/project");
const { put, read } = require("../helpers/lanes");
const { fixture } = require("../helpers/codex");
const { commitHook } = require("../helpers/commit-hook");

const LIVE = /running|alive|live/i;
const jobOf = (p) => read(path.join(p.store.dir, "codex/1.json"));
const saveJob = (p, change) => put(p.store.dir, "codex/1.json", JSON.stringify({ ...jobOf(p), ...change }));
const subjects = (job) => gitIn(job.worktree, "log", "--reverse", "--format=%s", `${job.base}..HEAD`).trim().split("\n").filter(Boolean);
const idle = (t) => {
  const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 120000)"], { shell: false, windowsHide: true, stdio: "ignore" });
  t.after(() => { try { child.kill("SIGKILL"); } catch { /* already gone */ } });
  return child;
};
/** a finished fake run; `state` red with a timeout reason makes it a timed-out one */
function ran(t, state = "done") {
  const p = fixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  if (state === "timeout") saveJob(p, { state: "red", reason: "timed out after 45 minutes" });
  return p;
}
/** two live holders of both default heavy slots in the project's private locks folder: a job needing a slot would wait */
function fullSlots(t) {
  for (const [n, story] of [[1, 11], [2, 12]]) {
    const child = idle(t);
    fs.mkdirSync(process.env.TRICKSTER_LOCKS_DIR, { recursive: true });
    fs.writeFileSync(path.join(process.env.TRICKSTER_LOCKS_DIR, `heavy-${n}.json`), JSON.stringify({ pid: child.pid, job: "codex-run", story, startedAt: "2026-12-02T10:00:00.000Z" }));
  }
}

test("collect --partial on a timed-out job makes one wip commit with its changes, closes the job and runs no tests", { timeout: 120000 }, (t) => {
  const p = ran(t, "timeout");
  fullSlots(t); // a call that took a slot would wait for them
  const source = p.git("rev-parse", "feature/a-1-value");
  const done = p.run(["collect", "1", "--partial", "--yes"], 30000);
  assert.equal(done.status, 0, done.stderr);
  const job = jobOf(p);
  assert.deepEqual(subjects(job), ["wip: #1 Codex run 1"]);
  assert.equal(gitIn(job.worktree, "show", "HEAD:value.js"), "module.exports = 42;\n", "the job's changes are in the commit");
  assert.equal(gitIn(job.worktree, "status", "--porcelain").trim(), "");
  assert.equal(job.state, "collected");
  assert.equal(fs.existsSync(path.join(p.trust, "checks.json")), false, "no final tests ran, so no green was saved");
  assert.equal(p.git("rev-parse", "feature/a-1-value"), source, "the source branch is untouched");
});

test("collect --yes --partial on a done job counts the earlier wip commits of the branch: run 2", { timeout: 120000 }, (t) => {
  const p = fixture(t, true, "dirty");
  put(p.main, "notes.txt", "earlier partial\n");
  p.git("add", "-A"); p.git("commit", "-qm", "wip: #1 Codex run 1");
  p.git("branch", "-f", "feature/a-1-value", "HEAD");
  assert.equal(p.run(["run", "1"]).status, 0);
  const done = p.run(["collect", "1", "--yes", "--partial"], 30000);
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual(subjects(jobOf(p)), ["wip: #1 Codex run 2"]);
});

test("collect --partial in a strict project commits chore: wip and counts an earlier chore: wip run (#1307)", { timeout: 120000 }, (t) => {
  const p = fixture(t, true, "dirty");
  put(p.main, "notes.txt", "earlier partial\n");
  p.git("add", "-A"); p.git("commit", "-qm", "chore: wip: #1 Codex run 1\n\nwip: #1 Codex run 1");
  p.git("branch", "-f", "feature/a-1-value", "HEAD");
  assert.equal(p.run(["run", "1"]).status, 0);
  commitHook(p.main);
  const done = p.run(["collect", "1", "--yes", "--partial"], 30000);
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual(subjects(jobOf(p)), ["chore: wip: #1 Codex run 2"]);
});

test("collect --partial on a job whose runner is alive is refused and changes nothing", { timeout: 120000 }, (t) => {
  const p = ran(t);
  saveJob(p, { state: "running", runnerPid: idle(t).pid });
  const before = gitIn(jobOf(p).worktree, "status", "--porcelain");
  const refused = p.run(["collect", "1", "--partial", "--yes"], 30000);
  assert.equal(refused.status, 1, refused.stdout);
  assert.match(refused.stderr, LIVE);
  assert.doesNotMatch(refused.stderr, /usage/i, "a refusal for the live runner, not an unknown option");
  assert.deepEqual(subjects(jobOf(p)), []);
  assert.equal(gitIn(jobOf(p).worktree, "status", "--porcelain"), before);
  assert.equal(jobOf(p).state, "running");
});

test("discard on a job whose runner is alive is refused and changes nothing", { timeout: 120000 }, (t) => {
  const p = ran(t);
  saveJob(p, { state: "running", runnerPid: idle(t).pid });
  const refused = p.run(["discard", "1", "--yes"], 30000);
  assert.equal(refused.status, 1, refused.stdout);
  assert.match(refused.stderr, LIVE);
  assert.doesNotMatch(refused.stderr, /usage/i, "a refusal for the live runner, not an unknown command");
  assert.equal(jobOf(p).state, "running");
  assert.ok(fs.existsSync(jobOf(p).worktree), "the clone stays where it is");
});

for (const state of ["red", "done"]) {
  test(`discard on a ${state} job applies nothing, sets its clone and report aside and leaves the branch untouched`, { timeout: 120000 }, (t) => {
    const p = ran(t, state === "red" ? "timeout" : "done");
    const job = jobOf(p);
    const source = p.git("rev-parse", "feature/a-1-value");
    const done = p.run(["discard", "1", "--yes"], 30000);
    assert.equal(done.status, 0, done.stderr);
    assert.equal(p.git("rev-parse", "feature/a-1-value"), source, "the story branch is untouched");
    assert.equal(fs.existsSync(path.join(p.store.dir, "codex/1.json")), false, "the job is closed: no open record");
    const dir = path.join(p.store.dir, "codex");
    const kept = fs.readdirSync(dir).filter((name) => /^1-replaced-.*\.json$/.test(name));
    assert.equal(kept.length, 1, "its record kept aside");
    assert.ok(fs.readdirSync(path.dirname(job.worktree)).some((name) => name.startsWith(path.basename(job.worktree)) && name.includes("-replaced-")), "its clone kept aside");
    assert.ok(fs.readdirSync(dir).some((name) => /^1-report-replaced-.*\.md$/.test(name)), "its report kept aside");
    const aside = fs.readdirSync(path.dirname(job.worktree)).find((name) => name.startsWith(path.basename(job.worktree)) && name.includes("-replaced-"));
    assert.equal(gitIn(path.join(path.dirname(job.worktree), aside), "rev-parse", "HEAD").trim(), job.base, "nothing was applied");
  });
}

// #1283: the printed paths are where things are now
test("discard prints where the job clone and report are now", { timeout: 120000 }, (t) => {
  const p = ran(t), { worktree } = jobOf(p);
  const run = p.run(["discard", "1", "--yes"], 30000);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const moved = (dir, start) => path.join(dir, fs.readdirSync(dir).find((name) => name.startsWith(start)));
  const clone = moved(path.dirname(worktree), `${path.basename(worktree)}-replaced-`);
  assert.ok(fs.existsSync(path.join(clone, "value.js")));
  assert.ok(run.stdout.includes(clone), `names the clone ${clone}: ${run.stdout}`);
  assert.ok(run.stdout.includes(moved(path.join(p.store.dir, "codex"), "1-report-replaced-")), `names the report: ${run.stdout}`);
});

// what is gone is not named
for (const gone of ["report", "clone"]) {
  test(`discard of a red job whose ${gone} is gone prints only what exists`, { timeout: 120000 }, (t) => {
    const p = ran(t, "timeout");
    const { worktree, report } = jobOf(p);
    fs.rmSync(gone === "report" ? report : worktree, { recursive: true, force: true });
    const done = p.run(["discard", "1", "--yes"], 30000);
    assert.equal(done.status, 0, done.stderr);
    const [dir, start] = gone === "report" ? [path.dirname(worktree), `${path.basename(worktree)}-replaced-`] : [path.dirname(report), "1-report-replaced-"];
    const kept = path.join(dir, fs.readdirSync(dir).find((name) => name.startsWith(start)));
    assert.ok(done.stdout.includes(kept), `names ${kept}: ${done.stdout}`);
    assert.ok(!done.stdout.includes(gone === "report" ? "1-report" : path.basename(worktree)), `names no ${gone}: ${done.stdout}`);
  });
}

/** the branch history of a three-deep Tests first: Tests first, then two wip commits; Codex then changes only value.js */
function deep(t, subjectsAfter = ["wip: #1 Codex run 1", "wip: #1 Codex run 2"]) {
  const p = fixture(t, true, "dirty");
  put(p.bin, "codex", `#!/usr/bin/env node\nconst fs = require('node:fs');\nconst args = process.argv.slice(2);\nprocess.stdin.resume();\nprocess.stdin.on('end', () => {\n fs.writeFileSync('value.js', 'module.exports = 42;\\n');\n fs.writeFileSync(args[args.indexOf('-o') + 1], 'DONE 1/1');\n});\n`);
  put(p.main, "test/value.test.js", "require('node:assert/strict').equal(require('../value'), 42);\n");
  p.git("add", "-A"); p.git("commit", "-qm", "Tests first: #1 Value");
  const tests = p.git("rev-parse", "HEAD").trim();
  subjectsAfter.forEach((subject, at) => { put(p.main, "notes.txt", `partial ${at}\n`); p.git("add", "-A"); p.git("commit", "-qm", subject); });
  p.git("branch", "-f", "feature/a-1-value", "HEAD");
  p.store.record({ story: 1, kind: "tests-written", data: { branch: "feature/a-1-value", commit: tests, failing: 1 } });
  return p;
}

test("collect finds a Tests first commit three commits deep (two wip commits above it) and collects", { timeout: 180000 }, (t) => {
  const p = deep(t);
  assert.equal(p.run(["run", "1"]).status, 0);
  const done = p.run(["collect", "1", "--yes"]);
  assert.equal(done.status, 0, done.stderr);
  assert.equal(jobOf(p).state, "collected");
});

test("collect never counts a wip commit as the Tests first commit (guard: it still refuses)", { timeout: 180000 }, (t) => {
  const p = fixture(t, true, "dirty");
  put(p.main, "notes.txt", "partial\n");
  p.git("add", "-A"); p.git("commit", "-qm", "wip: #1 Codex run 1");
  p.git("branch", "-f", "feature/a-1-value", "HEAD");
  p.store.record({ story: 1, kind: "tests-written", data: { branch: "feature/a-1-value", commit: p.git("rev-parse", "HEAD").trim(), failing: 1 } });
  put(p.bin, "codex", "#!/usr/bin/env node\nconst fs = require('node:fs');\nconst args = process.argv.slice(2);\nprocess.stdin.resume();\nprocess.stdin.on('end', () => { fs.writeFileSync(args[args.indexOf('-o') + 1], 'DONE 1/1'); });\n");
  assert.equal(p.run(["run", "1"]).status, 0);
  assert.match(p.run(["collect", "1", "--yes"]).stderr, /Tests first/);
});

// collect warns and needs --yes (or a typed yes in a terminal); a lone --partial and a lone discard are refused the same way
for (const [name, args] of [["collect --partial", ["collect", "1", "--partial"]], ["discard", ["discard", "1"]]]) {
  test(`${name} without --yes is refused outside a terminal and changes nothing`, { timeout: 120000 }, (t) => {
    const p = ran(t, "timeout");
    const job = jobOf(p);
    const refused = p.run(args, 30000);
    assert.equal(refused.status, 1, refused.stdout);
    assert.match(refused.stderr, /--yes/);
    assert.doesNotMatch(refused.stderr, /unknown|usage/i, "refused for the missing --yes, not an unknown option");
    assert.equal(jobOf(p).state, "red");
    assert.deepEqual(subjects(job), []);
    assert.ok(fs.existsSync(job.worktree), "the clone stays");
  });
}
