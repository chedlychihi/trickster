// #1213 (spec question-round value 5, Test plan journey night-start): a night starts with a question round, then
// prep, then the build. The main conversation runs the stages, so the skill texts are what is checked.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const T = { timeout: 120000 };
const read = (name) => fs.readFileSync(path.join(ROOT, "skills", "orchestrate", name), "utf8").replace(/\s+/g, " ");
const nightRun = () => { const text = read("modes.md"); return text.slice(text.indexOf("**Night run**")); };

test("modes.md: a night has a round of four questions, then prep, then the build", T, () => {
  const text = nightRun();
  assert.match(text, /\bRound\b.*\bPrep\b.*\bBuild\b/, "the three stages, in order");
  for (const question of [/\bfocus\b/i, /how many stories/i, /until when/i, /done early/i]) assert.match(text, question);
});

test("modes.md: the preparation shows --ready, takes the recommended answers after 10 minutes, and the recap starts with the goal", T, () => {
  const text = nightRun();
  assert.match(text, /story orchestrate --ready/, "the preparation");
  assert.doesNotMatch(text, /Phrase with no round/, "replaced by the preparation");
  assert.match(text, /10 minutes[^.]*recommended|recommended[^.]*10 minutes/i);
  assert.match(text, /planned\b[^.]{0,30}\bmerged/i, "the recap's goal line");
});

test("modes.md for the night and plan.md for the day: the story that speeds up the next ones first, then what can ship soonest", T, () => {
  for (const [name, text] of [["modes.md", nightRun()], ["plan.md", read("plan.md")]]) {
    assert.match(text, /(enabler first|speeds up the next ones).*\bready\b[^.]*\bbefore\b[^.]*\bnot ready\b/i, `${name}: the enabler first, then what is ready`);
    assert.match(text, /\bsmall\b[^.]*\bbefore\b[^.]*\bbig\b/i, `${name}: small first`);
    assert.match(text, /after each merge[^.]*\b(order|again)|order[^.]*after each merge/i, `${name}: ordered again`);
  }
});

test("SKILL.md: a user who leaves for the night is offered the night's round", T, () => {
  const text = read("SKILL.md");
  const leaving = text.slice(text.indexOf("## Leaving"), text.indexOf("## Priorities"));
  assert.match(leaving, /\bnight\b[^.]{0,80}\bround\b|\bround\b[^.]{0,80}\bnight\b/i);
});

test("preparation.md: a timeout leaves what waits for the owner open, and answers start only what --ready then calls ready", T, () => {
  const text = read("preparation.md");
  assert.match(text, /waits for the owner[^.]*modes\.md[^.]*stays/i, "the list is modes.md's");
  assert.match(text, /--ready` again[^.]*only what it then calls ready/);
  assert.match(text, /rounds[^.]*every planned story[^.]*specs and critiques[^.]*ONE answer session/i);
  assert.match(text, /never[^.]*(unfinished rounds|rounds (that )?(are |were )?not finished)/i);
  assert.match(read("modes.md"), /--source "unattended: /, "an unattended choice never counts as the owner's answer");
  const modes = read("modes.md"), rule = modes.slice(modes.indexOf("- Unattended"), modes.indexOf("a round cap: answer"));
  for (const kept of [/big screen change/, /hard decision/, /\bdrop\b/, /\bdecline\b/, /wont-do/, /loosens a safety rule/]) assert.match(rule, kept);
  assert.match(nightRun(), /work --away <time>`/, "open starts no preparation");
});
