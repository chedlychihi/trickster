// The not-required trickster-ci run gives a result (docs/specs/windows-run-result.md, #699, values 5 to 7): `ship` and
// `merge <pr>` print it and go on. Fake gh (test/helpers/fake-gh-runs.js), the github route of test/helpers/ci-hosted.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { put } = require("../helpers/ship");
const { NAMES, run } = require("../helpers/ci-clock");
const { GITHUB, hosted, merged } = require("../helpers/ci-hosted");

const [LINUX, WINDOWS] = NAMES;
const slow = { timeout: 240000 };
const link = (id, job) => `https://github.com/acme/shop/actions/runs/${id}/job/${job}`;
const OLDER = "c".repeat(40);

/** one run of the workflow as gh knows it; `windows`: the job's conclusion (null while it runs) */
function workflowRun(id, headSha, windows, { took = 5, message, conclusion = windows } = {}) {
  const status = windows ? "completed" : "in_progress";
  const job = (jobId, name, result) => ({ databaseId: jobId, name, status, conclusion: result || "", url: link(id, jobId),
    startedAt: "2026-01-01T10:00:00Z", completedAt: result ? new Date(Date.parse("2026-01-01T10:00:00Z") + took * 60000).toISOString() : "0001-01-01T00:00:00Z",
    annotations: message && name === WINDOWS ? [{ annotation_level: "failure", message }] : [] });
  return { databaseId: id, headSha, status, conclusion: conclusion || "", url: `https://github.com/acme/shop/actions/runs/${id}`, workflowName: "trickster-ci",
    event: "pull_request", jobs: [job(id * 10, WINDOWS, windows), job(id * 10 + 1, LINUX, status === "completed" ? "success" : null)] };
}

/** a PR whose required Ubuntu run is green and whose Windows run (#7) is in `bucket` (none: no entry); `older`: more runs */
function project(t, bucket, { job, older = [], required = LINUX, checks } = {}) {
  const entry = bucket ? [run(WINDOWS, bucket, { link: link(7, 70) })] : [];
  const p = hosted(t, { prGate: { ...GITHUB, requiredChecks: [required] }, checks: checks || [run(LINUX), ...entry] });
  const concluded = { pass: "success", fail: "failure", cancel: "cancelled" }[bucket] || null;
  put(p.dir, "github.json.runs", JSON.stringify([...(bucket ? [workflowRun(7, p.sha, concluded, job)] : []), ...older]));
  return p;
}

/** the lines of the output that are not the PR's check list, which already names every check and its bucket */
const lines = (said) => said.split(/\r?\n/).filter((line) => !/^PR check /.test(line));
const resultLine = (said, system, word) => lines(said).some((line) => new RegExp(system, "i").test(line) && new RegExp(`\\b${word}`, "i").test(line));
function printed(p, result, word, system = "windows") {
  merged(p, result); // value 7: never blocks
  assert.ok(resultLine(p.say(result), system, word), `no "${system} ... ${word}" line:\n${p.say(result)}`);
}

test("merge prints green for a passed not-required run, none for the required one", slow, (t) => {
  const p = project(t, "pass");
  const result = p.merge();
  printed(p, result, "green\\b");
  assert.ok(!resultLine(p.say(result), "ubuntu|linux", "green\\b"), p.say(result));
});

test("merge prints red for a failed not-required run and merges", slow, (t) => {
  const p = project(t, "fail");
  printed(p, p.merge(), "red\\b");
});

test("merge prints the result of whichever system is not required", slow, (t) => {
  const p = project(t, "pass", { required: WINDOWS, checks: [run(LINUX, "fail"), run(WINDOWS)] });
  printed(p, p.merge(), "red\\b", "ubuntu|linux");
});

test("merge prints cut for a run cancelled at the time limit", slow, (t) => {
  const p = project(t, "cancel", { job: { took: 60, message: "The job running on runner GitHub Actions 3 has exceeded the maximum execution time of 60 minutes." } });
  const result = p.merge();
  printed(p, result, "cut\\b");
  assert.ok(!/reason unknown/i.test(p.say(result)), p.say(result));
});

test("merge prints cut (reason unknown) for a run cancelled for another reason", slow, (t) => {
  const p = project(t, "cancel", { job: { took: 2, message: "The operation was canceled." } });
  printed(p, p.merge(), "cut \\(reason unknown\\)");
});

test("merge prints cut (reason unknown) when the cancel cannot be read", slow, (t) => {
  const p = project(t, "cancel", { job: { took: 60 } });
  printed(p, p.merge({ FAKE_GH_RUNS_DOWN: "1" }), "cut \\(reason unknown\\)");
});

test("merge prints missing and the system's last finished result, with its commit and link", slow, (t) => {
  // #5 passed on Linux but not on Windows before #3; #5's overall result is a failure, its Windows job is green
  const older = [workflowRun(5, OLDER, "success", { conclusion: "failure" }), workflowRun(3, "d".repeat(40), "failure")];
  const p = project(t, "pending", { older });
  const result = p.merge();
  printed(p, result, "missing\\b");
  const said = p.say(result);
  const last = lines(said).filter((line) => line.includes(OLDER.slice(0, 7)));
  assert.equal(last.length > 0 && /\bgreen\b/i.test(last[0]) && last[0].includes("https://github.com/acme/shop/actions/runs/5"), true, said);
  assert.ok(lines(said).filter((line) => /windows/i.test(line) && /\bgreen\b/i.test(line)).every((line) => line.includes(OLDER.slice(0, 7))), "another head's green is never this head's");
  const listed = p.calls().filter((args) => args[0] === "run" && args[1] === "list");
  assert.ok(listed.length > 0 && listed.every((args) => args.join(" ").includes("trickster-ci")), JSON.stringify(listed));
});

test("merge prints 'not run on pull requests' for a head with no Windows run at all (#865)", slow, (t) => {
  const p = project(t, null, { older: [workflowRun(5, OLDER, "failure")] });
  const result = p.merge();
  printed(p, result, "not run on pull requests\\b");
  assert.ok(!resultLine(p.say(result), "windows", "missing\\b"), p.say(result));
  assert.ok(lines(p.say(result)).some((line) => line.includes(OLDER.slice(0, 7)) && /\bred\b/i.test(line)), p.say(result));
});

test("merge says why the last finished result was not read and goes on", slow, (t) => {
  const p = project(t, "pending");
  const result = p.merge({ FAKE_GH_RUNS_DOWN: "1" });
  printed(p, result, "missing\\b");
  assert.match(p.say(result), /not read \([^)]*502[^)]*\)/);
});

test("ship prints the not-required run's result", slow, (t) => {
  const p = project(t, "fail");
  const result = p.run("ship", p.args);
  assert.equal(result.status, 0, p.say(result));
  assert.ok(resultLine(p.say(result), "windows", "red\\b"), p.say(result));
});
