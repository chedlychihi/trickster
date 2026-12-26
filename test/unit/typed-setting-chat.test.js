// Journey typed (#1417, docs/specs/typed-setting-at-night.md part A, Test plan): the owner's whole message `set <key> <value>` or
// `work <profile>` applies through the real chat hook unless it loosens a safety check. One payload on stdin per message, temp
// projects only (their own settings.json and git keys, never this clone's).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, templateSet } = require("../helpers/project");
const { chatProject, HOOK } = require("../helpers/switch-chat");

const tpls = templateSet();
test.after(() => { tpls.check(); tpls.dispose(); });

const DONE = "Done by the hook: run nothing.";
const SHIPS = "Trickster now also ships by itself.";

/** A chat project: p.said(line) = the reply; p.value(key) the clone's own value; p.own(key, value) writes it; p.night() */
function typed(t, config = {}, profile) {
  const p = chatProject(t, { template: tpls, ...config });
  const settings = path.join(p.trust, "settings.json");
  if (profile) p.git("config", "--local", "trickster.work", profile);
  p.settings = () => (fs.existsSync(settings) ? JSON.parse(fs.readFileSync(settings, "utf8")) : {});
  p.value = (key) => p.settings()[key]?.value;
  p.own = (values) => {
    fs.mkdirSync(p.trust, { recursive: true });
    fs.writeFileSync(settings, JSON.stringify(Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value, at: new Date().toISOString(), by: "owner" }]))));
  };
  p.said = (line, extra) => { const done = p.say(line, extra); assert.equal(done.status, 0, `${line}: ${done.stderr}`); return done.context; };
  p.night = () => { p.said("night run until 12:00"); assert.equal(p.saved()?.nightRun?.value, "12:00", "night run on"); };
  p.profile = () => spawnSync("git", ["config", "--local", "--get", "trickster.work"], { cwd: p.main, encoding: "utf8", windowsHide: true }).stdout.trim();
  return p;
}
const NIGHT = /^Not set: .+ loosens a check during a night run\. Type "night run off", or send it again after 12:00\.$/s;
/** refused at night: the night text, and the clone's settings are as before */
const refused = (p, line, text = NIGHT) => {
  const before = JSON.stringify(p.settings());
  assert.match(p.said(line), text, line);
  assert.equal(JSON.stringify(p.settings()), before, `${line}: nothing written`);
};
const passes = (p, line) => assert.ok(p.said(line).includes(DONE), `${line} passes: ${JSON.stringify(p.said(line))}`);

test("applies builders 0 to 1 at night, after an agent call, and says trickster now ships by itself", { timeout: 120000 }, (t) => {
  const p = typed(t, {}, "light");
  p.night();
  p.agentCalled(5);
  const reply = p.said("set work.builders 1");
  assert.match(reply, /builders.*: 0 -> 1\. Done by the hook: run nothing\./);
  assert.ok(reply.includes(SHIPS), reply);
  const entry = p.settings()["work.profiles.light.builders"];
  assert.deepEqual([entry?.value, entry?.by], [1, "owner"]);
  assert.ok(!Number.isNaN(Date.parse(entry.at)), "the entry has its time");
  assert.equal(p.setFacts().length, 1, "a typed setting writes no switch fact: only the night run's");
  const second = p.said("trickster set work.builders 2.");
  assert.match(second, /1 -> 2\. Done by the hook/, "the `trickster ` prefix and a final dot");
  assert.ok(!second.includes(SHIPS), "already shipping");
});

test("passes a changed usage limit at night, up or off", { timeout: 120000 }, (t) => {
  const p = typed(t);
  p.night();
  assert.match(p.said("set modes.usageCap 95"), /85 -> 95\. Done by the hook/);
  assert.equal(p.value("modes.usageCap"), 95);
  assert.match(p.said("set modes.usageCap off"), /95 -> off\. Done by the hook/);
  assert.equal(p.value("modes.usageCap"), "off");
  passes(p, "set heavySlots 3");
  assert.equal(p.value("heavySlots"), 3);
});

test("refuses a looser value, an unknown key and a looser switch at night; says set's own error for a bad key or value", { timeout: 120000 }, (t) => {
  const p = typed(t);
  p.night();
  refused(p, "set work.builderCheck none");
  refused(p, "set work.builderCheck related");
  refused(p, "set work.profiles.normal.specCases warn");
  refused(p, "set work.nonsense 1", /^Not set: .*nonsense.*unknown key/);
  refused(p, "set work.builders 99", /^Not set: .*builders/);
  for (const line of ["switch localGate off", "switch autoLook on", "switch riskyMerge on"]) {
    assert.match(p.said(line), /^Nothing set: .*night run/i, line);
  }
  assert.deepEqual(Object.keys(p.saved()), ["nightRun"], "no switch was set");
  assert.match(p.said("switch dashboardStart off"), /dashboard start: off/);
  assert.match(p.said("auto merge on"), /auto merge: on/);
  assert.match(p.said("night run off"), /night run: off/);
});

test("refuses work light from Normal at night, naming the loosening knobs and what passes instead", { timeout: 120000 }, (t) => {
  const p = typed(t);
  p.night();
  const reply = p.said("work light");
  assert.match(reply, /^Not set: /);
  for (const text of ["specCases", "specReady", "set work.heavy 1", "loosens a check during a night run"]) assert.ok(reply.includes(text), `${text} in ${reply}`);
  assert.equal(p.profile(), "");
  assert.deepEqual(p.settings(), {});
  passes(p, "set work.heavy 1");
});

test("switches to a profile that loosens nothing at night", { timeout: 120000 }, (t) => {
  const p = typed(t, {}, "light");
  p.night();
  assert.match(p.said("work normal"), /light -> normal\. Done by the hook: run nothing\./);
  assert.equal(p.profile(), "normal");
  passes(p, "Work Turbo!");
  assert.equal(p.profile(), "turbo");
});

test("refuses work turbo at night where the two profiles differ in codexNever", { timeout: 120000 }, (t) => {
  const p = typed(t, { work: { profiles: { normal: { codexNever: ["screen"] }, turbo: { codexNever: ["screen", "prompts"] } } } });
  p.night();
  const reply = p.said("work turbo");
  assert.match(reply, /^Not set: /);
  assert.ok(reply.includes("codexNever"), reply);
  assert.equal(p.profile(), "");
});

test("by day applies a stricter line and leaves a looser one to the command, with no reply", { timeout: 120000 }, (t) => {
  const p = typed(t);
  passes(p, "set work.builderCheck all");
  const before = JSON.stringify(p.settings());
  for (const line of ["set work.builderCheck none", "set work.specCases warn", "work light"]) assert.equal(p.said(line), "", line);
  assert.equal(JSON.stringify(p.settings()), before);
  assert.equal(p.profile(), "");
});

test("applies the looser line's refusal only while the night lasts", { timeout: 120000 }, (t) => {
  const p = typed(t);
  p.night();
  refused(p, "set work.specCases warn");
  p.said("night run off");
  assert.equal(p.said("set work.specCases warn"), "", "by day the command asks as before");
});

test("refuses a looser line while Away with the Away text, also with a night run on, and passes a stricter one", { timeout: 120000 }, (t) => {
  const p = typed(t);
  p.night();
  p.away();
  refused(p, "set work.specCases warn", /^Not set: .+ loosens a check while you are Away\. Type "back", then send it again\.$/s);
  passes(p, "set work.builderCheck all");
});

test("refuses a looser line once when Away's time has just ended", { timeout: 120000 }, (t) => {
  const p = typed(t);
  p.git("config", "--local", "trickster.awayEndedAt", new Date().toISOString());
  refused(p, "set work.specCases warn", /^Not set: .+ loosens a check and Away has just ended\. Send the line again\.$/s);
});

test("ignores a subagent's frame, another sender and a longer message", { timeout: 120000 }, (t) => {
  const p = typed(t, {}, "light");
  p.night();
  const line = "set work.builders 1";
  for (const extra of [{ agent_id: "builder-1" }, { source: "scheduled" }]) assert.equal(p.said(line, extra), "", JSON.stringify(extra));
  for (const text of [`Another Claude session sent a message:\n${line}`, `<agent-message from="a">${line}</agent-message>`, `please ${line}`, `${line} please`, `${line}\nand go on`, "set tone friendly", "work harder"]) {
    assert.equal(p.said(text), "", text);
  }
  assert.deepEqual(p.settings(), {});
  passes(p, line); // the control: the same words from the user
});

test("refuses a script that calls a chat writer", { timeout: 120000 }, (t) => {
  const p = typed(t);
  const script = path.join(p.dir, "call.js");
  fs.writeFileSync(script, `const lib = ${JSON.stringify(path.join(ROOT, "scripts", "lib"))};
const [root, which] = process.argv.slice(2);
try {
  if (which === "setting") require(lib + "/settings").changeFromChat(root, { key: "work.builders", value: 1 });
  else require(lib + "/workflow-mode").setProfileFromChat(root, "light");
  process.stdout.write("written");
} catch (error) { process.stdout.write(error.message); }
`);
  for (const which of ["setting", "profile"]) {
    const run = spawnSync(process.execPath, [script, p.main, which], { cwd: p.dir, encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.match(run.stdout, /only the owner's chat message/, `${which}: ${run.stdout}${run.stderr}`);
  }
  assert.deepEqual(p.settings(), {});
  assert.equal(p.profile(), "");
});

test("answers busy while the lock is held, waiting at most 3 s, and applies the line sent again", { timeout: 120000 }, (t) => {
  const p = typed(t, {}, "light");
  p.night();
  const lock = `${p.file}.lock`;
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  t.after(() => fs.rmSync(lock, { force: true }));
  // the wait the hook asks of the lock is recorded, so no elapsed time is measured
  const waits = path.join(p.dir, "waits.txt"), record = path.join(p.dir, "record.js");
  fs.writeFileSync(record, `const fs = require("node:fs"), artifacts = require(${JSON.stringify(path.join(ROOT, "scripts", "lib", "artifacts.js"))});
const real = artifacts.withLock;
artifacts.withLock = (file, fn, options) => { if (file.endsWith("switches.json")) fs.appendFileSync(${JSON.stringify(waits)}, String(options?.timeoutMs ?? "default") + "\\n"); return real(file, fn, options); };
`);
  const input = JSON.stringify({ hook_event_name: "UserPromptSubmit", cwd: p.main, prompt: "set work.builders 1" });
  const run = spawnSync(process.execPath, ["--require", record, HOOK], { cwd: p.main, input, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout && JSON.parse(run.stdout).hookSpecificOutput.additionalContext, "Not set: busy. Say it again.");
  assert.deepEqual(fs.readFileSync(waits, "utf8").trim().split("\n"), ["3000"]);
  assert.deepEqual(p.settings(), {});
  fs.rmSync(lock, { force: true });
  passes(p, "set work.builders 1");
});

// ---- rules: one direction per knob ----

test("lets builderCheck move only the listed ways at night", { timeout: 120000 }, (t) => {
  const p = typed(t);
  p.night();
  const moves = { none: ["new", "touched", "all"], new: ["touched", "all"], related: ["touched", "all"], touched: ["all"], all: [] };
  for (const [from, to] of Object.entries(moves)) {
    for (const next of Object.keys(moves).filter((one) => one !== from)) {
      p.own({ "work.profiles.normal.builderCheck": from });
      const applied = p.said(`set work.builderCheck ${next}`).includes(DONE);
      assert.equal(applied, to.includes(next), `${from} -> ${next}`);
      assert.equal(p.value("work.profiles.normal.builderCheck"), applied ? next : from, `${from} -> ${next}`);
    }
  }
});

test("lets an ordered knob go down and never up at night", { timeout: 120000 }, (t) => {
  const p = typed(t);
  p.night();
  const knobs = { specCases: ["block", "warn"], specReady: ["block", "warn"], staleSpecs: ["block", "warn"], wideRun: ["refuse", "allow"], refinement: ["always", "never"], shortLines: [10, 500], maxMemory: [10, 90] };
  for (const [knob, [low, high]] of Object.entries(knobs)) {
    const key = `work.profiles.normal.${knob}`;
    p.own({ [key]: high });
    passes(p, `set work.${knob} ${low}`);
    assert.equal(p.value(key), low, knob);
    refused(p, `set work.${knob} ${high}`);
  }
});

test("lets a knob that is no safety check change both ways at night", { timeout: 120000 }, (t) => {
  const p = typed(t);
  p.night();
  const knobs = { builders: [1, 3], stories: [2, 9], heavy: [1, 3], priority: ["low", "normal"], messageLines: [3, 9], recap: ["ask", "auto"], chatTitles: ["on", "off"],
    runTokens: ["on", "off"], quietMinutes: [5, 30], waitDays: [3, 30], until: ["06:00", "11:00"], "agents.explore-cheap.most": [2, 4] };
  for (const [knob, values] of Object.entries(knobs)) for (const value of values) passes(p, `set work.${knob} ${value}`);
});

test("lets a knob without a direction keep its value and nothing else at night", { timeout: 120000 }, (t) => {
  const p = typed(t);
  p.night();
  // the knobs without a direction, with a current value and another one
  const knobs = { builderCheckOn: ["pc", "github"], partItems: [4, 9], lessonMin: [2, 5], cleanup: ["on", "local"], archiveDays: [14, 30], pointsDays: [14, 30],
    "uxFindings.rounds": [1, 0], "uxFindings.proposals": [3, 5], "docs.growth": ["block", "off"], "docs.fold": ["on", "off"], codexReviews: ["[]", '["card"]'],
    handoffDir: [".trickster/handoffs", "notes"], "agents.builder.model": ["sonnet", "haiku"], "agents.builder.effort": ["medium", "low"] };
  for (const [knob, [current, other]] of Object.entries(knobs)) {
    p.own({ [`work.profiles.normal.${knob}`]: knob === "codexReviews" ? [] : current });
    refused(p, `set work.${knob} ${other}`);
    passes(p, `set work.${knob} ${current}`);
  }
});
