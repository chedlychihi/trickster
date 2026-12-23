// #813 (docs/specs/work-profiles.md): the work profile (how much runs) and away (a switch with an end) are two choices:
// the config keys and their migration, `trickster work`, the storage in git config, "back", and who may change it.
// Merging while away: test/merge/away-merge.test.js. Every child ends before its test does.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, project, minimalConfig } = require("../helpers/project");

const H = 3600e3;
const CLI = path.join(ROOT, "bin", "trickster.js");
const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const valid = (extra = {}) => ({ version: lib("config").FORMAT, trickster: PIN, ...extra });
const owned = (t, extra = {}) => project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" }, ...extra }) });
const env = (p, extra = {}) => ({ ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_AGENT: "", ...extra });
const get = (p, key) => { const r = spawnSync("git", ["config", "--local", "--get", key], { cwd: p.main, encoding: "utf8", windowsHide: true }); return r.status === 0 ? r.stdout.trim() : null; };
const set = (p, key, value) => p.git("config", "--local", key, value);
const away = (p) => ({ mode: get(p, "trickster.mode"), until: get(p, "trickster.awayUntil"), started: get(p, "trickster.awayStarted") });

/** `trickster work <args>`; a missing command is never a "refusal" */
function work(p, args = [], extra = {}) {
  const run = spawnSync(process.execPath, [CLI, "work", ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, env: env(p, extra), timeout: 60000 });
  assert.doesNotMatch(run.stderr, /unknown command/i, "trickster work is not built yet");
  return run;
}
const ok = (p, ...args) => { const run = work(p, args); assert.equal(run.status, 0, `work ${args.join(" ")}: ${run.stdout}${run.stderr}`); return run.stdout; };
const back = (p) => {
  const run = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "guided-collab.js")], { cwd: p.main, input: JSON.stringify({ cwd: p.main, prompt: "back" }), encoding: "utf8", windowsHide: true, env: env(p), timeout: 60000 });
  assert.equal(run.status, 0, run.stderr);
};

// #973: shortLines has its own test below; the whole-table checks leave it out
const noShort = (profiles) => Object.fromEntries(Object.entries(profiles).map(([name, { shortLines, ...rest }]) => [name, rest]));

// --- config ------------------------------------------------------------------------------------------------------

test("config: the four built-in profiles, work.default normal and work.awayMerge any are the defaults", { timeout: 120000 }, () => {
  const { work: got } = lib("config").withDefaults(valid());
  assert.equal(got?.default, "normal");
  assert.equal(got.awayMerge, "any");
  // #1072 value 8: the night profile also carries its end (until) and cap (weeklyCap); their rules are in test/lib/night-run-rules.test.js
  const { until, weeklyCap, ...nightKnobs } = got.profiles.night;
  assert.equal(until, "12:00");
  assert.ok(Number.isInteger(weeklyCap) && weeklyCap >= 50 && weeklyCap <= 100, `weeklyCap ${weeklyCap}`);
  assert.deepEqual(noShort({ ...got.profiles, night: nightKnobs }), {
    light: { builders: 0, heavy: 1, priority: "low", stories: 2, builderCheck: "new", builderCheckOn: "pc", codexReviews: [], wideRun: "refuse", specCases: "warn", specReady: "warn", partItems: 4, staleSpecs: "block", refinement: "ask", uxFindings: { proposals: 3, rounds: 1 }, planOrder: "track", prepareMinutes: 180, triage: "on", cleanup: "on", waitDays: 7, messageLines: 6, chatTitles: "off", quietMinutes: 10, planSize: 3, archiveDays: 14, recap: "auto" },
    normal: { builders: 2, heavy: "heavySlots", priority: "normal", stories: 6, builderCheck: "new", builderCheckOn: "pc", codexReviews: [], wideRun: "refuse", specCases: "block", specReady: "block", partItems: 4, staleSpecs: "block", refinement: "ask", uxFindings: { proposals: 3, rounds: 1 }, planOrder: "track", prepareMinutes: 180, triage: "on", cleanup: "on", waitDays: 7, messageLines: 6, chatTitles: "off", quietMinutes: 10, planSize: 3, archiveDays: 14, recap: "auto" },
    turbo: { builders: 3, heavy: "heavySlots", priority: "normal", stories: 8, builderCheck: "new", builderCheckOn: "pc", codexReviews: [], wideRun: "refuse", specCases: "block", specReady: "block", partItems: 4, staleSpecs: "block", refinement: "ask", uxFindings: { proposals: 3, rounds: 1 }, planOrder: "track", prepareMinutes: 180, triage: "on", cleanup: "on", waitDays: 7, messageLines: 6, chatTitles: "off", quietMinutes: 10, planSize: 3, archiveDays: 14, recap: "auto" },
    night: { builders: 2, heavy: "heavySlots", priority: "normal", stories: 8, builderCheck: "related", builderCheckOn: "pc", codexReviews: [], wideRun: "refuse", specCases: "block", specReady: "block", partItems: 4, staleSpecs: "block", refinement: "never", uxFindings: { proposals: 3, rounds: 1 }, planOrder: "track", prepareMinutes: 180, triage: "on", cleanup: "on", waitDays: 7, messageLines: 6, chatTitles: "off", quietMinutes: 10, planSize: 3, archiveDays: 14, recap: "auto" },
  });
});

test("config: overriding one knob of a profile keeps its other knobs and the other profiles", { timeout: 120000 }, () => {
  const raw = valid({ work: { profiles: { light: { builders: 0 } } } });
  assert.deepEqual(lib("config").validateConfig(raw), []);
  const { profiles } = lib("config").withDefaults(raw).work;
  assert.deepEqual(noShort(profiles).light, { builders: 0, heavy: 1, priority: "low", stories: 2, builderCheck: "new", builderCheckOn: "pc", codexReviews: [], wideRun: "refuse", specCases: "warn", specReady: "warn", partItems: 4, staleSpecs: "block", refinement: "ask", uxFindings: { proposals: 3, rounds: 1 }, planOrder: "track", prepareMinutes: 180, triage: "on", cleanup: "on", waitDays: 7, messageLines: 6, chatTitles: "off", quietMinutes: 10, planSize: 3, archiveDays: 14, recap: "auto" }); // #857: the two new knobs, a spec miss
  assert.equal(profiles.turbo.builders, 3);
});

test("config: knobs take their ranges; a bad value, a user's own profile name and work.default night are refused by key", { timeout: 120000 }, () => {
  const { validateConfig } = lib("config");
  const errors = (value) => validateConfig(valid({ work: value }));
  for (const knobs of [{ builders: 0 }, { builders: 8 }, { heavy: 1 }, { heavy: 8 }, { heavy: "heavySlots" }, { priority: "low" }, { priority: "normal" }]) {
    assert.deepEqual(errors({ profiles: { turbo: knobs } }), [], JSON.stringify(knobs));
  }
  for (const [key, bad] of [["builders", -1], ["builders", 9], ["builders", 1.5], ["heavy", 0], ["heavy", 9], ["heavy", "all"], ["priority", "high"]]) {
    const found = errors({ profiles: { turbo: { [key]: bad } } });
    assert.ok(found.some((line) => line.startsWith(`work.profiles.turbo.${key}: `)), `${key} ${bad}: ${found}`);
  }
  assert.ok(errors({ profiles: { mine: { builders: 1 } } }).some((line) => line.startsWith("work.profiles.mine")), "no user-defined profiles");
  for (const archiveDays of [0, 7, 365]) assert.deepEqual(errors({ profiles: { turbo: { archiveDays } } }), [], `archiveDays ${archiveDays}`); // #1175
  for (const archiveDays of [-1, 6, 366, 7.5]) assert.ok(errors({ profiles: { turbo: { archiveDays } } }).some((line) => line.startsWith("work.profiles.turbo.archiveDays: ")), `archiveDays ${archiveDays}`);
  assert.deepEqual(errors({ default: "turbo" }), []);
  for (const bad of ["night", "away", "fast"]) assert.ok(errors({ default: bad }).some((line) => line.startsWith("work.default: ")), bad);
});

// #713 (docs/specs/triage-pass.md value 12): the triage pass is one optional knob per profile, on by default
test("config: triage reads on, ask or off per profile; any other value is refused naming its key", { timeout: 120000 }, () => {
  const { validateConfig, withDefaults } = lib("config");
  for (const value of ["on", "ask", "off"]) {
    const raw = valid({ work: { profiles: { light: { triage: value } } } });
    assert.deepEqual(validateConfig(raw), [], value);
    assert.equal(withDefaults(raw).work.profiles.light.triage, value);
  }
  assert.equal(withDefaults(valid()).work.profiles.normal.triage, "on");
  const found = validateConfig(valid({ work: { profiles: { turbo: { triage: "sometimes" } } } }));
  assert.ok(found.some((line) => line.startsWith("work.profiles.turbo.triage: ")), found.join("\n"));
});

// #863 (docs/specs/builder-check-profile.md, Test plan 1; lasting): the builder's own check is one optional knob per profile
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

test("migration: modes.default becomes work.default, the other modes keys stay, a second run changes nothing", { timeout: 120000 }, () => {
  const { MIGRATIONS } = lib("migrations");
  const steps = MIGRATIONS.filter((one) => one.to > 11 && one.config);
  const run = (raw) => steps.reduce((next, step) => step.config(next), structuredClone(raw));
  const old = { version: 11, trickster: PIN, modes: { default: "Light", morning: "07:30" } };
  const next = run(old);
  assert.equal(next.work?.default, "light");
  assert.deepEqual(next.modes, { morning: "07:30" });
  assert.deepEqual(lib("config").validateConfig({ ...next, version: lib("config").FORMAT }), []);
  assert.deepEqual(run(next), next);
  assert.equal(lib("config").parseConfig(JSON.stringify(old)).work.default, "light", "an old file reads right before its update");
  assert.equal(run({ version: 11, trickster: PIN, modes: { default: "Night" } }).work?.default ?? "normal", "normal", "night is never a default");
});

// --- the command -------------------------------------------------------------------------------------------------

test("work alone prints the profile and that away is off", { timeout: 120000 }, (t) => {
  const p = owned(t);
  const out = ok(p);
  assert.match(out, /\bnormal\b/i);
  assert.match(out, /away[^\n]*\boff\b/i);
  assert.equal(get(p, "trickster.work"), null, "printing writes nothing");
});

test("work <profile> is kept in trickster.work and turns no away on; an unknown name changes nothing", { timeout: 120000 }, (t) => {
  const p = owned(t);
  ok(p, "light");
  assert.equal(get(p, "trickster.work"), "light");
  assert.deepEqual(away(p), { mode: null, until: null, started: null });
  assert.match(ok(p), /\blight\b/i);
  assert.notEqual(work(p, ["fast"]).status, 0);
  assert.equal(get(p, "trickster.work"), "light");
});

test("old trickster.mode values are read only while trickster.work is unset", { timeout: 120000 }, (t) => {
  const p = owned(t);
  set(p, "trickster.mode", "turbo");
  assert.match(ok(p), /\bturbo\b/i);
  set(p, "trickster.work", "light");
  const out = ok(p);
  assert.match(out, /\blight\b/i);
  assert.doesNotMatch(out, /\bturbo\b/i);
  p.git("config", "--local", "--unset", "trickster.work");
  set(p, "trickster.mode", "night");
  assert.match(ok(p), /\bnight\b/i);
  assert.equal(get(p, "trickster.mode"), "away", "an old night is still away");
});

test("work night sets the profile only: it starts no away (#934; #1072's night start is gone)", { timeout: 120000 }, (t) => {
  const p = owned(t, { work: { profiles: { night: { until: "07:30" } } } });
  ok(p, "night");
  assert.equal(get(p, "trickster.work"), "night");
  assert.deepEqual(away(p), { mode: null, until: null, started: null });
});

test("--away takes hours, a clock time, open and off, stored in the keys an older copy reads", { timeout: 120000 }, (t) => {
  const p = owned(t);
  let before = Date.now();
  ok(p, "--away", "3");
  assert.equal(get(p, "trickster.mode"), "away");
  const three = Date.parse(get(p, "trickster.awayUntil"));
  assert.ok(three >= before + 3 * H && three <= Date.now() + 3 * H, "3 h from now");
  const clock = new Date(Date.now() + 2 * H);
  clock.setSeconds(0, 0);
  ok(p, "--away", `${String(clock.getHours()).padStart(2, "0")}:${String(clock.getMinutes()).padStart(2, "0")}`);
  assert.equal(Date.parse(get(p, "trickster.awayUntil")), clock.getTime(), "the next time the clock shows it");
  before = Date.now();
  ok(p, "--away", "open");
  assert.equal(get(p, "trickster.mode"), "away");
  assert.equal(get(p, "trickster.awayUntil"), null, "open-ended: the 24 h ceiling counts from the start");
  assert.ok(Date.parse(get(p, "trickster.awayStarted")) >= before - 1000);
  ok(p, "--away", "off");
  assert.deepEqual(away(p), { mode: null, until: null, started: null });
});

test("--away over 24 h or unreadable is refused and changes nothing, the profile in the same call neither", { timeout: 120000 }, (t) => {
  const p = owned(t);
  for (const value of ["25", "24.5", "0", "soon", "25:00"]) {
    assert.notEqual(work(p, ["light", "--away", value]).status, 0, value);
    assert.equal(get(p, "trickster.mode"), null, value);
    assert.equal(get(p, "trickster.work"), null, value);
  }
  ok(p, "--away", "24");
  assert.equal(get(p, "trickster.mode"), "away");
});

test("a profile change never touches away: its mode, end and start stay", { timeout: 120000 }, (t) => {
  const p = owned(t);
  set(p, "trickster.mode", "turbo");
  ok(p, "--away", "3");
  assert.match(ok(p), /\bturbo\b/i, "turning away on keeps the profile of an old value");
  const before = away(p);
  ok(p, "light");
  assert.deepEqual(away(p), before);
  ok(p, "normal");
  assert.deepEqual(away(p), before);
});

test("neither a profile change nor --away off lifts the hold of an away whose time ran out", { timeout: 120000 }, (t) => {
  const p = owned(t);
  const ended = new Date(Date.now() - H).toISOString();
  set(p, "trickster.awayEndedAt", ended);
  ok(p, "light");
  assert.equal(get(p, "trickster.awayEndedAt"), ended);
  ok(p, "--away", "off");
  assert.equal(get(p, "trickster.awayEndedAt"), ended);
});

test("back ends away; from night it returns to work.default, from another profile that profile stays", { timeout: 120000 }, (t) => {
  const p = owned(t, { work: { default: "turbo" } });
  ok(p, "night", "--away", "open"); // #934: the profile alone starts no away
  back(p);
  assert.equal(get(p, "trickster.mode"), null);
  assert.match(ok(p), /\bturbo\b/i);
  ok(p, "light", "--away", "open");
  back(p);
  assert.equal(get(p, "trickster.mode"), null);
  assert.match(ok(p), /\blight\b/i);
});

test("skills: modes.md maps the owner's words to the command (value 4)", { timeout: 120000 }, () => {
  const modes = require("node:fs").readFileSync(path.join(ROOT, "skills", "orchestrate", "modes.md"), "utf8").replace(/\s+/g, " ");
  assert.match(modes, /gaming.{0,120}trickster work light|trickster work light.{0,120}gaming/i);
  assert.match(modes, /until 12.{0,120}--away 12:00|--away 12:00.{0,120}until 12/i);
  assert.match(modes, /\bbrb\b.{0,160}--away open|--away open.{0,160}\bbrb\b/i);
});

// --- who may change it -------------------------------------------------------------------------------------------

test("a subagent's `work` only prints: a profile or away change is refused and writes nothing", { timeout: 120000 }, (t) => {
  const p = owned(t);
  ok(p, "light", "--away", "3");
  const before = away(p);
  for (const args of [["turbo"], ["--away", "off"], ["--away", "open"], ["night"]]) {
    const run = work(p, args, { TRICKSTER_AGENT: "builder" });
    assert.notEqual(run.status, 0, args.join(" "));
    assert.match(run.stderr, /agent|owner/i, args.join(" "));
  }
  assert.equal(get(p, "trickster.work"), "light");
  assert.deepEqual(away(p), before);
  const print = work(p, [], { TRICKSTER_AGENT: "builder" });
  assert.equal(print.status, 0, print.stderr);
});

test("guard: a subagent's `trickster work <change>` and writes of trickster.work are blocked", { timeout: 120000 }, (t) => {
  const p = owned(t);
  const guard = (command) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")], { cwd: p.main, input: JSON.stringify({ cwd: p.main, agent_id: "a1", tool_name: "Bash", tool_input: { command } }), encoding: "utf8", windowsHide: true, env: env(p), timeout: 60000 }).status;
  assert.equal(guard("trickster work"), 0, "printing passes");
  assert.equal(guard("git config --get trickster.base"), 0, "another key passes");
  for (const command of ["trickster work turbo", "trickster work --away off", "trickster.cmd work night", "node bin/trickster.js work --away open",
    "git config trickster.work turbo",
    "trickster work --checks github", "git config --local trickster.builderCheckOn github"]) {
    assert.equal(guard(command), 2, command);
  }
});
