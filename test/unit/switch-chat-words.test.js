// The words of the switch chat (#998, docs/specs/switches-from-chat.md value 1 and Behaviour 1, Test plan "a hooks words test"): the whole
// message, trimmed, any case, without one final "." or "!", is `auto merge on|off`, `night run until HH:MM|off` or `switch <name> <value>|clear`
// (24 h only); any longer message is an ordinary one and stays silent. The matcher has no export the spec names, so each message goes
// through the real hook against a project and the state is read back.
const test = require("node:test");
const assert = require("node:assert/strict");
const { chatProject } = require("../helpers/switch-chat");

/** the state after one message said to a project holding nothing */
const after = (p, prompt) => { p.seed({}); const done = p.say(prompt); assert.equal(done.status, 0, `${prompt}: ${done.stderr}`); return { state: p.saved(), done }; };

test("the whole message is the words: any case, trimmed, one final dot or bang", { timeout: 240000 }, (t) => {
  const p = chatProject(t);
  const cases = [["switch localGate off", "localGate", "off"], ["switch behindOk off.", "behindOk", "off"], // before the night phrases: a night is Away and holds a looser row (#1072)
    ["auto merge on", "autoMerge", "on"], ["Auto Merge On", "autoMerge", "on"], ["AUTO MERGE ON", "autoMerge", "on"], ["  auto merge on  ", "autoMerge", "on"],
    ["auto merge on\n", "autoMerge", "on"], ["auto merge on.", "autoMerge", "on"], ["auto merge on!", "autoMerge", "on"], ["switch autoMerge on", "autoMerge", "on"],
    ["SWITCH autoMerge ON.", "autoMerge", "on"], ["night run until 12:00", "nightRun", "12:00"], ["Night Run Until 06:30!", "nightRun", "06:30"],
    ["night run until 00:00", "nightRun", "00:00"], ["night run until 23:59", "nightRun", "23:59"], ["switch nightRun 12:00", "nightRun", "12:00"],];
  for (const [text, name, value] of cases) assert.equal(after(p, text).state?.[name]?.value, value, JSON.stringify(text));
});

test("off and clear restore the default whatever the words around the row", { timeout: 240000 }, (t) => {
  const p = chatProject(t);
  for (const [text, name] of [["auto merge off", "autoMerge"], ["night run off", "nightRun"], ["switch autoMerge clear", "autoMerge"], ["switch localGate clear!", "localGate"]]) {
    p.seed({ autoMerge: { value: "on", at: new Date().toISOString(), by: "owner" }, nightRun: { value: "23:59", at: new Date().toISOString(), by: "owner" }, localGate: { value: "off", at: new Date().toISOString(), by: "owner" } });
    assert.equal(p.say(text).status, 0, text);
    assert.equal(p.saved()[name], undefined, text);
  }
});

test("a longer message is an ordinary one: silent, nothing changes", { timeout: 240000 }, (t) => {
  const p = chatProject(t);
  for (const text of ["", "auto merge", "on", "auto merge on please", "please auto merge on", "I said auto merge on", "auto merge on, thanks", "auto merge on. Thanks", "auto merge on?",
    "auto merge on..", "auto merge on!!", "turn auto merge on", "auto merge on and night run off", "night run until 12:00 please", "night run"]) {
    const { state, done } = after(p, text);
    assert.deepEqual(state || {}, {}, JSON.stringify(text));
    assert.equal(done.context, "", `silent for ${JSON.stringify(text)}: ${done.stdout}`);
  }
});

test("the time is 24 h only: pm, a bad hour or minute and a bare hour set nothing", { timeout: 240000 }, (t) => {
  const p = chatProject(t);
  for (const text of ["night run until 9pm", "night run until 12pm", "night run until 9:00 pm", "night run until 24:00", "night run until 12:60", "night run until 12", "night run until 7:5", "night run until noon", "switch autoMerge on please"]) {
    assert.deepEqual(after(p, text).state || {}, {}, JSON.stringify(text));
  }
});

test("set and work lines are whole messages too: any case of the verb, a longer one silent", { timeout: 120000 }, (t) => {
  const p = chatProject(t);
  // builderCheck goes last: with "all" set in normal, `work turbo` (new) would loosen it
  for (const text of ["set work.builders 3", "  Set work.stories 9.  ", "set modes.usageCap 90", "work turbo", "Trickster Work Normal.", "trickster set work.builderCheck all!"]) {
    assert.match(p.say(text).context, /Done by the hook: run nothing\./, JSON.stringify(text));
  }
  for (const text of ["set work.builders", "set work.builders 1 2", "please work turbo", "work turbo now", "set work.builders 1, thanks", "unset work.builders", "work --away 18:00", "profile strict", "set --reset"]) {
    assert.equal(p.say(text).context, "", JSON.stringify(text));
  }
});
