// Linux and Windows per check (docs/specs/ci-systems.md, #957), Test plan "Rules": the reader scripts/lib/ci-systems.js,
// the plan's `systems=` line for each event, the workflow text. Commands, ship and merge: test/journeys/ci-systems.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { CLI, storyProject } = require("../helpers/story-mgmt");
const { fixture, check, put } = require("../helpers/lanes");
const { gitIn, ROOT } = require("../helpers/project");

const reader = () => require("../../scripts/lib/ci-systems");
const gate = (ciSystems) => ({ prGate: { requiredChecks: [], ...(ciSystems ? { ciSystems } : {}) } });
const ask = (check, { config = gate(), variable } = {}) => reader().systemsFor({ config, variable, check });

test("defaults equal today: build and pr linux, main and nightly both", () => {
  for (const [check, systems] of [["build", ["linux"]], ["pr", ["linux"]], ["main", ["linux", "windows"]], ["nightly", ["linux", "windows"]]]) {
    const got = ask(check);
    assert.deepEqual(got.systems, systems, check);
    assert.match(got.source, /default/i, check);
  }
});

test("the config beats the default, the variable beats the config, per check", () => {
  const config = gate({ pr: ["linux", "windows"], main: ["windows"] });
  assert.deepEqual(ask("pr", { config }).systems, ["linux", "windows"]);
  assert.match(ask("pr", { config }).source, /config/i);
  assert.deepEqual(ask("build", { config }).systems, ["linux"], "a check the config leaves out keeps its default");
  const variable = JSON.stringify({ pr: ["windows"] });
  const got = ask("pr", { config, variable });
  assert.deepEqual(got.systems, ["windows"]);
  assert.match(got.source, /github/i);
  assert.deepEqual(ask("main", { config, variable }).systems, ["windows"], "a check the variable leaves out follows the config");
  assert.match(ask("main", { config, variable }).source, /config/i);
});

test("a missing, empty or broken variable: the config counts and the note says so", () => {
  const config = gate({ pr: ["linux", "windows"] });
  assert.equal(ask("pr", { config }).note || "", "", "a missing variable is no problem");
  for (const variable of ["", "   ", "{nope", "[1]", '{"pr":[]}', '{"pr":["macos"]}', '{"pr":"linux"}', '{"weekly":["linux"]}']) {
    const got = ask("pr", { config, variable });
    assert.deepEqual(got.systems, ["linux", "windows"], JSON.stringify(variable));
    if (variable.trim()) assert.match(got.note, /broken|invalid|not (read|used)/i, JSON.stringify(variable));
  }
});

test("a config with an unknown system, an empty list or an unknown check is a config error", () => {
  const { parseConfig } = require("../../scripts/lib/config");
  for (const bad of [{ pr: ["macos"] }, { pr: [] }, { weekly: ["linux"] }, { pr: "linux" }, { merge: [] }, { merge: ["macos"] }]) {
    assert.throws(() => parseConfig(JSON.stringify({ version: require("../../scripts/lib/config").FORMAT, trickster: "0.0.0", prGate: { ciSystems: bad } })), /ciSystems/, JSON.stringify(bad));
  }
});

// --- what a merge waits for (value 4) -----------------------------------------------------------------------------------
const NAMES = ["check (ubuntu-latest)", "check (windows-latest)"];
const waits = ({ required = NAMES, ciSystems, variable } = {}) => reader().mergeSystems({ config: { prGate: { requiredChecks: required, ...(ciSystems ? { ciSystems } : {}) } }, variable });

test("merge waits for the required systems that pr runs; the default pr is Linux only", () => {
  assert.deepEqual(waits().systems, ["linux"]);
  assert.deepEqual(waits({ ciSystems: { pr: ["linux", "windows"] } }).systems, ["linux", "windows"]);
});

test("merge waits for the systems of merge that pr runs, from the config or the variable", () => {
  const ciSystems = { pr: ["linux", "windows"], merge: ["windows"] };
  assert.deepEqual(waits({ ciSystems }).systems, ["windows"]);
  assert.match(waits({ ciSystems }).source, /config/i);
  const got = waits({ ciSystems, variable: JSON.stringify({ merge: ["linux"] }) });
  assert.deepEqual(got.systems, ["linux"]);
  assert.match(got.source, /github/i);
});

test("merge never waits for nothing: when pr runs none of merge's systems it waits for every system pr runs", () => {
  assert.deepEqual(waits({ ciSystems: { pr: ["linux"], merge: ["windows"] } }).systems, ["linux"]);
  assert.deepEqual(waits({ ciSystems: { pr: ["windows"] } }).systems, ["windows"], "linux off in pr, both required");
  assert.deepEqual(waits({ required: [], ciSystems: { pr: ["windows"] } }).systems, ["windows"], "a project that names no system of its own");
  for (const variable of [undefined, "", "{nope", '{"merge":[]}']) assert.ok(waits({ variable }).systems.length > 0, JSON.stringify(variable));
});

test("a project's own required names are no system: they count as today", () => {
  assert.deepEqual(waits({ required: ["lint", NAMES[1]], ciSystems: { pr: ["linux", "windows"] } }).systems, ["windows"]);
  assert.deepEqual(waits({ required: ["lint"] }).systems, ["linux"]);
});

// --- the plan's `systems=` line ---------------------------------------------------------------------------------------
/** a project whose branch changed lane A's folder; `base`: config keys the BASE commit has; `own`: the branch's own change of the config */
function planned(t, base = {}, own) {
  const p = fixture(t, base);
  put(p.wt, "A/input.txt", "two");
  if (own) {
    const file = path.join(p.wt, "trickster.config.json"), json = JSON.parse(fs.readFileSync(file, "utf8"));
    fs.writeFileSync(file, JSON.stringify({ ...json, prGate: { ...json.prGate, ciSystems: own } }, null, 2));
  }
  gitIn(p.wt, "add", "-A");
  gitIn(p.wt, "commit", "-qm", "change A");
  return p;
}
const plan = (p, env) => {
  const clean = { ...process.env, GITHUB_EVENT_NAME: "", TRICKSTER_CI_SYSTEMS: "", TRICKSTER_PR_DRAFT: "" };
  const run = check(p, ["--plan"], { env: { ...clean, ...env } });
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const line = /^systems=(.*)$/m.exec(run.stdout);
  assert.ok(line, `no systems= line in:\n${run.stdout}\n${run.stderr}`);
  return { systems: JSON.parse(line[1]), log: run.stderr, out: run.stdout };
};
const slow = { timeout: 180000 };

test("plan: a draft runs build, a ready PR and a label run pr, a push and a run by hand main, the nightly nightly", slow, (t) => {
  const p = planned(t, { prGate: { ciSystems: { build: ["linux"], pr: ["linux", "windows"], main: ["windows"], nightly: ["linux"] } } });
  const cases = [
    [{ GITHUB_EVENT_NAME: "pull_request", TRICKSTER_PR_DRAFT: "true" }, ["linux"]],
    [{ GITHUB_EVENT_NAME: "pull_request", TRICKSTER_PR_DRAFT: "false" }, ["linux", "windows"]],
    [{ GITHUB_EVENT_NAME: "pull_request", TRICKSTER_PR_DRAFT: "false", TRICKSTER_SERIAL: "false" }, ["linux", "windows"]], // the labeled event
    [{ GITHUB_EVENT_NAME: "push" }, ["windows"]],
    [{ GITHUB_EVENT_NAME: "workflow_dispatch" }, ["windows"]],
    [{ GITHUB_EVENT_NAME: "schedule" }, ["linux"]],
  ];
  for (const [env, systems] of cases) assert.deepEqual(plan(p, env).systems, systems, JSON.stringify(env));
});

test("plan: the variable beats the config and the plan's log names the systems and their source", slow, (t) => {
  const p = planned(t);
  const got = plan(p, { GITHUB_EVENT_NAME: "pull_request", TRICKSTER_PR_DRAFT: "false", TRICKSTER_CI_SYSTEMS: JSON.stringify({ pr: ["windows"] }) });
  assert.deepEqual(got.systems, ["windows"]);
  assert.match(got.log, /github/i);
});

test("plan: a broken variable follows the config and the log says so", slow, (t) => {
  const p = planned(t);
  const got = plan(p, { GITHUB_EVENT_NAME: "push", TRICKSTER_CI_SYSTEMS: "{nope" });
  assert.deepEqual(got.systems, ["linux", "windows"]);
  assert.match(got.log, /broken|invalid|not (read|used)/i);
});

test("plan: a PR cannot choose its own systems, the config of the base counts", slow, (t) => {
  const p = planned(t, {}, { pr: ["linux", "windows"], build: ["windows"] });
  const got = plan(p, { GITHUB_EVENT_NAME: "pull_request", TRICKSTER_PR_DRAFT: "false" });
  assert.deepEqual(got.systems, ["linux"]);
  assert.deepEqual(plan(p, { GITHUB_EVENT_NAME: "pull_request", TRICKSTER_PR_DRAFT: "true" }).systems, ["linux"]);
});

// --- the workflow text ------------------------------------------------------------------------------------------------
const flow = require("../../scripts/install/ci-workflow");
const text = () => flow.generate(undefined, flow.limitsOf()).replace(/\r\n/g, "\n");
const jobs = () => Object.fromEntries(text().split(/^jobs:\n/m)[1].split(/^  ([\w-]+):\n/m).slice(1).reduce((all, one, at, list) => (at % 2 ? all : [...all, [one, list[at + 1]]]), []));

test("workflow: the plan job gets the variable and the draft state as environment values, never spliced into a shell", () => {
  const { plan: block } = jobs();
  assert.match(block, /^\s+TRICKSTER_CI_SYSTEMS: \$\{\{ vars\.TRICKSTER_CI_SYSTEMS \}\}$/m);
  assert.match(block, /^\s+TRICKSTER_PR_DRAFT: \$\{\{ github\.event\.pull_request\.draft \}\}$/m);
  for (const line of text().split("\n").filter((one) => /vars\.TRICKSTER|pull_request\.draft/.test(one))) assert.ok(!/^\s*run:/.test(line), line);
  assert.match(block, /systems: \$\{\{[^}]*steps\.\w+\.outputs\.systems/, "the plan hands the systems on");
});

test("workflow: each system's lanes run only when it is in the list, for every event", () => {
  const all = jobs();
  assert.match(all["lanes-ubuntu"], /^    if: .*needs\.plan\.outputs\.systems.*linux/m);
  assert.match(all["lanes-windows"], /^    if: .*needs\.plan\.outputs\.systems.*windows/m);
  assert.doesNotMatch(all["lanes-windows"], /^    if: .*github\.event_name != 'pull_request'/m, "a PR may run Windows now");
});

test("workflow: the result jobs run always and fail closed, also when the plan did not succeed", () => {
  const all = jobs();
  for (const id of ["result-ubuntu", "result-windows"]) {
    assert.match(all[id], /^    if: always\(\) && \(needs\.plan\.result != 'success' \|\| contains\(needs\.plan\.outputs\.systems, '(linux|windows)'\)\)$/m, id);
    assert.match(all[id], /needs: \[plan, lanes-/, id);
    assert.match(all[id], /--plan \$\{\{ needs\.plan\.result \}\}/, id);
  }
  assert.match(all["result-ubuntu"], /^    name: check \(ubuntu-latest\)$/m);
  assert.match(all["result-windows"], /^    name: check \(windows-latest\)$/m);
});

test("workflow: the text from before this story stays among the accepted ones", () => {
  const old = flow.historical(flow.limitsOf()).filter((one) => /TRICKSTER_SERIAL/.test(one) && !/TRICKSTER_CI_SYSTEMS/.test(one));
  assert.ok(old.length > 0, "the older text is kept as a template");
  assert.ok(!old.includes(flow.generate(undefined, flow.limitsOf())), "and the new one is another text");
});

// Two steps (#957): the new text reaches this repository after the pinned version knows it; the follow-up PR asks for generate() alone.
test("the workflow of this repository is a generated text, the new one or one accepted from before", () => {
  const own = fs.readFileSync(path.join(ROOT, ".github", "workflows", "trickster-ci.yml"), "utf8").replace(/\r\n/g, "\n");
  assert.ok([flow.generate(undefined, flow.limitsOf()), ...flow.historical(flow.limitsOf())].includes(own));
});

test("setup's check profile line names the systems pr runs, not ci.runs", { timeout: 120000 }, (t) => {
  for (const [ciSystems, said] of [[undefined, "linux runs"], [{ pr: ["windows"] }, "windows runs"]]) {
    const p = storyProject(t, { prGate: { ci: "github", requiredChecks: ["check (ubuntu-latest)"], ciSystems } });
    const done = spawnSync(process.execPath, [CLI, "setup", "--detect"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 90000 });
    assert.equal(done.status, 0, done.stderr);
    assert.ok(JSON.parse(done.stdout).found.profiles.standard.includes(`with GitHub CI, ${said} and `), done.stdout);
  }
});
