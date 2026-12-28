// Journey owner switches from chat (#998, docs/features/safety.md, Test plan): the owner's whole message sets one switch
// through the real hook, answers the verb's own two lines, and nothing else changes anything. Real payloads against throwaway
// projects (spaces and non-ASCII letters in the path). Words: test/unit/switch-chat-words.test.js; guards and the verb in a terminal:
// switches-from-chat-guards.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chatProject, lines } = require("../helpers/switch-chat");
const { entry } = require("../helpers/switch");

const said = (p, prompt, extra, opts) => { const done = p.say(prompt, extra, opts); assert.equal(done.status, 0, `${prompt}: ${done.stderr}`); return done.context; };
/** the answer holds both lines of the verb for the switch at `value` */
const answers = (context, name, value) => {
  const { first, second } = lines(name, value);
  assert.ok(context.includes(first), `${JSON.stringify(first)} in ${JSON.stringify(context)}`);
  if (second) assert.ok(context.includes(second), `${JSON.stringify(second)} in ${JSON.stringify(context)}`);
  else assert.ok(!/(looser|stricter):/.test(context), context);
};

test("auto merge on: the hook sets it, answers the verb's lines, the verb lists it set, the fact says chat; off restores the default", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  answers(said(p, "auto merge on"), "autoMerge", "on");
  assert.equal(p.saved().autoMerge.value, "on"); assert.equal(p.saved().autoMerge.by, "owner");
  assert.match(p.run(["autoMerge"]).stdout, /auto merge: on/);
  assert.match(p.run([]).stdout, /autoMerge: on \(default off\) \*/);
  const facts = p.setFacts();
  assert.equal(facts.length, 1); assert.deepEqual([facts[0].data.name, facts[0].data.from, facts[0].data.to, facts[0].data.by, facts[0].data.via], ["autoMerge", "off", "on", "owner", "chat"]);
  answers(said(p, "auto merge off"), "autoMerge", "off");
  assert.equal(p.saved()?.autoMerge, undefined, "off is the default: no entry");
  assert.match(p.run(["autoMerge"]).stdout, /auto merge: off/);
});

test("auto merge on is an alias of switch autoMerge on: one state, one fact, whichever way it is said", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  said(p, "auto merge on");
  const once = fs.readFileSync(p.file, "utf8");
  answers(said(p, "switch autoMerge on"), "autoMerge", "on");
  assert.equal(fs.readFileSync(p.file, "utf8"), once, "the same value again changes nothing");
  assert.equal(p.setFacts().length, 1);
  p.seed({});
  answers(said(p, "switch autoMerge on"), "autoMerge", "on");
  assert.equal(p.saved().autoMerge.value, "on");
});

test("night run until HH:MM sets nightRun, night run off clears it; a night run that is over lapses by itself", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  answers(said(p, "night run until 12:00"), "nightRun", "12:00");
  assert.equal(p.saved().nightRun.value, "12:00");
  assert.match(p.run(["nightRun"]).stdout, /night run: until 12:00/);
  answers(said(p, "night run off"), "nightRun", "off");
  assert.equal(p.saved()?.nightRun, undefined);
  p.seed({ nightRun: entry("12:00", 48) });
  assert.match(p.run(["nightRun"]).stdout, /night run: off \(lapsed at 12:00\)/);
});

test("switch <name> <value> sets any row, a stricter row says stricter, clear restores the default and says no second line", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  answers(said(p, "switch approvalCarry off"), "approvalCarry", "off");
  assert.equal(p.saved().approvalCarry.value, "off");
  answers(said(p, "switch localGate off"), "localGate", "off");
  answers(said(p, "Switch APPROVALCARRY clear"), "approvalCarry", "on");
  assert.equal(p.saved().approvalCarry, undefined); assert.equal(p.saved().localGate.value, "off");
  answers(said(p, "switch localGate clear."), "localGate", "on");
  assert.deepEqual(p.saved() || {}, {}, "every switch is back at its default");
});

test("a bad value, an unknown name, a config key and a gate answer one line and change nothing", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  const one = (prompt) => { const context = said(p, prompt); assert.ok(context.trim() && !/\n/.test(context.trim()), `one line for ${prompt}: ${JSON.stringify(context)}`); return context; };
  assert.match(one("switch autoMerge maybe"), /autoMerge takes on\|off/);
  assert.match(one("switch nightRun 25:99"), /nightRun takes HH:MM/);
  assert.match(one("switch heavySlots 3"), /heavySlots is a config key, not a switch/);
  one("switch secretScan off"); one("switch protectedBranches off"); one("switch turbo on");
  for (const prompt of ["night run until 9pm", "night run until 24:00", "night run until 12"]) { said(p, prompt); p.unchanged(prompt); }
  p.unchanged("after every refusal");
});

test("Away holds the loosening direction only (#1072 value 3): a looser safety row waits; dashboardStart off, auto merge on, off, clear and a stricter row pass", { timeout: 180000 }, (t) => {
  const p = chatProject(t);
  p.seed({ autoMerge: entry("on"), localGate: entry("off") });
  p.away();
  assert.match(said(p, "switch localGate off"), /^Nothing set: .*Away/);
  answers(said(p, "switch dashboardStart off"), "dashboardStart", "off"); // no safety check (#1417)
  assert.equal(p.saved().dashboardStart.value, "off");
  answers(said(p, "switch approvalCarry off"), "approvalCarry", "off");
  answers(said(p, "auto merge off"), "autoMerge", "off");
  answers(said(p, "switch localGate clear"), "localGate", "on");
  assert.equal(p.saved().approvalCarry.value, "off"); assert.equal(p.saved().autoMerge, undefined); assert.equal(p.saved().localGate, undefined);
  answers(said(p, "auto merge on"), "autoMerge", "on");
  assert.equal(p.saved().autoMerge.value, "on", "the owner's typed auto merge on passes in Away (issue 533)");
  assert.equal(p.saved().autoMerge.until, undefined, "a typed one has no end: it stays after Away");
});

test("a busy lock answers 'Switch not set: busy. Say it again.'; said again with the lock gone it is set", { timeout: 240000 }, (t) => {
  const p = chatProject(t);
  p.seed({});
  const lock = `${p.file}.lock`;
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  t.after(() => fs.rmSync(lock, { force: true }));
  assert.equal(said(p, "auto merge on"), "Switch not set: busy. Say it again.");
  assert.equal(p.saved()?.autoMerge, undefined);
  fs.rmSync(lock, { force: true });
  answers(said(p, "auto merge on"), "autoMerge", "on");
});

test("each clone keeps its own switches; the base checkout and a worktree of one project share them", { timeout: 180000 }, (t) => {
  const first = chatProject(t), second = chatProject(t);
  assert.notEqual(first.main, second.main);
  answers(said(first, "auto merge on", {}, { dir: first.main }), "autoMerge", "on");
  assert.equal(first.saved().autoMerge.value, "on"); assert.equal(second.saved(), null, "the other clone is untouched");
  assert.match(first.run(["autoMerge"], {}, first.wt).stdout, /auto merge: on/, "the worktree reads the clone's state");
  answers(said(second, "night run until 06:30", {}, { dir: second.wt }), "nightRun", "06:30");
  assert.equal(first.saved().nightRun, undefined);
});
