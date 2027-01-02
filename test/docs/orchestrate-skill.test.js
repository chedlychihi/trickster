// #438 Fix 8, #1492 part B: a session start asks nothing by itself; its steps are the `session-start` moment
// (test/story/moments.test.js). The closing jobs run at the night's end (modes.md, #1438). Pure file reading, no process.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const SKILL = read("skills", "orchestrate", "SKILL.md");
const flat = (text) => text.replace(/\s+/g, " ");

test("#1492 B: the skill asks no session start question; it asks only under Needs you or when planning is due", { timeout: 120000 }, () => {
  assert.doesNotMatch(flat(SKILL), /Continue the plan, move the line, or look at the Inbox/);
  assert.match(flat(SKILL), /trickster next session-start/);
});

test("the night's end runs orchestrate, issue intake, learn and lessons, no lens pair", () => {
  const modes = flat(read("skills", "orchestrate", "modes.md"));
  assert.match(modes, /story orchestrate`.{0,80}issue intake.{0,80}learn.{0,80}lessons/);
  assert.doesNotMatch(modes, /lens pair/);
});
