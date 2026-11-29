// #313 part 2, typed steps and log (docs/specs/self-maintaining-stories.md Flow 4-5, Spec values; Test plan "Part 2,
// journey types"): the story CLI in a temp project (spaces, non-ASCII letters). Steps are `todo`, `question` (its answer
// clears the needs-you line) or `parked`; at most 10 open per story, the 11th refused naming split or park; a text
// over 2000 code points refused with its length, never cut. Log entries carry a `type` with their fields and writers;
// a write missing a field or by a writer not allowed is refused by name and writes nothing. An agent's decline is a
// `proposal` read by Needs you; a duplicate exit a `moved-in` entry on the target.
// CLI choices of this test (not fixed by the spec): `step <id> "<text>" --question`, `answer <id>.<n> "<text>"`,
// `resolve <id>.<n> parked --to <story>` (check-invariants.js names it), `log <id> --kind <type>` with `--source`,
// `--verdict`, `--role`, `--sha`, `--pr` for the type's fields.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("../helpers/story-mgmt");

/** A project with stories "Cart é" (#1) and "Other ü" (#2); p.bytes() the list and facts; p.as(agent, …) runs as a subagent */
function setup(t) {
  const p = storyProject(t);
  p.ok("add", "Cart é");
  p.ok("add", "Other ü");
  p.bytes = () => ["stories.json", "facts.jsonl"].map((name) => fs.readFileSync(path.join(p.state, name), "utf8"));
  p.as = (agent, ...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: agent } });
  return p;
}

/** The command is refused (exit 1), its message matches every pattern, and the list and facts are unchanged */
function refusedBy(p, run, patterns) {
  const before = p.bytes();
  const done = run();
  assert.equal(done.status, 1, `refused: ${done.stdout}${done.stderr}`);
  for (const pattern of patterns) assert.match(done.stderr, pattern);
  assert.deepEqual(p.bytes(), before, "nothing written");
}

test("story step adds a `todo`; a question step sets a needs-you line and its answer clears it; a parked step names its story", (t) => {
  const p = setup(t);
  p.ok("step", "1", "Write the page");
  assert.deepEqual(["type", "text", "done"].map((key) => p.item(1).steps[0][key]), ["todo", "Write the page", false]);
  p.ok("step", "1", "Which colour should the badge use?", "--question");
  const question = p.item(1).steps[1];
  assert.deepEqual([question.type, question.answer], ["question", null]);
  assert.ok(p.item(1).needs, "the question is a needs-you line");
  p.ok("answer", "1.2", "Blue, the brand's");
  assert.equal(p.item(1).steps[1].answer, "Blue, the brand's");
  assert.equal(p.item(1).needs, null, "the answer clears the needs-you line");
  p.ok("resolve", "1.1", "parked", "--to", "2");
  const parked = p.item(1).steps[0];
  assert.deepEqual([parked.type, Number(parked.story)], ["parked", 2]);
});

test("the 11th open step is refused naming split or park, by step, add or re-open; nothing written; no 30-step cap left", (t) => {
  const p = setup(t);
  for (let n = 1; n <= 10; n += 1) p.ok("step", "1", `Chore ${n} é`);
  refusedBy(p, () => p.run("step", "1", "Chore 11"), [/split/i, /park/i]);
  refusedBy(p, () => p.run("add", "Too many", ...Array.from({ length: 11 }, (_, at) => ["--step", `Part ${at + 1}`]).flat()), [/split/i, /park/i]);
  p.ok("tick", "1", "1");
  p.ok("step", "1", "Chore 11");
  refusedBy(p, () => p.run("untick", "1", "1"), [/split/i, /park/i]);
  assert.equal(p.item(1).steps.filter((s) => !s.done).length, 10);
});

test("a step over 2000 code points is refused with its length, never cut; nothing written", (t) => {
  const p = setup(t);
  const over = `Ünïcode 😀 ${"😀".repeat(1991)}`; // 2001 code points
  assert.equal([...over].length, 2001);
  refusedBy(p, () => p.run("step", "1", over), [/2001/, /2000/]);
});

test("refused log writes: a report without verdict, a person's stage-move, fact or imported, a decision without source; each by name, nothing written", (t) => {
  const p = setup(t);
  refusedBy(p, () => p.run("log", "1", "--kind", "report", "--role", "builder", "builder: DONE, 3 files"), [/verdict/]);
  refusedBy(p, () => p.run("log", "1", "--kind", "stage-move", "--by", "you", "todo to building"), [/stage-move/]);
  refusedBy(p, () => p.run("log", "1", "--kind", "fact", "--by", "you", "merged by hand"), [/\bfact\b/]);
  refusedBy(p, () => p.run("log", "1", "--kind", "imported", "an old line"), [/imported/]);
  refusedBy(p, () => p.run("log", "1", "--kind", "decision", "Owner: use sqlite"), [/source/]);
  refusedBy(p, () => p.as("builder", "log", "1", "--kind", "decision", "--source", "owner 28-11 15:20", "Owner: use sqlite"), [/decision/]);
});

test("typed log writes: a decision with its source, a note, a finding with its sha; each entry has type, at and by", (t) => {
  const p = setup(t);
  p.ok("log", "1", "--kind", "decision", "--source", "owner 28-11 15:20", "Owner: use sqlite é");
  p.ok("log", "1", "--kind", "note", "A note ü");
  p.ok("log", "1", "--kind", "finding", "--sha", "abc1234", "The cart rounds down");
  const [decision, note, finding] = p.item(1).log;
  assert.deepEqual([decision.type, decision.source, decision.text], ["decision", "owner 28-11 15:20", "Owner: use sqlite é"]);
  assert.deepEqual([note.type, note.text], ["note", "A note ü"]);
  assert.deepEqual([finding.type, finding.sha], ["finding", "abc1234"]);
  for (const entry of [decision, note, finding]) assert.ok(entry.at && entry.by, "at and by");
});

test("an agent's decline is a `proposal` entry read by Needs you; a duplicate exit writes a `moved-in` entry from the idea", (t) => {
  const p = setup(t);
  p.ok("idea", "Rename the badge é");
  p.ok("idea", "The badge again ü");
  const declined = p.id("Rename the badge é");
  const twin = p.id("The badge again ü");
  const done = p.as("builder", "triage", String(declined), "decline", "--reason", "not this project's problem");
  assert.equal(done.status, 0, done.stderr);
  const proposal = p.item(declined).log.find((entry) => entry.type === "proposal");
  assert.ok(proposal, "a proposal entry");
  assert.equal(proposal.exit, "decline", "its proposed exit");
  assert.equal(p.item(declined).stage, "inbox", "the proposal decides nothing");
  const { needsYou } = require("../../scripts/story/needs-you");
  const { withDefaults } = require("../../scripts/lib/config");
  assert.equal(needsYou({ stories: p.list().items, config: withDefaults({ version: 1 }) }).counts.step, 1, "Needs you reads it");
  p.ok("triage", String(twin), "duplicate", "1");
  const movedIn = p.item(1).log.filter((entry) => entry.type === "moved-in");
  assert.equal(movedIn.length, 1);
  assert.equal(Number(String(movedIn[0].from).replace(/^#/, "")), twin);
  assert.match(movedIn[0].text, /The badge again ü/);
});
