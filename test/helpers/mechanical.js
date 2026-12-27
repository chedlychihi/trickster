// The fixture of story #996's journeys (docs/specs/mechanical-check.md, Test plan): a shipping project whose four source tests are
// stubs. Choices of these tests (the spec leaves them open): each source test exports `mechanical(root, files)` returning
// [{ file, problem, fix }] (files: the changed files, relative with /); the step requires them from the project's root. A stub logs
// its call to `.mech-calls` and is red while `RED-<name>` exists (both git-ignored, so the tree stays clean).
const fs = require("node:fs");
const path = require("node:path");
const { parallel, put } = require("./parallel-builds");
const { gitIn } = require("./project");
const { NAMES } = require("./ci-clock");

const SOURCES = { docs: "test/docs/phase4b-docs.test.js", lane: "test/unit/lane-guard.test.js", budget: "test/unit/fixture-budget.test.js", refusal: "test/unit/hook-refusal-texts.test.js" };
const ARGS = ["--no-post", "--story", "1"];

const stub = (name) => `const fs = require("node:fs"), path = require("node:path");
module.exports = { mechanical: (root, files) => {
  fs.appendFileSync(path.join(root, ".mech-calls"), JSON.stringify({ check: ${JSON.stringify(name)}, files }) + "\\n");
  return fs.existsSync(path.join(root, "RED-${name}")) ? [{ file: "x-${name}", problem: "stub problem ${name}", fix: "stub-fix-${name}.js: entry ${name}" }] : [];
} };
`;

/** story #1 on feature/x; the four stubs (unless stubs: false) landed on main and in the worktree; p.check(args), p.mech(), p.red(name) */
function mechanical(t, templates, { stubs = true, builderCheck = "touched", sources = {} } = {}) {
  const p = parallel(t, { template: templates, prGate: { ci: "github", requiredChecks: NAMES }, work: { profiles: { normal: { builderCheck, builderCheckOn: "pc" } } } });
  p.story({ files: ["B/only.txt"], branch: "feature/x", tree: false });
  const files = { ".gitignore": ".trickster/\n.trickster-count-*\n.mech-calls\nRED-*\n" };
  if (stubs) for (const [name, file] of Object.entries(SOURCES)) files[file] = sources[name] ?? stub(name); // sources: { name: text } replaces one stub
  p.land(files);
  p.git("merge", "-q", "--ff-only", "landing");
  gitIn(p.wt, "merge", "-q", "--ff-only", "landing");
  p.env = { ...p.env, TRICKSTER_AGENT: "", CLAUDECODE: "", CLAUDE_PROJECT_DIR: p.main };
  p.check = (args = ARGS) => { const run = p.run("check", args); return { status: run.status, out: p.say(run) }; };
  const log = path.join(p.wt, ".mech-calls");
  p.log = log;
  p.mech = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").map(JSON.parse) : []);
  p.red = (...names) => names.forEach((name) => put(path.join(p.wt, `RED-${name}`), "red\n"));
  return p;
}

const rows = (p) => (fs.existsSync(path.join(p.state, "runs.jsonl")) ? fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").trim().split("\n").map(JSON.parse) : []).filter((row) => row.kind === "check");
const greenAtHead = (p) => rows(p).some((row) => row.status === "green" && String(row.story) === "1" && row.sha === gitIn(p.wt, "rev-parse", "HEAD").trim());
const lanesRun = (p) => ["A", "B"].filter((name) => {
  const file = path.join(p.wt, `.trickster-count-${name}`);
  return fs.existsSync(file);
});

module.exports = { mechanical, SOURCES, ARGS, rows, greenAtHead, lanesRun };
