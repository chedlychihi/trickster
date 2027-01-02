// #813 (spec work-profiles): the work profile (how much runs) and away are two things:
// the config keys and their migration, what `trickster work` still does (#1491: --checks only) and who may change it.
// Merging while away: test/merge/away-merge.test.js. Every child ends before its test does.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, project, minimalConfig } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const valid = (extra = {}) => ({ version: lib("config").FORMAT, trickster: PIN, ...extra });
const owned = (t, extra = {}) => project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" }, ...extra }) });
const env = (p, extra = {}) => ({ ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_AGENT: "", ...extra });
const get = (p, key) => { const r = spawnSync("git", ["config", "--local", "--get", key], { cwd: p.main, encoding: "utf8", windowsHide: true }); return r.status === 0 ? r.stdout.trim() : null; };
/** `trickster work <args>`; a missing command is never a "refusal" */
function work(p, args = [], extra = {}) {
  const run = spawnSync(process.execPath, [CLI, "work", ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, env: env(p, extra), timeout: 60000 });
  assert.doesNotMatch(run.stderr, /unknown command/i, "trickster work is not built yet");
  return run;
}
const ok = (p, ...args) => { const run = work(p, args); assert.equal(run.status, 0, `work ${args.join(" ")}: ${run.stdout}${run.stderr}`); return run.stdout; };
// #973: shortLines has its own test below; the whole-table checks leave it out
const noShort = (profiles) => Object.fromEntries(Object.entries(profiles).map(([name, { shortLines, ...rest }]) => [name, rest]));

// --- config ------------------------------------------------------------------------------------------------------

const NORMAL = { builders: 2, heavy: "heavySlots", priority: "normal", stories: 6, builderCheck: "new", codexReviews: [], wideRun: "refuse", maxMemory: 40, partItems: 4, partLines: 150, uxFindings: { proposals: 3, rounds: 1 }, cleanup: "on", waitDays: 7, messageLines: 6, chatTitles: "off", quietMinutes: 10, collectQuietMinutes: 30, archiveDays: 14, pointsDays: 14, recap: "auto" };

test("config: the two built-in profiles, normal and night and no work.default are the defaults", { timeout: 120000 }, () => {
  const { work: got } = lib("config").withDefaults(valid());
  assert.equal(got?.default, undefined);
  assert.deepEqual(Object.keys(got.profiles).sort(), ["night", "normal"]);
  // #1072 value 8: the night profile also carries its end (until); its rules are in test/lib/night-run-rules.test.js
  const { until, ...nightKnobs } = got.profiles.night;
  assert.equal(until, "12:00");
  const { night, normal } = noShort({ ...got.profiles, night: nightKnobs });
  assert.deepEqual(normal, NORMAL);
  assert.deepEqual(night, { builders: 2, heavy: "heavySlots", priority: "normal", stories: 8, builderCheck: "related", codexReviews: [], wideRun: "refuse", maxMemory: 40, partItems: 4, partLines: 150, uxFindings: { proposals: 3, rounds: 1 }, cleanup: "on", waitDays: 7, messageLines: 6, chatTitles: "off", quietMinutes: 10, collectQuietMinutes: 30, archiveDays: 14, pointsDays: 14, recap: "auto" });
});

test("config: overriding one knob of a profile keeps its other knobs and the other profiles", { timeout: 120000 }, () => {
  const raw = valid({ work: { profiles: { normal: { builders: 0 } } } });
  assert.deepEqual(lib("config").validateConfig(raw), []);
  const { profiles } = lib("config").withDefaults(raw).work;
  assert.deepEqual(noShort(profiles).normal, { ...NORMAL, builders: 0 }); // #857: the two new knobs, a spec miss
  assert.equal(profiles.night.builders, 2);
});

test("config: knobs take their ranges; a bad value, another profile name and work.default are refused by key", { timeout: 120000 }, () => {
  const { validateConfig } = lib("config");
  const errors = (value) => validateConfig(valid({ work: value }));
  for (const knobs of [{ builders: 0 }, { builders: 8 }, { heavy: 1 }, { heavy: 8 }, { heavy: "heavySlots" }, { priority: "low" }, { priority: "normal" }]) {
    assert.deepEqual(errors({ profiles: { normal: knobs } }), [], JSON.stringify(knobs));
  }
  for (const [key, bad] of [["builders", -1], ["builders", 9], ["builders", 1.5], ["heavy", 0], ["heavy", 9], ["heavy", "all"], ["priority", "high"]]) {
    const found = errors({ profiles: { normal: { [key]: bad } } });
    assert.ok(found.some((line) => line.startsWith(`work.profiles.normal.${key}: `)), `${key} ${bad}: ${found}`);
  }
  for (const name of ["mine", "light", "turbo"]) assert.ok(errors({ profiles: { [name]: { builders: 1 } } }).some((line) => line.startsWith(`work.profiles.${name}`)), `no profile ${name}`);
  for (const archiveDays of [0, 7, 365]) assert.deepEqual(errors({ profiles: { normal: { archiveDays } } }), [], `archiveDays ${archiveDays}`); // #1175
  for (const archiveDays of [-1, 6, 366, 7.5]) assert.ok(errors({ profiles: { normal: { archiveDays } } }).some((line) => line.startsWith("work.profiles.normal.archiveDays: ")), `archiveDays ${archiveDays}`);
  assert.ok(errors({ default: "normal" }).some((line) => line.startsWith("work.default")), "work.default is gone");
});

// #863: the builder's own check is one optional knob per profile
test("config: builderCheck reads new, none, related, touched or all per profile; any other value is refused naming its key", { timeout: 120000 }, () => {
  const { validateConfig, withDefaults } = lib("config");
  for (const value of ["new", "none", "related", "touched", "all"]) {
    const raw = valid({ work: { profiles: { normal: { builderCheck: value } } } });
    assert.deepEqual(validateConfig(raw), [], value);
    assert.equal(withDefaults(raw).work.profiles.normal.builderCheck, value);
  }
  const found = validateConfig(valid({ work: { profiles: { normal: { builderCheck: "x" } } } }));
  assert.ok(found.some((line) => line.startsWith("work.profiles.normal.builderCheck: must be one of")), found.join(" | "));
});

test("migration: an old modes.default of Light ends as Normal with one builder and one heavy job, the other modes keys stay, a second run changes nothing", { timeout: 120000 }, () => {
  const { MIGRATIONS } = lib("migrations");
  const steps = MIGRATIONS.filter((one) => one.to > 11 && one.config);
  const run = (raw) => steps.reduce((next, step) => step.config(next), structuredClone(raw));
  const old = { version: 11, trickster: PIN, modes: { default: "Light", morning: "07:30" } };
  const next = run(old);
  assert.deepEqual([next.work?.default, next.work?.profiles?.normal?.builders, next.work?.profiles?.normal?.heavy], [undefined, 1, 1]);
  assert.deepEqual(next.modes, { morning: "07:30" });
  assert.deepEqual(lib("config").validateConfig({ ...next, version: lib("config").FORMAT }), []);
  assert.deepEqual(run(next), next);
  assert.equal(lib("config").parseConfig(JSON.stringify(old)).work.profiles.normal.builders, 1, "an old file reads right before its update");
  assert.equal(run({ version: 11, trickster: PIN, modes: { default: "Night" } }).work?.default, undefined, "night is never a default");
});

// --- the command -------------------------------------------------------------------------------------------------

test("work alone prints that away is off and writes nothing", { timeout: 120000 }, (t) => {
  const p = owned(t);
  const out = ok(p);
  assert.match(out, /^away: off$/m);
  assert.equal(get(p, "trickster.work"), null, "printing writes nothing");
});

// --- who may change it -------------------------------------------------------------------------------------------

test("a subagent's `work` only prints: a change is refused and writes nothing", { timeout: 120000 }, (t) => {
  const p = owned(t);
  const run = work(p, ["--checks", "github"], { TRICKSTER_AGENT: "builder" });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /agent|owner/i);
  assert.equal(get(p, "trickster.builderCheckOn"), null);
  const print = work(p, [], { TRICKSTER_AGENT: "builder" });
  assert.equal(print.status, 0, print.stderr);
});

test("guard: a subagent's `trickster work <change>` is blocked", { timeout: 120000 }, (t) => {
  const p = owned(t);
  const guard = (command) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")], { cwd: p.main, input: JSON.stringify({ cwd: p.main, agent_id: "a1", tool_name: "Bash", tool_input: { command } }), encoding: "utf8", windowsHide: true, env: env(p), timeout: 60000 }).status;
  assert.equal(guard("trickster work"), 0, "printing passes");
  assert.equal(guard("git config --get trickster.base"), 0, "another key passes");
  for (const command of ["trickster work --checks github", "git config --local trickster.builderCheckOn github"]) assert.equal(guard(command), 2, command);
});
