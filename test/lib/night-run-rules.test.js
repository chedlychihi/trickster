// #934 (docs/specs/night-run-stays-normal-not-away.md; replaces the night-as-Away rules of #1072): a night run is the
// nightRun switch on the clone's own profile, lapsing by itself; it holds nothing as Away does and needs no end step. The
// night knobs stay valid, unread. The journeys: test/lib/night-stays-normal.test.js, test/merge/night-run.test.js. Real CLI,
// hooks and git config in throwaway projects (spaces and non-ASCII letters in the path); every child ends before its test does.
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

test("a night run's end is at most 24 h away: 23:59 and a time equal to now are on now, over in 24 h, and start no Away", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  const { nightOn } = lib("switches");
  const d = new Date();
  for (const time of ["23:59", `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`]) {
    p.say(`night run until ${time}`);
    assert.equal(key(p, "trickster.mode"), null, time);
    assert.equal(nightOn(p.main), true, time);
    assert.equal(nightOn(p.main, Date.now() + DAY), false, time);
  }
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

test("a night run needs no end step: ending Away keeps nightRun and a typed auto merge; an older start's `until` entry still lapses", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  for (const end of [() => ok(p, "--away", "off"), () => back(p)]) {
    p.away();
    p.say("night run until 12:00");
    p.say("auto merge on");
    end();
    assert.equal(key(p, "trickster.mode"), null);
    assert.deepEqual([p.saved().nightRun?.value, p.saved().autoMerge?.value], ["12:00", "on"]);
  }
  p.away(); // an entry an older version bound to its Away
  p.seed({ autoMerge: { ...entry("on"), until: key(p, "trickster.awayUntil") } });
  ok(p, "--away", "off");
  assert.equal(p.saved()?.autoMerge, undefined);
});

test("a night run holds nothing as Away does: approve, restart, merge and a looser switch are not held", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  p.say("night run until 12:00");
  const WM = lib("workflow-mode"), config = lib("config").loadConfig(p.main);
  for (const what of ["approve", "restart", "merge", "switch"]) assert.equal(WM.awayHold(p.main, config, what) || "", "", what);
  assert.doesNotMatch(p.say("switch dashboardStart off").context, /^Nothing set/);
});

test("an agent cannot start a night run, choose the night profile or set a switch: nothing is written", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  p.say("night run until 12:00", { agent_id: "builder-1", agent_type: "trickster:builder" });
  p.agentCalled(5);
  for (const env of [{ CLAUDECODE: "1" }, { TRICKSTER_AGENT: "builder" }]) {
    const run = work(p, ["night"], env);
    assert.equal(run.status, 1, `${run.stdout}${run.stderr}`);
    assert.match(run.stderr, /subagent/);
  }
  assert.deepEqual([key(p, "trickster.mode"), key(p, "trickster.work")], [null, null]);
  assert.equal(cli(["switch", "nightRun", "12:00"], p.wt, { TRICKSTER_AGENT: "builder" }).status, 1);
  p.unchanged("an agent's attempts");
});

test("an old version's night still running ends whole: \"back\" and its time leave no night key and no bound switch", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  const WM = lib("workflow-mode"), config = lib("config").loadConfig(p.main);
  const lapse = () => WM.currentMode(p.main, config, Date.parse(key(p, "trickster.awayUntil")) + 1000);
  for (const [how, end] of [["back", () => back(p)], ["its time", lapse]]) {
    p.away();
    p.git("config", "--local", "trickster.work", "night");
    p.git("config", "--local", "trickster.awayCap", "85");
    const bound = (value) => ({ ...entry(value), until: key(p, "trickster.awayUntil") });
    p.seed({ autoMerge: bound("on"), nightRun: bound("12:00") });
    end();
    assert.deepEqual([key(p, "trickster.mode"), key(p, "trickster.work"), key(p, "trickster.awayUntil"), key(p, "trickster.awayCap")], [null, null, null, null], how);
    assert.deepEqual([p.saved()?.autoMerge, p.saved()?.nightRun], [undefined, undefined], how);
  }
});

test("work stays ask-listed on every call, with no flag-specific rule", { timeout: 240000 }, () => {
  const { ASK } = require(path.join(ROOT, "scripts", "install", "plugin-settings"));
  const own = JSON.parse(fs.readFileSync(path.join(ROOT, ".claude", "settings.json"), "utf8")).permissions.ask;
  for (const rule of ["Bash(trickster work:*)", "PowerShell(trickster work:*)", "Bash(node *trickster* work*)"]) assert.ok(ASK.includes(rule) && own.includes(rule), rule);
  assert.ok(![...ASK, ...own].some((rule) => /auto-merge/.test(rule)), "no flag-specific rule");
});

test("two clones are independent: a night run in one leaves the other alone", { timeout: 120000 }, (t) => {
  const a = chatProject(t), b = chatProject(t);
  a.say("night run until 12:00");
  assert.equal(key(a, "trickster.mode"), null);
  assert.match(ok(a), /night run: until 12:00/);
  assert.doesNotMatch(ok(b), /night run: until/);
  b.unchanged("the other clone");
});

test("words: a night run is its own rule entry; no text starts it as Away, asks its start questions or reads a night's cap", { timeout: 120000 }, () => {
  const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8");
  const modes = read("skills", "orchestrate", "modes.md");
  assert.ok(modes.includes("- **Night run**"), "modes.md has a Night run entry");
  const own = modes.slice(modes.indexOf("- **Night run**"));
  for (const text of ["nightRun", "autoMerge"]) assert.ok(own.includes(text), `the entry names ${text}`);
  assert.doesNotMatch(modes, /auto merge on\?|--auto-merge|--cap\b|awayCap|way into Away|kind of Away|the night's `until`/i);
  assert.doesNotMatch(read("skills", "orchestrate", "notice.md"), /awayCap|night's own/, "the cap is modes.usageCap in every mode");
  assert.doesNotMatch(read("skills", "orchestrate", "batch.md"), /kind of Away/i);
  for (const parts of [["skills", "session-end", "SKILL.md"], ["scripts", "hooks", "guided-collab.js"]]) {
    assert.match(read(...parts), /Night run until [^/"]+\/\s+Away for 1 h \/ 3 h \/ 5 h(?!\s+\/)/, parts.join("/"));
  }
  assert.doesNotMatch(read("scripts", "hooks", "guided-collab.js"), /auto merge on\?|weekly cap|never merge while Away/i);
  assert.match(read("rules", "feature-spec.md"), /night run or Away/i);
  assert.doesNotMatch(read("README.md"), /kind of Away|a night sets it|Away or night/i);
  assert.match(own, /At its end time start nothing new and merge nothing until the owner's next message/); // after it only risky merges stop by code
});

test("the nightRun switch's words are true: no Away, no night profile; an unreadable `until` reads as the default", { timeout: 120000 }, (t) => {
  assert.doesNotMatch(lib("switches").SWITCHES.find((row) => row.name === "nightRun").looser, /Away|profile night|starts a night/i);
  const p = chatProject(t);
  const { get } = lib("switches");
  for (const until of ["soon", "", null, 12]) {
    p.seed({ autoMerge: { ...entry("on"), until } });
    assert.equal(get(p.main, "autoMerge").value, "off", `until ${JSON.stringify(until)} reads as off`);
  }
});
