// Story management PR 3, skills and rules (docs/specs/story-management.md, "PR split" 3, "Writing", "Away"). Docs
// tests like test/phase4b-docs.test.js: each checks that the file says the thing (a key term, never the exact wording;
// spec gap: the Spec fixes no wording). Files stay short and project-neutral (phase4b-docs checks those for all).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const EXITS = ["accept", "duplicate", "decline", "snooze"];

test("rule story-writing: exists, with the limits, details, the verb start, the humanizer and the user's words", () => {
  const text = read("rules", "story-writing.md");
  assert.match(text, /^# \S/);
  for (const limit of [/\b80\b/, /\b120\b/, /3 sentences/i]) assert.match(text, limit);
  assert.match(text, /`details`/);
  assert.match(text, /verb/i);
  assert.match(text, /humanizer/i);
  assert.match(text, /user's (own )?(words|text)/i);
  assert.match(text, /never (cut|rewritten|rewrite)/i, "never cut or rewritten silently");
  assert.ok(text.split("\n").length <= 40, "short");
});

test("the readers of the rule name it: orchestrate list.md and notice.md, triage, the agent-reports rule", () => {
  for (const [file, where] of [[["skills", "orchestrate", "list.md"], "list.md"], [["skills", "orchestrate", "notice.md"], "notice.md"], [["skills", "triage", "SKILL.md"], "triage"], [["rules", "agent-reports.md"], "agent-reports"]]) {
    assert.match(read(...file), /story-writing/, where);
  }
});

test("agent reports go to the log: agent-reports and notice.md say `story log` with kind report", () => {
  assert.match(read("rules", "agent-reports.md"), /story log[^\n]*report|report[^\n]*story log/i);
  assert.match(read("skills", "orchestrate", "notice.md"), /story log[^\n]*report|report[^\n]*story log/i);
});

// board-sweep.md (#283), "Retired": the stale-items question became the sweep's Triage and Re-home sections
test("orchestrate list.md: Inbox first, the four exits, the sweep for stale items, the re-triage, the Done when round", () => {
  const text = read("skills", "orchestrate", "list.md");
  assert.match(text, /Inbox/);
  for (const exit of EXITS) assert.match(text, new RegExp(exit), exit);
  assert.match(text, /\bsweep\b/i);
  assert.doesNotMatch(text, /keep, snooze, merge or drop/i, "no stale-items question of its own");
  assert.match(text, /re-triage/i);
  assert.match(text, /story main/);
  assert.match(text, /Done when/);
  assert.match(text, /4 per question|four per question/i, "the Done when round: 4 per question");
});

test("triage skill: the four exits through `story triage`, Done when checked, the Away proposal is a `later` entry", () => {
  const text = read("skills", "triage", "SKILL.md");
  assert.match(text, /story triage/);
  for (const exit of EXITS) assert.match(text, new RegExp(exit), exit);
  assert.match(text, /Done when/);
  assert.match(text, /`later`/);
  assert.doesNotMatch(text, /become tasks on its\s+story/, "waiting work is an Inbox item, no longer a task on a story");
});

test("session-end: open work as steps, the sweep for the Inbox, notes to the log", () => {
  const text = read("skills", "session-end", "SKILL.md");
  assert.match(text, /story step/);
  assert.match(text, /story log/);
  assert.match(text, /\bsweep\b/i, "board-sweep.md (#283): the stale Inbox is the sweep's");
  assert.match(text, /Inbox/);
});

test("modes.md (Away): a new question is a `later` log entry, a covered choice a `decision` log entry", () => {
  const text = read("skills", "orchestrate", "modes.md");
  assert.doesNotMatch(text, /step "later:/, "no step 'later: ...' any more");
  assert.doesNotMatch(text, /step "Decided:/, "no step 'Decided: ...' any more");
  assert.match(text, /`later`/);
  assert.match(text, /`decision`/);
  assert.match(text, /story log/);
  assert.match(text, /Inbox/);
});
