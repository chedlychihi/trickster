// Fixtures of the measured test groups (#1269, docs/specs/even-test-groups.md): a project whose lanes are folders of
// marker tests, on the GitHub route, and the job times a fake gh (fake-gh-times.js) keeps for it. Real `check --plan`.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, check, put } = require("./lanes");
const { minimalConfig, gitIn, templateSet } = require("./project");
const { NAMES } = require("./ci-clock");

const HEAD = `"${process.execPath}" --test --test-timeout=60000`;
const tpls = templateSet();
const dispose = () => { try { tpls.check(); } finally { tpls.dispose(); } };
const letter = (at) => `f${String(at + 1).padStart(2, "0")}`;

/** A project with one glob lane per group: { <name>: <files> } or { <name>: { files, parts } }. `p.configure(ci)` writes the
 * config with `ci` added to the standard profile's; the base (main) holds it unless `onBase` is false */
function grouped(t, groups, ci) {
  const p = fixture(t, { template: tpls, prGate: { ci: "github", requiredChecks: NAMES } });
  const wanted = Object.entries(groups).map(([name, value]) => [name, typeof value === "number" ? { files: value } : value]);
  for (const [name, { files }] of wanted) {
    for (let at = 0; at < files; at += 1) put(p.wt, `test/${name}/${letter(at)}.test.js`, `require('node:fs').appendFileSync('.ran-${name}-${letter(at)}', 'x');\nrequire('node:test')('ok', () => {});\n`);
  }
  const lanes = wanted.map(([name, { parts }]) => ({ name, command: HEAD, testGlob: `test/${name}/*.test.js`, files: [`test/${name}/**`], cache: true, ...(parts && { parts }) }));
  p.configure = (own, onBase = true) => {
    const prGate = { ...p.config.prGate, ...(own && { profiles: { standard: { ci: own } } }) };
    put(p.wt, "trickster.config.json", minimalConfig({ ...p.config, prGate, lanes, fallbackLane: lanes[0].name }));
    put(p.wt, ".gitignore", ".trickster/\n.trickster-count-*\n.ran-*\n");
    gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "groups");
    if (onBase) p.git("reset", "-q", "--hard", "feature/x");
  };
  p.configure(ci);
  return p;
}

const EPOCH = Date.UTC(2026, 11, 20);
const stamp = (seconds) => new Date(EPOCH + seconds * 1000).toISOString();
let ids = 1000;

/** One run of the workflow. `linux`/`windows`: { "<job's lane name>": <seconds of its test step>, or [seconds, "failure"] } */
function run({ id = ids += 1, event = "push", branch = "main", linux = {}, windows = {} } = {}) {
  const jobs = [];
  for (const [system, lanes] of [["ubuntu", linux], ["windows", windows]]) {
    for (const [name, value] of Object.entries(lanes)) {
      const [seconds, conclusion = "success"] = [].concat(value);
      const step = (label, number, from, to, result) => ({ name: label, number, from: stamp(from), to: stamp(to), conclusion: result });
      // setup takes 60 s before the tests: only the step `Check one lane` counts
      jobs.push({ id: id * 100 + jobs.length, name: `lane ${name} (${system}-latest)`, conclusion, from: stamp(0), to: stamp(seconds + 70),
        steps: [step("Set up job", 1, 0, 60, "success"), step("Check one lane", 2, 60, 60 + seconds, conclusion), step("Complete job", 3, 60 + seconds, 70 + seconds, "success")] });
    }
  }
  const plan = { id: id * 100 + 99, name: "plan", conclusion: "success", from: stamp(0), to: stamp(30), steps: [] };
  return { id, event, branch, sha: String(id).padStart(40, "a"), at: stamp(id), jobs: [plan, ...jobs], conclusion: jobs.every((one) => one.conclusion === "success") ? "success" : "failure" };
}

/** `check --plan --all` as the workflow's plan job: { names, err, calls }. `runs` newest first */
function planned(p, runs = [], { event = "push", mode = "", env = {}, all = true } = {}) {
  const file = path.join(p.dir, "times é.json");
  fs.rmSync(`${file}.calls`, { force: true });
  fs.writeFileSync(file, JSON.stringify({ mode, runs }));
  const done = check(p, all ? ["--plan", "--all"] : ["--plan"], { env: { ...process.env, TRICKSTER_GH: path.join(__dirname, "fake-gh-times.js"), FAKE_TIMES: file,
    GH_TOKEN: "fake", GITHUB_TOKEN: "", GITHUB_EVENT_NAME: event, GITHUB_REPOSITORY: "acme/shop",
    GITHUB_WORKFLOW_REF: "acme/shop/.github/workflows/trickster-ci.yml@refs/heads/main", TRICKSTER_PR: "", TRICKSTER_PR_DRAFT: "false",
    TRICKSTER_SERIAL: "", TRICKSTER_CI_SYSTEMS: "", ...env } });
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  const lanes = /^lanes=(.*)$/m.exec(done.stdout);
  assert.ok(lanes, done.stdout);
  assert.deepEqual(done.stdout.trim().split("\n").map((line) => line.split("=")[0]), ["lanes", "systems"], "stdout is $GITHUB_OUTPUT: nothing else");
  return { names: JSON.parse(lanes[1]), err: done.stderr.replace(/\r\n/g, "\n"),
    calls: fs.existsSync(`${file}.calls`) ? fs.readFileSync(`${file}.calls`, "utf8").trim().split("\n") : [] };
}

/** `T` in n parts; 1: its plain name */
const parts = (name, n) => (n === 1 ? [name] : Array.from({ length: n }, (_, at) => `${name}.${at + 1}of${n}`));

module.exports = { grouped, planned, run, parts, dispose };
