// #934 (docs/features/night-and-away.md, Test plan): a night run is the Normal profile, unattended until a clock
// time. "night run until HH:MM" sets the nightRun switch and nothing else: no Away, no `night` profile, no question;
// `trickster work night` sets the profile only. Real CLI and hooks in throwaway projects; the merge journey on the merge
// train fixture (fake gh, bare remote). Rules of the switch and the texts: test/lib/night-run-rules.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { templateSet } = require("../helpers/project");
const { chatProject, HOOK } = require("../helpers/switch-chat");
const { cli, seedState, entry, HOUR } = require("../helpers/switch");
const { train, say } = require("../helpers/merge-train");
const { trustDir } = require("../../scripts/lib/main-checkout");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const hhmm = (ms) => { const d = new Date(Date.now() + ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const work = (p, ...args) => cli(["work", ...args], p.wt, { ...p.env, TRICKSTER_AGENT: "" });
const ok = (p, ...args) => { const run = work(p, ...args); assert.equal(run.status, 0, `work ${args.join(" ")}: ${run.stdout}${run.stderr}`); return run.stdout; };
const key = (p, name) => { const run = spawnSync("git", ["config", "--local", "--get", `trickster.${name}`], { cwd: p.main, encoding: "utf8", windowsHide: true }); return run.status === 0 ? run.stdout.trim() : null; };
const noAway = (p, why) => assert.deepEqual([key(p, "mode"), key(p, "awayUntil"), key(p, "awayStarted")], [null, null, null], `${why}: no Away`);

test("\"night run until 12:00\" sets the nightRun switch only: work stays normal, away stays off, nothing is asked", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  const said = p.say("night run until 12:00").context;
  assert.match(said, /night run: until 12:00/);
  assert.doesNotMatch(said, /Away on|profile night|auto merge on\?|usage cap/i);
  noAway(p, "the phrase");
  assert.equal(key(p, "work"), null, "the profile is as it was");
  assert.deepEqual(Object.keys(p.saved()), ["nightRun"]);
  assert.equal(p.saved().nightRun.until, undefined, "it lapses by its own time, with no Away's end");
  const status = ok(p);
  assert.match(status, /^work: normal$/m);
  assert.match(status, /^away: off$/m);
  assert.match(status, /^night run: until 12:00$/m);
});

test("a night run keeps the clone's own profile: a clone on night stays on night", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  ok(p, "night");
  p.say("night run until 12:00");
  assert.equal(key(p, "work"), "night");
  noAway(p, "the clone's own profile");
  assert.match(ok(p), /^work: night$/m);
});

test("the phrase in plain Away sets the switch and leaves that Away as it is: no night profile, the same end", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  p.away();
  const until = key(p, "awayUntil");
  p.say("night run until 05:15");
  assert.equal(p.saved().nightRun.value, "05:15");
  assert.deepEqual([key(p, "work"), key(p, "awayUntil")], [null, until]);
});

test("`work night` sets the profile only: no Away, no switch, even with the night knob `until`", { timeout: 120000 }, (t) => {
  const p = chatProject(t, { work: { profiles: { night: { until: "07:30" } } } });
  const said = ok(p, "night");
  assert.equal(key(p, "work"), "night");
  noAway(p, "work night");
  assert.match(said, /^away: off$/m);
  assert.doesNotMatch(said, /night run: until/);
  p.unchanged("work night sets no switch");
});

test("the start's flags and the typed time are gone from `work`: refused, nothing written", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  for (const args of [["night", "--auto-merge", "on"], ["night", "--cap", "85"], ["night", "05:15"], ["--away", "3", "--auto-merge", "on"]]) {
    const run = work(p, ...args);
    assert.equal(run.status, 1, `${args.join(" ")}: ${run.stdout}${run.stderr}`);
    assert.match(run.stderr, /unexpected argument/, args.join(" "));
    assert.deepEqual([key(p, "work"), key(p, "awayCap")], [null, null], args.join(" "));
    noAway(p, args.join(" "));
  }
  p.unchanged("a refused call");
});

test("night run with auto merge on: a risky PR merges by --auto, a config PR waits, and after the time a risky PR waits again", { timeout: 120000 }, (t) => {
  const risky = { "scripts/hooks/guard.js": "// changed\n" };
  const p = train(t, [{ files: risky }, { files: { "trickster.config.json": "{}\n" } }, { files: { "scripts/hooks/other.js": "// changed\n" } }], { template: tpls });
  for (const n of [1, 2, 3]) p.fact(n, "verdict", "security-reviewer", { role: "security-reviewer", verdict: "APPROVED", sha: p.heads[n - 1] });
  const type = (prompt) => {
    const run = spawnSync(process.execPath, [HOOK], { cwd: p.wt, input: JSON.stringify({ hook_event_name: "UserPromptSubmit", session_id: "s1", cwd: p.wt, prompt }), encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDECODE: "1", CLAUDE_PROJECT_DIR: p.wt, TRICKSTER_AGENT: "" } });
    assert.equal(run.status, 0, run.stderr);
  };
  const auto = (n) => { p.asked(`${n} --auto`); return p.run("merge", [String(n), "--auto"], { env: p.env }); };
  const holds = (n, pattern) => { const run = auto(n); assert.equal(run.status, 1, say(run)); assert.match(say(run), pattern); assert.equal(p.states()[n], "OPEN"); };

  type("auto merge on");
  holds(1, /risky/i); // auto merge alone leaves a risky PR to the owner
  type(`night run until ${hhmm(2 * HOUR)}`);
  noAway(p, "the night run");
  const merged = auto(1);
  assert.equal(merged.status, 0, say(merged));
  assert.equal(p.states()[1], "MERGED");
  holds(2, /config or workflow change/);
  // the clock time passes: set 10 h ago, ended 5 h ago
  const end = hhmm(-5 * HOUR);
  seedState(trustDir(p.main), { autoMerge: entry("on"), nightRun: entry(end, 10) });
  holds(3, new RegExp(`night run: off \\(lapsed at ${end}\\)`));
  assert.doesNotMatch(ok(p), /night run: until/);
});

test("guards: \"night run off\" clears the switch; plain Away still holds; the old mode `night` still reads as Away", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  p.say("night run until 12:00");
  p.say("night run off");
  assert.equal(p.saved()?.nightRun, undefined);
  const away = chatProject(t);
  away.away();
  assert.match(away.say("switch localGate off").context, /^Nothing set: .*Away/);
  const old = chatProject(t);
  old.git("config", "--local", "trickster.mode", "night");
  assert.match(ok(old), /^away: on/m);
});
