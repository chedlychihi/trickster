// #973 part A (docs/specs/faster-changes.md, value 2): a version-only commit on a green parent plans no lane, only on the base
// the parent's own plan job recorded in its `base <ref> <sha>` step. Real `check --plan`, a real merge commit, a fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parallel } = require("../helpers/parallel-builds");
const { put, read } = require("../helpers/lanes");
const { gitIn, templateSet } = require("../helpers/project");
const { NAMES } = require("../helpers/ci-clock");

const templates = templateSet();
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });

// --- value 2: the version commit ---------------------------------------------------------------------------------------

const RUNS_LANES = /"A"|_all/;

/** an open PR: a commit on A (green parent) and on it `files` as the head, subject "Version 1.0.1"; `jobs`: the parent's run */
function versioned(t, { files = { "package.json": { name: "shop", version: "1.0.1" }, ".claude-plugin/plugin.json": { name: "shop", version: "1.0.1" } }, jobs = NAMES.map((name) => [name, "success"]), parentText = "story work é\n" } = {}) {
  const p = parallel(t, { template: templates, prGate: { ci: "github", requiredChecks: NAMES } });
  const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
  p.land({ "package.json": json({ name: "shop", version: "1.0.0" }), ".claude-plugin/plugin.json": json({ name: "shop", version: "1.0.0" }) });
  p.git("merge", "-q", "--ff-only", "landing");
  gitIn(p.wt, "merge", "-q", "--ff-only", "landing");
  const parent = p.commit("A/input.txt", parentText);
  for (const [file, value] of Object.entries(files)) put(p.wt, file, typeof value === "string" ? value : json(value));
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "Version 1.0.1");
  const head = gitIn(p.wt, "rev-parse", "HEAD").trim(), base = p.git("rev-parse", "origin/main").trim();
  if (jobs) put(p.dir, "github.json.runs", JSON.stringify([{ databaseId: 1, headSha: parent, status: "completed", conclusion: jobs.every(([, result]) => result === "success") ? "success" : "failure",
    event: "pull_request", workflowName: "trickster-ci", url: "https://github.com/acme/shop/actions/runs/1", updatedAt: "2026-12-16T10:00:00Z",
    path: ".github/workflows/trickster-ci.yml", pull_requests: [{ number: 1, head: { sha: parent }, base: { ref: "main", sha: base } }],
    jobs: [{ databaseId: 9, name: "plan", status: "completed", conclusion: "success", steps: [{ name: `base main ${base}`, status: "completed", conclusion: "success" }] },
      ...jobs.map(([name, conclusion], at) => ({ databaseId: at + 1, name, status: "completed", conclusion }))] }]));
  /** what Actions checks out: the PR's merge commit, its first parent the base it tests */
  p.checkout = (tip) => {
    gitIn(p.wt, "checkout", "-q", "--detach", gitIn(p.wt, "commit-tree", `${head}^{tree}`, "-p", tip, "-p", head, "-m", "Merge").trim());
    put(p.dir, "event.json", JSON.stringify({ pull_request: { number: 1, draft: false, head: { sha: head }, base: { ref: "main", sha: tip } } }));
  };
  p.checkout(base);
  p.env = { ...p.env, GITHUB_EVENT_NAME: "pull_request", GITHUB_REPOSITORY: "acme/shop", GITHUB_EVENT_PATH: path.join(p.dir, "event.json"), GITHUB_WORKFLOW_REF: "acme/shop/.github/workflows/trickster-ci.yml@refs/pull/1/merge", TRICKSTER_PR_DRAFT: "false", TRICKSTER_SERIAL: "", TRICKSTER_CI_SYSTEMS: "" };
  p.lanes = () => {
    const done = p.run("check", ["--plan"]);
    assert.equal(done.status, 0, p.say(done));
    return /^lanes=(.*)$/m.exec(done.stdout)[1];
  };
  return p;
}

const plan = (run) => run.jobs[0];
for (const [why, edit] of [
  ["another base commit", (run) => { plan(run).steps[0].name = `base main ${"b".repeat(40)}`; }],
  ["another base branch", (run) => { plan(run).steps[0].name = plan(run).steps[0].name.replace("base main", "base other"); }],
  ["a short base sha", (run) => { plan(run).steps[0].name = plan(run).steps[0].name.slice(0, -30); }],
  ["a workflow without the base step", (run) => { plan(run).steps = []; }],
  ["a skipped base step", (run) => { plan(run).steps[0].conclusion = "skipped"; }],
  ["a failed plan job", (run) => { plan(run).conclusion = "failure"; }],
  ["another workflow with the same check names", (run) => { run.path = ".github/workflows/other.yml"; }],
  ["a push run", (run) => { run.event = "push"; }],
]) test(`the parent's green from ${why} runs the lanes`, { timeout: 180000 }, (t) => {
  const p = versioned(t), file = path.join(p.dir, "github.json.runs"), runs = read(file);
  edit(runs[0]); put(p.dir, "github.json.runs", JSON.stringify(runs));
  assert.match(p.lanes(), RUNS_LANES);
});

test("main moved after the parent run, while the API shows the new base: the lanes run", { timeout: 180000 }, (t) => {
  const p = versioned(t), file = path.join(p.dir, "github.json.runs"), runs = read(file);
  p.land({ "C/moved.txt": "moved\n" });
  const moved = p.git("rev-parse", "origin/main").trim();
  runs[0].pull_requests[0].base.sha = moved; // GitHub reads a run's pull request live
  put(p.dir, "github.json.runs", JSON.stringify(runs));
  p.checkout(moved);
  assert.match(p.lanes(), RUNS_LANES);
});

test("a Version commit still runs cheap gates over its branch", { timeout: 180000 }, (t) => {
  const p = versioned(t, { parentText: `token = "${"ghp_" + "a".repeat(30)}"\n` });
  const done = p.run("check", ["--plan"]);
  assert.equal(done.status, 1, p.say(done));
  assert.doesNotMatch(done.stdout, /^lanes=/m);
  assert.match(p.say(done), /secret|token/i);
});

test("a version-only commit on a green parent plans no lane", { timeout: 180000 }, (t) => {
  assert.doesNotMatch(versioned(t).lanes(), /"A"|"B"|_all/);
});

for (const [why, options, env] of [
  ["a code change beside the version under the subject Version", { files: { "package.json": { name: "shop", version: "1.0.1" }, "A/extra.txt": "new code\n" } }],
  ["another field of a version file changed", { files: { "package.json": { name: "shop", version: "1.0.1", scripts: { test: "x" } } } }],
  ["the parent's check red on one required system", { jobs: [[NAMES[0], "success"], [NAMES[1], "failure"]] }],
  ["the parent's check missing one required system", { jobs: [[NAMES[0], "success"]] }],
  ["no run of the parent at all", { jobs: null }],
  ["GitHub's answer unreadable", {}, { FAKE_GH_RUNS_DOWN: "1" }],
  ["a draft PR", {}, { TRICKSTER_PR_DRAFT: "true" }],
]) {
  test(`the lanes run with ${why} (guard)`, { timeout: 180000 }, (t) => {
    const p = versioned(t, options);
    Object.assign(p.env, env);
    assert.match(p.lanes(), RUNS_LANES);
  });
}
