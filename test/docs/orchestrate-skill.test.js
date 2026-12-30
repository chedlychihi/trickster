// #438 Fix 8 (spec workflow-simplify-part2 "Session start"): the orchestrate skill's Session start reads the saved
// hand-off or checkpoint, prints it in at most 12 lines, asks ONE question (`Continue the batch, start a new batch, or look
// at the Inbox?`, at most 3 options) and goes on the answer; doctor, sync and the dashboard start stay silent steps; the
// closing jobs run at the night's end (modes.md, #1438). Pure file reading, no process.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const SKILL = read("skills", "orchestrate", "SKILL.md");
const START = SKILL.slice(SKILL.indexOf("## Session start"), SKILL.indexOf("## The state is the story list"));
const flat = (text) => text.replace(/\s+/g, " ");

test("Session start names the saved hand-off, the 12-line print, the one question with its 3 options, and goes on the answer", () => {
  assert.match(flat(START), /hand-off|checkpoint/);
  assert.match(flat(START), /at most 12 lines/);
  assert.match(flat(START), /Continue the plan, move the line, or look at the Inbox\?/);
  assert.match(flat(START), /at most 3 options|3 options/);
  assert.match(flat(START), /go(?:es)? on the answer|goes on the answer|then go\b/i);
});

test("Session start asks exactly one question and is short", () => {
  assert.equal((START.match(/question tool/gi) || []).length <= 1, true, "one question-tool round");
  assert.ok(START.split("\n").length <= 20, `${START.split("\n").length} lines`);
});

test("doctor, sync and the dashboard start stay silent steps", () => {
  assert.match(flat(START), /skill \`sync\`|\`trickster doctor\`/);
  assert.match(flat(START), /trickster dashboard --ensure/);
  assert.match(flat(START), /silent/i);
});

test("the night's end runs orchestrate, issue intake, learn and lessons, no lens pair", () => {
  const modes = flat(read("skills", "orchestrate", "modes.md"));
  assert.match(modes, /story orchestrate`.{0,80}issue intake.{0,80}learn.{0,80}lessons/);
  assert.doesNotMatch(modes, /lens pair/);
});
