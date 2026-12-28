// #1211 (docs/features/install-and-update.md and docs/features/install-and-update.md, Test plan, journey ready-sets): `trickster settings --ready` shows, `trickster
// set --ready` writes and reads back. Where the two spec files differ, "Rules for the builder" and "Tests, more exactly" decide.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, gitIn, minimalConfig, templateSet } = require("../helpers/project");
const { CLI } = require("../helpers/story-mgmt");
const { cli } = require("../helpers/switch");
const { settingsProject } = require("../helpers/session-settings");

const template = templateSet();
test.after(() => template.dispose());
const UI = { ui: { lookStep: true } };
const PROFILES = ["light", "normal", "turbo"];
const out = (done) => `${done.stdout}${done.stderr}`;
const project = (t, config = {}) => settingsProject(t, { template, ...config });
const show = (p, args, env) => p.settings(["--ready", ...args], env);
const ready = (p, args, env) => p.set(["--ready", ...args], env);
const ok = (done) => { assert.equal(done.status, 0, out(done)); return done.stdout; };
const key = (profile, knob) => `work.profiles.${profile}.${knob}`;
const work = (p, ...args) => ok(cli(["work", ...args], p.wt, { TRICKSTER_AGENT: "" }));
/** The overall cap of stories as the start check reads it, in a fresh process */
const storiesCap = (p) => Number(spawnSync(process.execPath, ["-e",
  `const root = process.argv[1]; process.stdout.write(String(require(${JSON.stringify(path.join(ROOT, "scripts/story/one-list.js"))}).storyCap(require(${JSON.stringify(path.join(ROOT, "scripts/lib/config.js"))}).loadConfig(root), root).cap));`,
  p.wt], { encoding: "utf8", windowsHide: true, timeout: 60000 }).stdout);

test("Fast prints its changes without writing, then writes exactly those for every worktree, the branch untouched", { timeout: 120000 }, (t) => {
  const p = project(t, UI);
  const printed = ok(show(p, ["fast"]));
  assert.match(printed, /^After this: Fast/);
  assert.ok(printed.includes("jobs at once / stories: 2 / 6 -> 3 / 8 (work profile turbo)"), printed);
  assert.ok(printed.includes("better versions of a screen: 3 -> 1"), printed);
  assert.match(printed, /8 answers stay as they are/);
  assert.equal(p.saved(), null, "showing writes nothing");
  assert.equal(p.own("work"), "");

  assert.match(ok(ready(p, ["fast"])), /in effect/);
  assert.equal(p.own("work"), "turbo");
  assert.deepEqual(Object.keys(p.saved()), [key("turbo", "uxFindings.proposals")], "only what differs from the project is written");
  for (const cwd of [p.wt, p.main]) {
    const rows = JSON.parse(ok(p.settings(["--json"], {}, cwd))).rows;
    assert.equal(rows.find((row) => row.key === key("turbo", "uxFindings.proposals")).value, 1, `read from ${cwd}`);
    assert.equal(gitIn(cwd, "status", "--porcelain").trim(), "", `nothing reaches the branch of ${cwd}`);
  }
});

test("a set leaves nothing of the set before it, and the profile's own values are the project's again", { timeout: 120000 }, (t) => {
  const p = project(t);
  const picked = () => {
    const values = p.values();
    return [values[key("normal", "builders")], values[key("normal", "stories")], values["modes.usageCap"], values[key("normal", "refinement")], values[key("normal", "shortLines")]];
  };
  ok(ready(p, ["careful"]));
  assert.equal(p.own("work"), "normal");
  assert.deepEqual(picked(), [1, 3, 75, "always", 0]);
  ok(ready(p, ["fast"]));
  work(p, "normal");
  assert.deepEqual(picked(), [2, 6, 85, "ask", 150]);
});

test("Balanced takes the own profile and own values for the questions away and keeps the rest and Away", { timeout: 120000 }, (t) => {
  const p = project(t);
  ok(p.set([key("normal", "priority"), "low"]));
  ok(ready(p, ["fast", "lines=12"]));
  work(p, "--away", "open");
  ok(ready(p, ["balanced"]));
  assert.equal(p.own("work"), "");
  assert.equal(p.own("mode"), "away", "a set never ends Away");
  assert.deepEqual(Object.keys(p.saved()), [key("normal", "priority")]);
});

test("Balanced reads the project's profile on a clone that still holds the old mode setting", { timeout: 120000 }, (t) => {
  const p = project(t);
  gitIn(p.main, "config", "trickster.mode", "turbo");
  ok(ready(p, ["balanced"]));
  assert.equal(p.own("mode"), "");
  assert.match(work(p), /^work: normal$/m);
});

test("a set clears the model inside an own agents entry and keeps its other values", { timeout: 120000 }, (t) => {
  const p = project(t);
  ok(p.set([key("normal", "agents"), '{"builder":{"model":"opus","effort":"low"}}']));
  ok(ready(p, ["fast"]));
  assert.deepEqual(p.saved()[key("normal", "agents")].value, { builder: { effort: "low" } });
});

test("one answer without a set changes only that, in the three day profiles; night is left alone", { timeout: 120000 }, (t) => {
  const p = project(t);
  assert.match(ok(ready(p, ["lines=12"])), /message length: 6 -> 12 lines/);
  assert.deepEqual(Object.keys(p.saved()).sort(), PROFILES.map((name) => key(name, "messageLines")));
  assert.equal(p.own("work"), "");
  work(p, "light");
  const values = p.values();
  assert.equal(values[key("light", "messageLines")], 12);
  assert.equal(values[key("night", "messageLines")], 6);
});

test("topic answers reach the values their scripts read, and `project` removes the own one", { timeout: 120000 }, (t) => {
  const p = project(t, UI);
  ok(ready(p, ["build=opus", "recap=ask", "cleanup=local", "looks=5", "lines=3"]));
  const values = p.values();
  const knobs = ["agents.builder.model", "agents.test-writer.model", "recap", "cleanup", "uxFindings.proposals"];
  for (const name of PROFILES) assert.deepEqual(knobs.map((knob) => values[key(name, knob)]), ["opus", "opus", "ask", "local", 5], name);
  ok(ready(p, ["lines=project"]));
  assert.equal(Object.keys(p.saved()).filter((one) => one.endsWith(".messageLines")).length, 0);
});

test("pace alone is refused in Light; together with a set it goes to the set's profile", { timeout: 120000 }, (t) => {
  const p = project(t);
  work(p, "light");
  const done = ready(p, ["pace=many"]);
  assert.notEqual(done.status, 0);
  assert.ok(done.stderr.includes("Light and Night have their own number: choose a set, or trickster work normal first"), done.stderr);
  assert.equal(p.saved(), null);
  ok(ready(p, ["careful", "pace=few"]));
  assert.equal(p.own("work"), "normal");
  assert.equal(p.values()[key("normal", "builders")], 2);
});

test("Careful loosens neither a lower weekly stop nor a second reader the project always wants, and no looser option is offered", { timeout: 120000 }, (t) => {
  const p = project(t, { modes: { usageCap: 60 }, work: { profiles: { normal: { refinement: "always" } } } });
  ok(ready(p, ["careful"]));
  const values = p.values();
  assert.equal(values["modes.usageCap"], 60);
  assert.equal(values[key("normal", "refinement")], "always");
  const asked = JSON.parse(ok(show(p, ["--json"]))).topics.flatMap((topic) => topic.questions);
  assert.ok(!asked.find((one) => one.id === "refine").options.some((option) => option.id === "ask"), "ask is looser than the project's always");
});

test("doctor --setup names each own value that a later project change made looser", { timeout: 120000 }, (t) => {
  const p = project(t);
  ok(ready(p, ["careful"]));
  ok(p.set([key("normal", "refinement"), "ask"]));
  const stricter = minimalConfig({ modes: { usageCap: 70 }, work: { profiles: { normal: { refinement: "always" } } } });
  for (const dir of [p.wt, p.main]) fs.writeFileSync(path.join(dir, "trickster.config.json"), stricter);
  const doctor = cli(["doctor", "--setup"], p.wt).stdout;
  const refine = key("normal", "refinement");
  assert.ok(doctor.includes(`note own value looser than the project's: ${refine} is ask, the project says always (trickster unset ${refine})`), doctor);
  assert.match(doctor, /^note own value looser than the project's: modes\.usageCap /m);
});

test("one wrong option among five, or an unknown set or id, is refused with the valid ones and nothing is written", { timeout: 120000 }, (t) => {
  const p = project(t);
  const wrong = [[["pace=few", "stop=75", "refine=always", "lines=99", "recap=ask"], /3\b.*6\b.*12\b/], [["quick"], /balanced.*careful.*fast/i], [["colour=red"], /pace.*cleanup/]];
  for (const [args, valid] of wrong) {
    const done = ready(p, args);
    assert.notEqual(done.status, 0, args.join(" "));
    assert.match(done.stderr, valid, args.join(" "));
  }
  assert.equal(p.saved(), null);
  assert.equal(p.own("work"), "");
});

test("a subagent's set --ready is refused and nothing is written", { timeout: 120000 }, (t) => {
  const p = project(t);
  const done = ready(p, ["fast", "lines=12"], { TRICKSTER_AGENT: "builder" });
  assert.notEqual(done.status, 0);
  assert.match(out(done), /only the owner/i);
  assert.equal(p.saved(), null);
  assert.equal(p.own("work"), "");
});

test("a broken settings file: nothing is written, the profile stays, the message names the way out", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.seed("{ not json");
  const done = ready(p, ["fast", "lines=12"]);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /settings\.json/);
  assert.match(done.stderr, /set --reset/);
  assert.equal(fs.readFileSync(p.file, "utf8"), "{ not json");
  assert.equal(p.own("work"), "");
});

test("a failed profile write is said, and a second run completes it", { timeout: 120000 }, (t) => {
  const p = project(t);
  const lock = path.join(p.main, ".git", "config.lock"); // git refuses to write while it is there
  fs.writeFileSync(lock, "");
  const first = ready(p, ["fast", "lines=12"]);
  assert.notEqual(first.status, 0);
  assert.match(out(first), /settings written, work profile not: run it again/);
  assert.doesNotMatch(out(first), /in effect/);
  assert.equal(p.saved()[key("turbo", "messageLines")].value, 12);
  assert.equal(p.own("work"), "");
  fs.rmSync(lock);
  ok(ready(p, ["fast", "lines=12"]));
  assert.equal(p.own("work"), "turbo");
});

test("a project cap on stories in flight: `few` is written and in effect as the start check reads it", { timeout: 120000 }, (t) => {
  const p = project(t, { stories: { caps: { inFlight: 8 } } });
  const said = ok(ready(p, ["pace=few"]));
  assert.equal(storiesCap(p), 6);
  assert.match(said, /in effect/);
  assert.doesNotMatch(said, /not in effect/);
});

test("the weekly stop is reported as saved and followed by Claude, never as in effect", { timeout: 120000 }, (t) => {
  const p = project(t);
  const said = ok(ready(p, ["stop=95"]));
  assert.match(said, /saved; Claude follows it/);
  assert.doesNotMatch(said, /in effect/);
  assert.equal(p.values()["modes.usageCap"], 95, "the user's own choice may be above the project's");
});

test("Careful and Fast at once: a whole file, and values and profile of one set, never a mix", { timeout: 120000 }, async (t) => {
  const p = project(t, UI);
  const children = [];
  t.after(() => { for (const child of children) child.kill(); });
  const start = (set) => new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, "set", "--ready", set], { cwd: p.wt, windowsHide: true, env: { ...process.env, CLAUDECODE: "", TRICKSTER_AGENT: "" }, timeout: 90000 });
    children.push(child);
    let said = "";
    child.stdout.on("data", (data) => { said += data; });
    child.stderr.on("data", (data) => { said += data; });
    child.on("close", (status) => resolve({ status, said }));
  });
  for (const done of await Promise.all([start("careful"), start("fast")])) assert.equal(done.status, 0, done.said);
  const careful = [key("normal", "builders"), key("normal", "refinement"), key("normal", "shortLines"), key("normal", "stories"), "modes.usageCap"].sort();
  assert.deepEqual(Object.keys(p.saved()).sort(), p.own("work") === "normal" ? careful : [key("turbo", "uxFindings.proposals")]);
});

test("a value its reader reads differently is named `not in effect` and the exit is 1", () => {
  const { readBack } = require("../../scripts/settings/ready");
  const read = (root, profile, knob) => (knob === "stories" ? 8 : 2);
  assert.deepEqual(readBack("", "normal", { pace: [2, 6] }, read), { code: 1, bad: { pace: "not in effect: jobs at once / stories: this project allows 8" } });
});

test("every write in another day profile is named: never `Nothing changes` over a removed value", { timeout: 120000 }, (t) => {
  const reader = "second reader of a plan: always -> ask";
  const a = project(t);
  ok(ready(a, ["careful"]));
  work(a, "turbo");
  for (const said of [ok(show(a, ["fast"])), ok(ready(a, ["fast"]))]) {
    assert.ok(said.includes(`also in normal: ${reader}`), said);
    assert.doesNotMatch(said, /Nothing changes|in effect/);
  }
  assert.equal(a.saved()[key("normal", "refinement")], undefined);
  const b = project(t);
  ok(b.set([key("turbo", "refinement"), "always"]));
  ok(b.set([key("turbo", "agents.card-reviewer.model"), "opus"]));
  const balanced = ok(ready(b, ["balanced"]));
  assert.ok(balanced.includes(`also in turbo: ${reader}: saved`), balanced);
  assert.ok(balanced.includes("also in turbo: model that reads the code: opus -> sonnet"), balanced);
  const c = project(t);
  ok(c.set([key("turbo", "refinement"), "always"]));
  const said = ok(ready(c, ["refine=ask"]));
  assert.ok(said.includes(`also in turbo: ${reader}`), said);
  assert.match(ok(ready(c, ["refine=ask"])), /^Nothing changes/);
});
test("with the night profile on, an answer without a set says night and never `in effect`", { timeout: 120000 }, (t) => {
  const p = project(t);
  work(p, "night");
  const said = ok(ready(p, ["recap=ask"]));
  assert.match(said, /^After this: night/);
  assert.match(said, /saved; counts by day, night keeps its own/);
  assert.doesNotMatch(said, /in effect/);
  assert.equal(p.values()[key("night", "recap")], "auto");
});
