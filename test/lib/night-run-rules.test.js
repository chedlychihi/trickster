// #1491 (docs/specs/one-away.md; replaces the nightRun switch's rules of #934): a "night run" phrase starts Away and does
// the same. The state itself: test/lib/one-away-mode.test.js; the merges: test/merge/night-run.test.js. Real hooks and git
// config in throwaway projects (spaces and non-ASCII letters in the path); every child ends before its test does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { chatProject } = require("../helpers/switch-chat");
const { entry } = require("../helpers/switch");

const DAY = 24 * 3600e3;
const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const away = (p, now) => lib("workflow-mode").away(p.main, now);

test("a night run's end is at most 24 h away: 23:59 and a time equal to now are on now", { timeout: 120000 }, (t) => {
  const d = new Date();
  for (const time of ["23:59", `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`]) {
    const p = chatProject(t);
    p.say(`night run until ${time}`);
    const state = away(p);
    assert.ok(state && !state.over, time);
    assert.ok(state.until - Date.now() <= DAY, time);
    assert.equal(away(p, Date.now() + DAY).over, true, time);
  }
});

test("an answer past its `until` reads as the default in every reader; before it, as the answer; an unreadable `until` too", { timeout: 240000 }, (t) => {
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
  for (const until of ["soon", "", null, 12]) {
    p.seed({ autoMerge: { ...entry("on"), until } });
    assert.equal(get(p.main, "autoMerge").value, "off", `until ${JSON.stringify(until)} reads as off`);
  }
});

test("a night run needs no more to end than \"back\", which keeps a typed auto merge", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  p.say("night run until 12:00");
  p.say("auto merge on");
  p.say("back");
  assert.equal(away(p), null);
  assert.equal(p.saved().autoMerge?.value, "on");
});

test("an agent cannot start a night run: nothing is written", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  p.say("night run until 12:00", { agent_id: "builder-1", agent_type: "trickster:builder" });
  assert.equal(away(p), null);
  p.unchanged("an agent's attempt");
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
  assert.ok(away(a));
  assert.equal(away(b), null);
  b.unchanged("the other clone");
});
