// #1072 (docs/specs/night-run.md, values 1-4, 7, 8; feedback issue 533): a night is Away with a longer timer and a weekly cap; the
// start asks "auto merge on?" and the cap, the answer lapses with that Away or night; typed `auto merge` and `night run` pass in
// Away; only the owner starts. The merges themselves: test/merge/night-run.test.js. Real CLI, hooks and git config in throwaway
// projects (spaces and non-ASCII letters in the path); every child ends before its test does.
// Choices of these tests (the spec leaves them): the start is `trickster work night [HH:MM] [--auto-merge on|off] [--cap <pct>]`, also
// `work --away <t> --auto-merge on|off`; it prints `night run: until HH:MM`; the cap is the git key trickster.awayCap; the answer is
// the `autoMerge` entry { value, at, by, until: <the Away's end, ISO> }, the start's nightRun entry carries `until` the same way;
// the phrase "night run until T" starts or turns Away into a night and its answer holds "auto merge on?".
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN } = require("../helpers/project");
const { chatProject } = require("../helpers/switch-chat");
const { cli, entry } = require("../helpers/switch");

const DAY = 24 * 3600e3;
const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const work = (p, args, env = {}) => cli(["work", ...args], p.wt, { TRICKSTER_AGENT: "", ...env });
const ok = (p, ...args) => { const run = work(p, args); assert.equal(run.status, 0, `work ${args.join(" ")}: ${run.stdout}${run.stderr}`); return run.stdout; };
const key = (p, name) => { const run = spawnSync("git", ["config", "--local", "--get", name], { cwd: p.main, encoding: "utf8", windowsHide: true }); return run.status === 0 ? run.stdout.trim() : null; };
const back = (p) => { // the owner's whole message "back", through the real hook
  const run = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "guided-collab.js")], { cwd: p.main, input: JSON.stringify({ cwd: p.main, prompt: "back" }), encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_AGENT: "" }, timeout: 60000 });
  assert.equal(run.status, 0, run.stderr);
};
/** the ISO time is the first `hh:mm` local time after `from` (so at most 24 h away) */
const firstAfter = (iso, hh, mm, from = Date.now()) => {
  const at = new Date(iso);
  assert.ok(Number.isFinite(at.getTime()), `a time: ${iso}`);
  assert.deepEqual([at.getHours(), at.getMinutes()], [hh, mm], `${iso} local time`);
  assert.ok(at.getTime() > from && at.getTime() - from <= DAY, `${iso} is within the next 24 h`);
};
const night = (p, ...extra) => ok(p, "night", ...extra);

test("knobs: an old config without until and weeklyCap loads; until is HH:MM, weeklyCap 50-100; the night defaults carry both (value 8)", { timeout: 240000 }, () => {
  const { validateConfig, withDefaults, FORMAT } = lib("config");
  const raw = (night) => ({ version: FORMAT, trickster: PIN, work: { profiles: { night } } });
  assert.deepEqual(validateConfig(raw({ builders: 2 })), [], "no migration, no repair: an absent key is valid");
  assert.equal(withDefaults(raw({ builders: 2 })).work.profiles.night.until, "12:00");
  for (const until of ["00:00", "06:30", "23:59"]) assert.deepEqual(validateConfig(raw({ until })), [], until);
  for (const weeklyCap of [50, 85, 100]) assert.deepEqual(validateConfig(raw({ weeklyCap })), [], String(weeklyCap));
  for (const [name, bad] of [["until", "24:00"], ["until", "6:30"], ["until", "noon"], ["until", 1200], ["weeklyCap", 49], ["weeklyCap", 101], ["weeklyCap", 85.5], ["weeklyCap", "85"]]) {
    assert.ok(validateConfig(raw({ [name]: bad })).some((line) => line.startsWith(`work.profiles.night.${name}: `)), `${name} ${bad}`);
  }
  const got = withDefaults(raw({ until: "06:30", weeklyCap: 70 })).work.profiles.night;
  assert.deepEqual([got.until, got.weeklyCap], ["06:30", 70]);
  assert.equal(withDefaults(raw({ until: "06:30" })).work.profiles.light.until, undefined, "only night carries them");
});

test("work night: Away on, profile night, ends at the first knob `until` (12:00, not modes.morning 08:00), prints the end; a typed time wins", { timeout: 240000 }, (t) => {
  const p = chatProject(t);
  assert.match(night(p), /night run: until 12:00/);
  assert.deepEqual([key(p, "trickster.mode"), key(p, "trickster.work")], ["away", "night"]);
  firstAfter(key(p, "trickster.awayUntil"), 12, 0);
  assert.match(ok(p), /away: on, until/);
  assert.match(night(p, "05:15"), /night run: until 05:15/, "the typed time replaces the knob");
  firstAfter(key(p, "trickster.awayUntil"), 5, 15);
  const own = chatProject(t, { work: { profiles: { night: { until: "06:30" } } } });
  assert.match(night(own), /night run: until 06:30/, "the knob is the default end");
  firstAfter(key(own, "trickster.awayUntil"), 6, 30);
});

test("a night's end is at most 24 h away: 23:59 and a time equal to now both end within the next 24 h", { timeout: 240000 }, (t) => {
  const p = chatProject(t);
  const clock = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  for (const time of ["23:59", clock(Date.now())]) {
    const before = Date.now();
    night(p, time);
    const end = Date.parse(key(p, "trickster.awayUntil"));
    assert.ok(end > before && end <= Date.now() + DAY, `${time}: ${new Date(end).toISOString()}`);
  }
});

test("the start answers: --auto-merge on --cap 85 stores the answer with the Away's end, the cap with the record and the night run entry", { timeout: 240000 }, (t) => {
  const p = chatProject(t);
  night(p, "--auto-merge", "on", "--cap", "85");
  const end = Date.parse(key(p, "trickster.awayUntil"));
  const saved = p.saved();
  assert.deepEqual([saved.autoMerge.value, saved.autoMerge.by], ["on", "owner"]);
  assert.equal(Date.parse(saved.autoMerge.until), end, "the answer ends with the Away");
  assert.equal(saved.nightRun.value, "12:00", "the start sets nightRun the same way (a night only)");
  assert.equal(Date.parse(saved.nightRun.until), end);
  assert.equal(key(p, "trickster.awayCap"), "85", "the cap is part of the Away record");
  assert.match(p.run(["autoMerge"]).stdout, /auto merge: on/);
  const plain = chatProject(t);
  ok(plain, "--away", "3", "--auto-merge", "on");
  assert.equal(Date.parse(plain.saved().autoMerge.until), Date.parse(key(plain, "trickster.awayUntil")), "plain Away asks it too");
  assert.equal(plain.saved().nightRun, undefined, "a night only");
  assert.equal(key(plain, "trickster.work"), null);
  const no = chatProject(t);
  night(no, "--auto-merge", "off", "--cap", "70");
  assert.match(no.run(["autoMerge"]).stdout, /auto merge: off/);
  assert.equal(key(no, "trickster.awayCap"), "70");
});

test("a bad answer starts nothing: auto merge maybe, a cap under 50 or over 100 or not a number", { timeout: 240000 }, (t) => {
  const control = chatProject(t);
  night(control, "--auto-merge", "on", "--cap", "85"); // the flags exist: a refusal below is of the value, not of an unknown flag
  const p = chatProject(t);
  for (const [args, value] of [[["--auto-merge", "maybe"], "maybe"], [["--cap", "49"], "49"], [["--cap", "101"], "101"], [["--cap", "lots"], "lots"], [["--auto-merge", "on", "--cap", "10"], "10"]]) {
    const run = work(p, ["night", ...args]);
    assert.equal(run.status, 1, `${args}: ${run.stdout}${run.stderr}`);
    assert.ok(run.stderr.includes(value), `${args}: the refusal names the value: ${run.stderr}`);
    assert.doesNotMatch(run.stderr, /unexpected argument/, `${args}: a known flag`);
  }
  assert.deepEqual([key(p, "trickster.mode"), key(p, "trickster.work"), key(p, "trickster.awayCap")], [null, null, null]);
  p.unchanged("a refused start");
});

test("an answer past its `until` reads as the default in every reader; before it, as the answer (value 2)", { timeout: 240000 }, (t) => {
  const p = chatProject(t);
  const { get, switchLine } = lib("switches");
  const AM = require(path.join(ROOT, "scripts", "ship", "auto-merge"));
  p.seed({ autoMerge: { ...entry("on"), until: new Date(Date.now() + 3600e3).toISOString() } });
  assert.equal(get(p.main, "autoMerge").value, "on");
  assert.doesNotThrow(() => AM.enabled({ root: p.main }));
  p.seed({ autoMerge: { ...entry("on", 5), until: new Date(Date.now() - 1000).toISOString() } });
  assert.equal(get(p.main, "autoMerge").value, "off", "the reader's value");
  assert.match(switchLine(p.main, "autoMerge"), /auto merge: off/, "the printed line");
  assert.match(p.run([]).stdout, /autoMerge: off \(default off\)(?! \*)/, "the list");
  assert.throws(() => AM.enabled({ root: p.main }), /autoMerge is off/, "--auto");
});

test("the end of Away, by the CLI, by `back` or by its time, removes every until entry, the cap and the night profile; a typed answer stays", { timeout: 240000 }, (t) => {
  const p = chatProject(t);
  const gone = (why) => {
    assert.deepEqual([p.saved()?.autoMerge, p.saved()?.nightRun], [undefined, undefined], `${why}: entries`);
    assert.deepEqual([key(p, "trickster.mode"), key(p, "trickster.work"), key(p, "trickster.awayCap")], [null, null, null], `${why}: keys`);
  };
  night(p, "--auto-merge", "on", "--cap", "85");
  ok(p, "--away", "off");
  gone("work --away off");
  night(p, "--auto-merge", "on", "--cap", "85");
  back(p);
  gone("back");
  night(p, "--auto-merge", "on", "--cap", "85");
  const config = lib("config").loadConfig(p.main);
  assert.equal(lib("workflow-mode").currentMode(p.main, config, Date.parse(key(p, "trickster.awayUntil")) + 1000), "Normal", "the night's time ran out");
  gone("its time");
  const typed = chatProject(t);
  typed.away();
  assert.match(typed.say("auto merge on").context, /auto merge: on/);
  ok(typed, "--away", "off");
  assert.equal(typed.saved().autoMerge.value, "on", "a typed auto merge on stays until the owner types off");
});

test("typed in Away: auto merge on passes, a looser row is held, lane approval and dashboard restart stay held; restart keeps it all (value 3)", { timeout: 240000 }, (t) => {
  const p = chatProject(t);
  night(p, "--auto-merge", "off", "--cap", "85");
  assert.match(p.say("auto merge on").context, /auto merge: on/);
  assert.equal(p.saved().autoMerge.until, undefined, "typed: no end");
  for (const prompt of ["switch localGate off", "switch dashboardStart off"]) assert.match(p.say(prompt).context, /^Nothing set: .*Away/, prompt);
  const WM = lib("workflow-mode"), config = lib("config").loadConfig(p.main);
  for (const what of ["approve", "restart", "merge"]) assert.match(WM.awayHold(p.main, config, what) || "", /Away/, `${what} stays held in a night`);
  assert.match(ok(p), /away: on, until/, "a fresh process reads the same night");
  assert.equal(p.saved().autoMerge.value, "on");
});

test("the phrase \"night run until T\" starts a night, or turns plain Away into one; it asks auto merge on?", { timeout: 240000 }, (t) => {
  const p = chatProject(t);
  const said = p.say("night run until 12:00").context;
  assert.match(said, /auto merge on\?/i, "the answer holds the question");
  assert.deepEqual([key(p, "trickster.mode"), key(p, "trickster.work")], ["away", "night"]);
  firstAfter(key(p, "trickster.awayUntil"), 12, 0);
  assert.equal(p.saved().nightRun.value, "12:00");
  const plain = chatProject(t);
  plain.away();
  assert.match(plain.say("night run until 05:15").context, /auto merge on\?/i);
  assert.equal(key(plain, "trickster.work"), "night", "plain Away became a night");
  firstAfter(key(plain, "trickster.awayUntil"), 5, 15);
  const agent = chatProject(t);
  agent.say("night run until 12:00", { agent_id: "builder-1", agent_type: "trickster:builder" });
  assert.equal(key(agent, "trickster.mode"), null, "a subagent's message starts nothing");
});

test("an agent cannot start a night, answer its question or set a switch: by env or by the call log; nothing is written", { timeout: 240000 }, (t) => {
  const p = chatProject(t);
  p.agentCalled(5);
  for (const [args, env] of [[["night"], { CLAUDECODE: "1" }], [["night", "--auto-merge", "on", "--cap", "85"], { CLAUDECODE: "1" }], [["night", "--auto-merge", "on"], { TRICKSTER_AGENT: "builder" }], [["--away", "3", "--auto-merge", "on"], { TRICKSTER_AGENT: "builder" }]]) {
    const run = work(p, args, env);
    assert.equal(run.status, 1, `${args}: ${run.stdout}${run.stderr}`);
    assert.match(run.stderr, /subagent/, `${args}: refused as a subagent, not as a bad flag`);
  }
  assert.equal(key(p, "trickster.mode"), null);
  const set = cli(["switch", "autoMerge", "on"], p.wt, { TRICKSTER_AGENT: "builder" });
  assert.equal(set.status, 1);
  p.unchanged("an agent's attempts");
});

test("work stays ask-listed on every call: no new rule is added for --auto-merge (value 4)", { timeout: 240000 }, () => {
  const { ASK } = require(path.join(ROOT, "scripts", "install", "plugin-settings"));
  const own = JSON.parse(fs.readFileSync(path.join(ROOT, ".claude", "settings.json"), "utf8")).permissions.ask;
  for (const rule of ["Bash(trickster work:*)", "PowerShell(trickster work:*)", "Bash(node *trickster* work*)"]) assert.ok(ASK.includes(rule) && own.includes(rule), rule);
  assert.ok(![...ASK, ...own].some((rule) => /auto-merge/.test(rule)), "no flag-specific rule");
});

test("two clones are independent: a night and its answer in one leave the other alone", { timeout: 240000 }, (t) => {
  const a = chatProject(t), b = chatProject(t);
  night(a, "--auto-merge", "on", "--cap", "85");
  assert.match(ok(b), /away: off/);
  assert.match(b.run(["autoMerge"]).stdout, /auto merge: off/);
  assert.equal(key(b, "trickster.awayCap"), null);
  assert.match(a.run(["autoMerge"]).stdout, /auto merge: on/);
});

test("words: modes.md asks \"auto merge on?\" and names the flags; night is a kind of Away; guided-collab no longer says never merge while Away", { timeout: 60000 }, () => {
  const modes = fs.readFileSync(path.join(ROOT, "skills", "orchestrate", "modes.md"), "utf8");
  for (const text of ["auto merge on?", "--auto-merge", "--cap"]) assert.ok(modes.includes(text), `modes.md names ${text}`);
  assert.ok(fs.readFileSync(path.join(ROOT, "skills", "orchestrate", "notice.md"), "utf8").includes("awayCap"), "the slots read a night's cap from its record");
  assert.doesNotMatch(modes, /Night is not a mode/, "night is a kind of Away with a cap");
  assert.doesNotMatch(modes, /until `modes\.morning`\)/, "night ends at the knob until");
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, "scripts", "hooks", "guided-collab.js"), "utf8"), /never merge while Away/i);
});

test("the night run words are true: no reply says the work mode stays Normal; an unreadable `until` reads as the default", { timeout: 240000 }, (t) => {
  const p = chatProject(t);
  const said = p.say("night run until 12:00").context;
  assert.doesNotMatch(said, /stays Normal/, "a night is Away on profile night");
  assert.match(said, /profile night/);
  assert.doesNotMatch(lib("switches").SWITCHES.find((row) => row.name === "nightRun").looser, /stays Normal/);
  const { get } = lib("switches");
  for (const until of ["soon", "", null, 12]) {
    p.seed({ autoMerge: { ...entry("on"), until } });
    assert.equal(get(p.main, "autoMerge").value, "off", `until ${JSON.stringify(until)} reads as off`);
  }
});
