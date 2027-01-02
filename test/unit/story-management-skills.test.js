// Story management PR 3, skills and rules (spec story-management, "PR split" 3, "Writing", "Away"). Docs
// tests like test/docs/phase4b-docs.test.js: each checks that the file says the thing (a key term, never the exact wording;
// spec gap: the Spec fixes no wording). Files stay short and project-neutral (phase4b-docs checks those for all).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const EXITS = ["story accept", "story put", "story end"];

test("rule story-writing: exists, with the limits, details, the verb start, the humanizer and the user's words", () => {
  const text = read("rules", "story-writing.md");
  assert.match(text, /^# \S/);
  for (const limit of [/\b80\b/, /\b120\b/, /2 sentences/i]) assert.match(text, limit);
  assert.match(text, /`details`/);
  assert.match(text, /verb/i);
  assert.match(text, /humanizer/i);
  assert.match(text, /user's (own )?(words|text)/i);
  assert.match(text, /never (cut|rewritten|rewrite)/i, "never cut or rewritten silently");
  assert.ok(text.split("\n").length <= 40, "short");
});

test("the readers of the rule name it: orchestrate list.md and notice.md, the agent-reports rule", () => {
  for (const [file, where] of [[["skills", "orchestrate", "list.md"], "list.md"], [["skills", "orchestrate", "notice.md"], "notice.md"], [["rules", "agent-reports.md"], "agent-reports"]]) {
    assert.match(read(...file), /story-writing/, where);
  }
});

test("agent reports go to the log: agent-reports and notice.md say `story log` with kind report", () => {
  assert.match(read("rules", "agent-reports.md"), /story log[^\n]*report|report[^\n]*story log/i);
  assert.match(read("skills", "orchestrate", "notice.md"), /story log[^\n]*report|report[^\n]*story log/i);
});

// docs/features/board.md (#283), "Retired": the stale-items question became the sweep's Triage and Re-home sections
test("orchestrate list.md: Inbox first, the three ways out, the Done when round", () => {
  const text = read("skills", "orchestrate", "list.md");
  assert.match(text, /Inbox/);
  for (const exit of EXITS) assert.match(text, new RegExp(exit), exit);
  assert.doesNotMatch(text, /keep, snooze, merge or drop/i, "no stale-items question of its own");
  assert.match(text, /Done when/);
  assert.match(text, /4 per question|four per question/i, "the Done when round: 4 per question");
});

test("session-end: open work as steps, the sweep for the Inbox, notes to the log", () => {
  const text = read("skills", "session-end", "SKILL.md");
  assert.match(text, /story step/);
  assert.match(text, /story log/);
  assert.match(text, /\bsweep\b/i, "docs/features/planning.md (#283): the stale Inbox is the sweep's");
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

// #713 part 1, as #1192 left it ( each checks that the file says the thing, never the exact wording)
test("orchestrate list.md: an idea is placed at filing with today's commands and one line, and stays in the Inbox", () => {
  const text = read("skills", "orchestrate", "list.md");
  assert.match(text, /story set \S+ --track/);
  assert.match(text, /placed in/);
  assert.match(text, /stays? in the Inbox/i);
});


const KB6 = 6144;
const size = (...parts) => Buffer.byteLength(read(...parts)); // LF text: a Windows checkout adds a CR per line

test("orchestrate list.md: a home at filing with its one line, a home is no acceptance, no gone command; under 6 KB", () => {
  const text = read("skills", "orchestrate", "list.md");
  assert.match(text, /placed in/);
  assert.match(text, /home is never an acceptance|no acceptance|not an acceptance/i);
  assert.doesNotMatch(text, /story sweep` prints Triage/);
  assert.ok(size("skills", "orchestrate", "list.md") < KB6, "under 6 KB");
});

test("no skill or agent text says an idea expires or is declined after 14 days, or tells an agent to set a parent", () => {
  for (const dir of ["skills", "agents"]) {
    const walk = (folder) => fs.readdirSync(path.join(ROOT, folder), { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? walk(`${folder}/${one.name}`) : one.name.endsWith(".md") ? [`${folder}/${one.name}`] : []));
    for (const file of walk(dir)) {
      const body = read(...file.split("/"));
      assert.doesNotMatch(body, /expires? in 14 days|declined after 14|accept it within its 14 days/i, file);
      if (dir === "agents") assert.doesNotMatch(body, /story set[^\n]*--parent/, file);
    }
  }
});

test("rule story-writing: a problem is compared with what is built before it is filed", () => {
  const text = read("rules", "story-writing.md").replace(/\s+/g, " ");
  assert.match(text, /compare.{0,120}built/i);
  assert.match(text, /never.{0,20}already built/i);
});
