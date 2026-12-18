// Lanes as parallel CI jobs (docs/specs/parallel-ci-jobs.md, #705), Test plan 1 to 4: the setting, the check kinds of the
// lane jobs, the merge wait for a result job that is not reported yet, and the fail-closed verdict of a result job.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { validateConfig, withDefaults } = require("../../scripts/lib/config");
const { kindOf } = require("../../scripts/lib/config-ci");
const { ROOT } = require("../helpers/project");
const { faked, NAMES: [LINUX, WINDOWS], REPO, LINK, run, both, literal } = require("../helpers/ci-faked");

const errorsOf = (prGate) => validateConfig({ trickster: "1.0.0", prGate }).join("\n");

test("config: profile ci.parallel defaults to false for quick and true for standard and strict; boolean only", { timeout: 20000 }, () => {
  const { profiles } = withDefaults({ trickster: "1.0.0" }).prGate;
  assert.deepEqual([profiles.quick.ci.parallel, profiles.standard.ci.parallel, profiles.strict.ci.parallel], [false, true, true]);
  for (const parallel of [true, false]) assert.equal(errorsOf({ profiles: { standard: { ci: { parallel } } } }), "", String(parallel));
  for (const parallel of ["yes", 1, null]) assert.match(errorsOf({ profiles: { standard: { ci: { parallel } } } }), /prGate\.profiles\.standard\.ci\.parallel/, String(parallel));
});

const lane = (name, system, extra = {}) => run(`lane ${name} (${system})`, "fail", extra);

test("kindOf: a lane job of a system outside requiredChecks is non-required", { timeout: 20000 }, () => {
  assert.equal(kindOf(lane("unit", "windows-latest"), [LINUX], REPO), "non-required");
  assert.equal(kindOf(lane("a.b_c-1", "windows-latest"), [LINUX], REPO), "non-required");
});

test("kindOf: a lane job of a required system, the plan job and look-alikes are other (they block)", { timeout: 20000 }, () => {
  assert.equal(kindOf(lane("unit", "ubuntu-latest"), [LINUX], REPO), "other");
  assert.equal(kindOf(run("plan", "fail"), [LINUX], REPO), "other");
  assert.equal(kindOf(lane("unit", "windows-latest", { workflow: "other" }), [LINUX], REPO), "other", "another workflow");
  assert.equal(kindOf(lane("unit", "windows-latest", { link: "https://github.com/o/other/actions/runs/1" }), [LINUX], REPO), "other", "another repository");
  assert.equal(kindOf(lane("un it", "windows-latest"), [LINUX], REPO), "other", "a name outside the lane form");
  assert.equal(kindOf(lane("unit", "macos-latest"), [LINUX], REPO), "other", "a system outside the two");
});

test("waitChecks: a missing required result job keeps waiting while a lane job is pending", { timeout: 60000 }, async (t) => {
  const f = faked(t, [run(LINUX, "pass"), run("lane unit (windows-latest)", "pending")]);
  f.on = (n) => { if (n === 12) f.checks(both()); }; // 12 waits of 15 s: past the 2 minute refusal
  const result = await f.wait();
  assert.ok(f.at > 2 * 60000, `${f.at} ms`);
  assert.ok(result.checks.every((one) => one.bucket === "pass"));
});

test("waitChecks: a missing required result job with no pending check still refuses after 2 minutes", { timeout: 60000 }, async (t) => {
  const f = faked(t, [run(LINUX, "pass"), run("lane unit (windows-latest)", "pass")]);
  await assert.rejects(f.wait(), literal(`no CI run started for ${WINDOWS}`));
  assert.ok(f.at <= 2 * 60000 + 15000, `${f.at} ms`);
});

/** `trickster ci-verdict` in a folder with spaces and a non-ASCII letter: { status, text } */
function verdict(t, plan, lanes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trk verdict é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* left in temp */ } });
  const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "ci-verdict", "--plan", plan, "--lanes", lanes],
    { cwd: dir, encoding: "utf8", windowsHide: true, timeout: 30000 });
  return { status: done.status, text: `${done.stdout}\n${done.stderr}` };
}

test("ci-verdict: exits 0 only when the plan and the lanes both succeeded", { timeout: 40000 }, (t) => {
  const done = verdict(t, "success", "success");
  assert.equal(done.status, 0, done.text);
});

test("ci-verdict: fails closed on every result but success, naming the job and the result", { timeout: 120000 }, (t) => {
  for (const lanes of ["failure", "cancelled", "skipped", "", "weird"]) {
    const done = verdict(t, "success", lanes);
    assert.equal(done.status, 1, `lanes ${lanes}: ${done.text}`);
    assert.match(done.text, new RegExp(`check red: lanes ${lanes || "\\(empty\\)"}`), `lanes ${lanes}: ${done.text}`);
  }
  const plan = verdict(t, "failure", "skipped");
  assert.equal(plan.status, 1);
  assert.match(plan.text, /check red: plan failure/, "the plan is named first");
});
