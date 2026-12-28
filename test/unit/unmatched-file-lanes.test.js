// #1456: on GitHub (--no-post) one changed file that no lane lists runs every lane; a matched file must not hide it.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { fixture, seed, check, count, put } = require("../helpers/lanes");
const { gitIn, ROOT } = require("../helpers/project");
const { checkPlan, allLanes, fullOnly } = require("../../scripts/lanes/plan");

delete process.env.GITHUB_EVENT_NAME; // the children see this PC, also when the file runs on GitHub
const config = { lanes: ["A", "B"].map((name) => ({ name, command: name, files: [`${name}/**`] })), fallbackLane: "B" };
const names = (plan) => plan.lanes.map((lane) => lane.name);
const ci = (files, opts) => names(checkPlan(config, files, { noPost: true, ...opts }));

test("a matched file beside one that no lane lists runs every lane", () => {
  assert.deepEqual(ci(["A/x.js", "src/y.js"]), ["A", "B"]);
});

test("only matched files run only their lanes", () => {
  assert.deepEqual(ci(["A/x.js"]), ["A"]);
});

test("a local run without --no-post keeps the fallback lane for the unlisted file", () => {
  assert.deepEqual(names(checkPlan(config, ["A/x.js", "src/y.js"], {})), ["A", "B"]);
  assert.deepEqual(names(checkPlan({ ...config, fallbackLane: "A" }, ["A/x.js", "src/y.js"], {})), ["A"]);
});

test("a version-only package.json and plugin.json add no lane; another edit of them runs every lane", { timeout: 240000 }, (t) => {
  const p = fixture(t);
  seed(p);
  const commit = (files) => {
    for (const [file, text] of Object.entries(files)) put(p.wt, file, text);
    gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change");
  };
  const manifests = (version, extra = {}) => Object.fromEntries(["package.json", ".claude-plugin/plugin.json"]
    .map((file) => [file, `${JSON.stringify({ name: "shop", version, ...extra })}\n`]));
  commit(manifests("1.0.0"));
  p.git("merge", "-q", "--ff-only", "feature/x"); // the manifests are on the base
  commit({ ...manifests("1.0.1"), "A/input.txt": "two" });
  const plan = () => { const run = check(p, ["--plan"]); assert.equal(run.status, 0, run.stdout + run.stderr); return run.stdout; };
  assert.match(plan(), /^lanes=\["A"\]$/m);
  const run = check(p, ["--no-post"]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.deepEqual([count(p, "A"), count(p, "B")], [1, 0]);
  commit(manifests("1.0.1", { private: true }));
  assert.match(plan(), /^lanes=\["A","B"\]$/m);
});

test("on this repository the changed files of PR 758 plan every lane", () => {
  const repo = require(path.join(ROOT, "trickster.config.json"));
  const files = [".claude-plugin/plugin.json", "docs/changes/a-1199-agent-watch.md", "docs/specs/agent-watch.md", "package.json",
    "scripts/hooks/agent-slots.js", "scripts/hooks/agents-status-lib.js", "scripts/story/agent-pulse.js", "test/story/agent-pulse.test.js"];
  const plan = checkPlan(repo, files, { noPost: true, baseConfig: repo, versionOnly: (file) => file.endsWith(".json") });
  const out = fullOnly(repo, repo);
  assert.deepEqual(names(plan), allLanes(repo).map((lane) => lane.name).filter((name) => !out.has(name)));
});
