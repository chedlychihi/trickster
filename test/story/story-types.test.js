// #313 part 2, typed steps and log (spec self-maintaining-stories Flow 4-5, Spec values; Test plan "Part 2,
// journey types"), steps retyped by #438 Fix 2 (spec workflow-simplify): the story CLI in a temp project (spaces,
// non-ASCII letters). Steps are `task` (serves a Done-when line) or `question` (its answer
// clears the needs-you line); `parked` is a resolution kind only; at most 10 open per story, the 11th refused naming split or park; a text
// over 2000 code points refused with its length, never cut. Log entries carry a `type` with their fields and writers;
// a write missing a field or by a writer not allowed is refused by name and writes nothing. An agent's decline is a
// `proposal` read by Needs you; a duplicate exit a `moved-in` entry on the target.
// CLI choices of this test (not fixed by the spec): `step add <id> task|question "<text>" [--serves <n>]`, `answer <id>.<n> "<text>"`,
// `resolve <id>.<n> parked --to <story>` (check-invariants.js names it), `log <id> --kind <type>` with `--source`,
// `--verdict`, `--role`, `--sha`, `--pr` for the type's fields.
const test = require("node:test");
const { commitFor } = require("../helpers/tick");
const { gitIn } = require("../helpers/project");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("../helpers/story-mgmt");

/** A project with stories "Cart é" (#1) and "Other ü" (#2); p.bytes() the list and facts; p.as(agent, …) runs as a subagent */
function setup(t) {
  const p = storyProject(t);
  p.ok("add", "Cart é", "--done-when", "the cart totals", "--done-when", "the cart ships");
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

test("story step add makes a `task` serving a line; a question step sets a needs-you line and its answer clears it; a moved step is a resolution, not a type", (t) => {
  const p = setup(t);
  p.ok("step", "add", "1", "task", "Write the page", "--serves", "2");
  assert.deepEqual(["type", "text", "serves", "done"].map((key) => p.item(1).steps[0][key]), ["task", "Write the page", 2, false]);
  assert.equal("stage" in p.item(1).steps[0], false, "a step keeps no stage");
  p.ok("step", "add", "1", "question", "Which colour should the badge use?");
  const question = p.item(1).steps[1];
  assert.deepEqual([question.type, question.answer], ["question", null]);
  assert.ok(p.item(1).needs, "the question is a needs-you line");
  p.ok("answer", "1.2", "Blue, the brand's");
  assert.equal(p.item(1).steps[1].answer, "Blue, the brand's");
  assert.equal(p.item(1).needs, null, "the answer clears the needs-you line");
  p.ok("step", "move", "1.1", "--to", "2");
  const moved = p.item(1).steps[0];
  assert.deepEqual([moved.type, moved.resolution.kind, moved.movedTo], ["task", "moved", 2]);
});

test("the 11th open step is refused naming split or park, by step, add or re-open; nothing written; no 30-step cap left", (t) => {
  const p = setup(t);
  for (let n = 1; n <= 10; n += 1) p.ok("step", "add", "1", "task", `Chore ${n} é`, "--serves", "1");
  refusedBy(p, () => p.run("step", "add", "1", "task", "Chore 11", "--serves", "1"), [/split/i, /park/i]);
  refusedBy(p, () => p.run("add", "Too many", "--done-when", "all of it", ...Array.from({ length: 11 }, (_, at) => ["--step", `Part ${at + 1}`]).flat()), [/split/i, /park/i]);
  p.ok("tick", "1.1", commitFor(p.wt, 1));
  p.ok("step", "add", "1", "task", "Chore 11", "--serves", "1");
  refusedBy(p, () => p.run("untick", "1", "1"), [/split/i, /park/i]);
  assert.equal(p.item(1).steps.filter((s) => !s.done).length, 10);
});

test("a step over 2000 code points is refused with its length, never cut; nothing written", (t) => {
  const p = setup(t);
  const over = `Ünïcode 😀 ${"😀".repeat(1991)}`; // 2001 code points
  assert.equal([...over].length, 2001);
  refusedBy(p, () => p.run("step", "add", "1", "task", over, "--serves", "1"), [/2001/, /2000/]);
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

test("an agent cannot end an idea; put writes a `moved-in` entry from it", (t) => {
  const p = setup(t);
  p.ok("idea", "Rename the badge é", "--why", "Why and what");
  p.ok("idea", "The badge again ü", "--why", "The badge again ü");
  const declined = p.id("Rename the badge é");
  const twin = p.id("The badge again ü");
  const done = p.as("builder", "end", String(declined), "dropped", "--why", "not this project's problem");
  assert.notEqual(done.status, 0, done.stdout);
  assert.equal(p.item(declined).stage, "inbox", "nothing decided");
  p.ok("put", String(twin), "into", "1");
  const movedIn = p.item(1).log.filter((entry) => entry.type === "moved-in");
  assert.equal(movedIn.length, 1);
  assert.equal(Number(String(movedIn[0].from).replace(/^#/, "")), twin);
  assert.match(movedIn[0].text, /The badge again ü/);
});

test("the old form `story step <id> <text>` is refused with the new usage; nothing written", (t) => {
  const p = setup(t);
  refusedBy(p, () => p.run("step", "1", "Write the page"), [/story step add <id> task\|question/]);
  refusedBy(p, () => p.run("task", "1", "Write the page"), [/story step add <id> task\|question/]);
});

test("a task without --serves is refused listing the story's lines; --serves 9 on a 2-line story is refused the same way", (t) => {
  const p = setup(t);
  const lines = /A task serves a Done-when line: --serves <1-n> \([^\n]*\(#1\) has: .*the cart totals.*the cart ships/;
  refusedBy(p, () => p.run("step", "add", "1", "task", "Write the page"), [lines]);
  refusedBy(p, () => p.run("step", "add", "1", "task", "Write the page", "--serves", "9"), [lines]);
  refusedBy(p, () => p.run("step", "add", "1", "task", "Write the page", "--serves", "0"), [lines]);
});

test("a question needs no --serves and sets its needs-you line; a story with no Done-when line takes no task", (t) => {
  const p = setup(t);
  p.ok("step", "add", "1", "question", "Which colour?");
  assert.deepEqual([p.item(1).steps[0].type, p.item(1).steps[0].serves ?? null], ["question", null]);
  assert.ok(p.item(1).needs);
  assert.deepEqual(p.item(2).doneWhen, [], "story #2 has no line");
  refusedBy(p, () => p.run("step", "add", "2", "task", "Write the page", "--serves", "1"), [/Done-when/]);
});

test("a subagent's step add is refused with the idea usage; its idea --from is accepted, nothing becomes a step", (t) => {
  const p = setup(t);
  const done = p.as("builder", "step", "add", "1", "task", "Found a bug", "--serves", "1");
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, /Agents add ideas, not steps: story idea "<text>" --from 1/);
  assert.equal(p.item(1).steps.length, 0);
  const idea = p.as("builder", "idea", "Found a bug é", "--why", "Why and what", "--from", "1");
  assert.equal(idea.status, 0, idea.stderr);
  assert.equal(p.item(1).steps.length, 0);
  assert.equal(String(p.byTitle("Found a bug é").from).replace(/\D/g, ""), "1", "the idea names its story");
});

test("story add --step is typed too: refused without a line to serve, accepted with --done-when (serving line 1) or --serves", (t) => {
  const p = setup(t);
  refusedBy(p, () => p.run("add", "No line é", "--step", "Do the thing"), [/--serves/]);
  p.ok("add", "One line ü", "--done-when", "it works", "--step", "Do the thing");
  assert.deepEqual(p.item(p.id("One line ü")).steps.map((step) => [step.type, step.serves]), [["task", 1]]);
  p.ok("add", "Two lines", "--done-when", "a", "--done-when", "b", "--step", "Do b", "--serves", "2");
  assert.equal(p.item(p.id("Two lines")).steps[0].serves, 2);
});

// #1534 (docs/specs/fix-round-1534.md, tick twice): a ticked step keeps when and by whom it was ticked.
const kept = ({ doneAt, doneBy, resolution }) => ({ doneAt, doneBy, resolution });

test("ticking a ticked step keeps doneAt, doneBy and resolution; a newly named commit is saved", (t) => {
  const p = setup(t);
  p.ok("step", "add", "1", "task", "Write the page", "--serves", "1");
  const first = commitFor(p.wt, 1);
  p.ok("tick", "1.1", first);
  const ticked = p.item(1).steps[0];
  p.ok("tick", "1.1", first);
  assert.deepEqual(kept(p.item(1).steps[0]), kept(ticked));
  const branch = p.item(1).link.branch;
  const next = gitIn(p.main, "commit-tree", `${branch}^{tree}`, "-p", branch, "-m", "more é").trim();
  gitIn(p.main, "update-ref", `refs/heads/${branch}`, next);
  p.ok("tick", "1.1", next, "--by", "you");
  assert.deepEqual(kept(p.item(1).steps[0]), kept(ticked));
  assert.equal(p.item(1).steps[0].commit, next);
});

test("stepStory, as the dashboard calls it, keeps the first tick of a ticked step", () => {
  const Stories = require("../../scripts/story/stories");
  const doneAt = "2026-11-20T09:00:00.000Z";
  const step = { id: 1, type: "task", text: "line", done: true, doneAt, doneBy: "claude", resolution: { kind: "done", by: "claude", at: doneAt } };
  const list = { ...Stories.emptyList(), items: [{ id: 1, title: "Cart é", kind: "feature", steps: [step], nextStep: 2, doneWhen: ["line"] }] };
  const again = Stories.stepStory(list, "1", { step: 1, done: true }, { by: "you", now: Date.parse("2026-12-01T09:00:00.000Z") });
  assert.ok(!again.error, again.error);
  assert.deepEqual(kept(again.item.steps[0]), kept(step));
});
