// Story management PR 3, skills and rules (docs/specs/story-management.md, "PR split" 3, "Writing", "Away"). Docs
// tests like test/docs/phase4b-docs.test.js: each checks that the file says the thing (a key term, never the exact wording;
// spec gap: the Spec fixes no wording). Files stay short and project-neutral (phase4b-docs checks those for all).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const EXITS = ["accept", "duplicate", "decline", "snooze"];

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

// #713 part 1 (docs/specs/triage-pass.md values 1, 4-6, 8; each checks that the file says the thing, never the exact wording)
test("orchestrate list.md: an idea is placed at filing with today's commands and one line, and stays in the Inbox", () => {
  const text = read("skills", "orchestrate", "list.md");
  assert.match(text, /story track move/);
  assert.match(text, /story set \S+ --parent/);
  assert.match(text, /placed in/);
  assert.match(text, /stays? in the Inbox/i);
});

test("orchestrate batch.md: the pass runs at Batch done after `story batch done`: pack, the cheapest model, under 5 items no agent, 20 lines a round, apply", () => {
  const text = read("skills", "orchestrate", "batch.md");
  assert.match(text, /story triage pack/);
  assert.match(text, /story triage check/);
  assert.match(text, /story triage apply/);
  assert.match(text, /cheapest model/i);
  assert.match(text, /fewer than 5|under 5|less than 5/i);
  assert.match(text, /\b20\b[^.\n]*(lines|a round)/i);
  assert.match(text, /all but|--except/);
  assert.match(text, /never at session start|not at session start/i);
});

test("triage skill: the pass commands pack, check, apply and undo, and an agent only proposes", () => {
  const text = read("skills", "triage", "SKILL.md");
  for (const command of ["pack", "check", "apply", "undo"]) assert.match(text, new RegExp(`story triage ${command}`), command);
  assert.match(text, /propos/i);
  assert.match(text, /accept or close/);
});

// --- #713 part 1: the triage pass in the texts (docs/specs/triage-pass.md values 1, 2, 3, 4, 5, 6, 8, 15) ----------

const KB6 = 6144;
const size = (...parts) => Buffer.byteLength(read(...parts)); // LF text: a Windows checkout adds a CR per line

test("triage skill: the pass in order, pack, one cheap agent on that file only, check, one numbered question, apply, undo; under 6 KB", () => {
  const text = read("skills", "triage", "SKILL.md");
  const order = [/story triage pack/, /cheapest model/i, /that file only|only that file/i, /story triage check/, /numbered list/i, /one question/i, /story triage apply/, /--except/, /--none/, /story triage undo/];
  let at = 0;
  for (const part of order) {
    const found = text.slice(at).search(part);
    assert.ok(found >= 0, `${part} after position ${at}`);
    at += found + 1;
  }
  assert.ok(size("skills", "triage", "SKILL.md") < KB6, "under 6 KB");
});

test("orchestrate list.md: a home at filing with its one line, a home is no acceptance, the sweep has no Triage section; under 6 KB", () => {
  const text = read("skills", "orchestrate", "list.md");
  assert.match(text, /placed in/);
  assert.match(text, /home is never an acceptance|no acceptance|not an acceptance/i);
  assert.doesNotMatch(text, /story sweep` prints Triage/);
  assert.match(text, /story sweep[^\n]*Re-home/);
  assert.ok(size("skills", "orchestrate", "list.md") < KB6, "under 6 KB");
});

test("orchestrate batch.md: the pass follows `story batch done`, never session start or a merge; fewer than 5 items need no agent; under 6 KB", () => {
  const text = read("skills", "orchestrate", "batch.md");
  assert.match(text, /story batch done[\s\S]{0,800}story triage pack/);
  assert.match(text, /never at session start or after a merge/i);
  assert.match(text, /fewer than 5[^\n]*no agent/i);
  assert.ok(size("skills", "orchestrate", "batch.md") < KB6, "under 6 KB");
});

test("the board check: batch.md runs it at Batch done and before the next plan, and the triage skill knows the owner's words", { timeout: 120000 }, () => {
  assert.match(read("skills", "orchestrate", "batch.md"), /story triage pack --board/);
  assert.match(read("skills", "triage", "SKILL.md"), /check the board/i);
});

test("tracker agent: names who answers the pack, and that the answer's line shape is written in the pack itself", () => {
  const text = read("agents", "tracker.md");
  assert.match(text, /story triage pack/);
  assert.match(text, /line shape[^\n]*pack itself|pack itself[^\n]*line shape/i);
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
