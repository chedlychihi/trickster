// One branch and one PR per main story (docs/specs/one-pr-per-story.md, story #1164), journey one-pr-per-story, Part A and the size line of Part B:
// the agreeing run (`story spec-ready 1 --agreed|--unattended`) on a `## Parts` table with 2+ rows adds one task step per row
// (`Part <letter>: <concern>`, --serves 1) instead of child stories (R1), within the 10 open steps (R2); `--split` is the owner's yes to the old
// path (R3); a size line only suggests it (R4); a story with children is left on the old path (R9). Fixture: test/helpers/parts-board.js.
// Views, merge ticks and night size: one-pr-per-story-after.test.js; reopen and links: one-pr-per-story-reopen.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { story, CLI } = require("../helpers/inbox-work");
const { makeStep } = require("../../scripts/story/steps");
const { board, say, THREE, SPEC } = require("../helpers/parts-board");

const SPLIT = ["--agreed", "--split"];
const texts = (p) => p.steps().map((step) => step.text);
const open = (count, from = 1) => Array.from({ length: count }, (_, at) => makeStep(from + at, `Earlier step ${from + at}`, { now: Date.parse("2026-12-01T09:00:00Z"), serves: 1 }));
const WHY = "a screen a user sees apart";

test("one-pr-per-story: --agreed on 3 rows adds 3 task steps serving Done-when line 1, no child, the story stays plain", { timeout: 300000 }, (t) => {
  const p = board(t);
  const done = p.agreed("--agreed");
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(texts(p), ["Part A: Reopen", "Part B: Children made", "Part C: Parent stage"]);
  assert.ok(p.steps().every((step) => step.type === "task" && step.serves === 1 && !step.done), JSON.stringify(p.steps()));
  assert.equal(p.items().length, 1, "no sub-story");
  assert.notEqual(p.item(1).level, "main");
});

test("one-pr-per-story: --unattended adds the same steps", { timeout: 300000 }, (t) => {
  const p = board(t);
  assert.equal(p.agreed("--unattended").status, 0);
  assert.deepEqual(texts(p), ["Part A: Reopen", "Part B: Children made", "Part C: Parent stage"]);
  assert.equal(p.items().length, 1);
});

test("one-pr-per-story: a second run, with the same rows, adds no step", { timeout: 300000 }, (t) => {
  const p = board(t);
  assert.equal(p.agreed("--agreed").status, 0);
  const before = p.steps();
  assert.equal(before.length, 3);
  const again = p.agreed("--agreed");
  assert.equal(again.status, 0, say(again));
  assert.deepEqual(p.steps(), before, "the same three steps, the same ids");
});

test("one-pr-per-story: two agreeing runs at the same time make each step once", { timeout: 300000 }, async (t) => {
  const p = board(t);
  const start = () => new Promise((resolve) => {
    const kid = spawn(process.execPath, [CLI, "story", "spec-ready", "1", "--agreed"], { cwd: p.wt, env: p.env, windowsHide: true, stdio: "ignore" });
    kid.on("exit", (code) => { kid.kill(); resolve(code); });
    kid.on("error", () => resolve(-1));
  });
  const codes = await Promise.all([start(), start()]);
  assert.ok(codes.includes(0), `one run succeeds: ${codes}`);
  assert.deepEqual(texts(p), ["Part A: Reopen", "Part B: Children made", "Part C: Parent stage"]);
});

test("one-pr-per-story: a story with no Done-when line is refused, it says to set one, nothing is written", { timeout: 300000 }, (t) => {
  const p = board(t, THREE, [], null, { fields: { doneWhen: [] } });
  const before = [p.head(), p.raw()];
  const done = p.agreed("--agreed");
  assert.notEqual(done.status, 0, say(done));
  assert.match(say(done), /set a Done-when line first/);
  assert.deepEqual([p.head(), p.raw()], before);
});

test("one-pr-per-story: open steps plus the new rows over 10 are refused with the open-step total, nothing is written", { timeout: 300000 }, (t) => {
  const p = board(t, THREE, [], null, { fields: { steps: open(8), nextStep: 9 } });
  const before = [p.head(), p.raw()];
  const done = p.agreed("--agreed");
  assert.notEqual(done.status, 0, say(done));
  assert.match(say(done), /\b8 open steps|open steps\b[^\n]*\b8\b/);
  assert.match(say(done), /main stories/, "it suggests splitting into main stories");
  assert.deepEqual([p.head(), p.raw()], before, "all or nothing: no step, no Owner line");
});

test("one-pr-per-story: the cap counts open steps only: 7 open and 3 rows make 10, ticked steps never count", { timeout: 300000 }, (t) => {
  const ticked = open(5, 8).map((step) => makeStep(step.id, step.text, { now: Date.parse("2026-12-01T09:00:00Z"), serves: 1, done: true }));
  const p = board(t, THREE, [], null, { fields: { steps: [...open(7), ...ticked], nextStep: 13 } });
  const done = p.agreed("--agreed");
  assert.equal(done.status, 0, say(done));
  assert.equal(p.steps().filter((step) => !step.done).length, 10);
  assert.equal(p.steps().filter((step) => /^Part [ABC]:/.test(step.text)).length, 3);
});

test("one-pr-per-story: over 8 build items, spec-ready prints the suggestion to split into part PRs and still passes", { timeout: 300000 }, (t) => {
  const p = board(t, [["A", "Reopen", 3], ["B", "Children made", 3], ["C", "Parent stage", 3]], [], "agreed");
  const done = p.cli(["spec-ready", "1"]);
  assert.equal(done.status, 0, say(done));
  assert.match(done.stdout, /suggest: split into part PRs \(9 build items, over 8\)/);
});

test("one-pr-per-story: the agreeing run on 9 items prints the suggestion too, adds steps and never a split", { timeout: 300000 }, (t) => {
  const p = board(t, [["A", "Reopen", 3], ["B", "Children made", 3], ["C", "Parent stage", 3]]);
  const done = p.agreed("--agreed");
  assert.equal(done.status, 0, say(done));
  assert.match(done.stdout, /suggest: split into part PRs \(9 build items, over 8\)/);
  assert.equal(p.steps().length, 3);
  assert.equal(p.items().length, 1);
});

test("one-pr-per-story: 8 build items are not over the line: steps, no suggestion", { timeout: 300000 }, (t) => {
  const p = board(t, [["A", "Reopen", 3], ["B", "Children made", 3], ["C", "Parent stage", 2]]);
  const done = p.agreed("--agreed");
  assert.equal(done.status, 0, say(done));
  assert.equal(p.steps().length, 3);
  assert.doesNotMatch(say(done), /suggest: split/);
});

test("one-pr-per-story: a `Split: suggested, <why>` line suggests the split with its reason, whatever the size", { timeout: 300000 }, (t) => {
  const p = board(t, THREE, [], "agreed", { body: `Split: suggested, part B is ${WHY}` });
  const done = p.cli(["spec-ready", "1"]);
  assert.equal(done.status, 0, say(done));
  assert.match(done.stdout, /suggest: split into part PRs/);
  assert.ok(done.stdout.includes(WHY), done.stdout);
});

test("one-pr-per-story: --unattended takes no split: steps are added, the suggestion goes in the report", { timeout: 300000 }, (t) => {
  const p = board(t, [["A", "Reopen", 3], ["B", "Children made", 3], ["C", "Parent stage", 3]]);
  const done = p.agreed("--unattended");
  assert.equal(done.status, 0, say(done));
  assert.match(done.stdout, /suggest: split into part PRs/);
  assert.equal(p.steps().length, 3);
  assert.equal(p.items().length, 1, "no child");
});

test("one-pr-per-story: --agreed --split is the owner's yes: children for B and C, no step", { timeout: 300000 }, (t) => {
  const p = board(t, [["A", "Reopen", 3], ["B", "Children made", 3], ["C", "Parent stage", 3]]);
  const done = p.agreed(...SPLIT);
  assert.equal(done.status, 0, say(done));
  assert.match(done.stdout, /suggest: split into part PRs/, "the size line shows on the agreeing run too");
  assert.deepEqual([p.child("B")?.id, p.child("C")?.id], [2, 3]);
  assert.deepEqual(p.steps(), []);
  assert.equal(p.item(1).level, "main");
});

test("one-pr-per-story: --split on a story that has part steps is refused, nothing is written", { timeout: 300000 }, (t) => {
  const p = board(t);
  assert.equal(p.agreed("--agreed").status, 0);
  assert.equal(p.steps().length, 3);
  const before = [p.head(), p.raw()];
  const done = p.agreed(...SPLIT);
  assert.notEqual(done.status, 0, say(done));
  assert.match(say(done), /--split/);
  assert.deepEqual([p.head(), p.raw()], before, "no child, no new commit");
});

test("one-pr-per-story: --split with --still-right is refused, nothing is written", { timeout: 300000 }, (t) => {
  const p = board(t, THREE, [], "agreed");
  const before = [p.head(), p.raw()];
  const done = p.agreed("--still-right", "nothing moved", "--split");
  assert.notEqual(done.status, 0, say(done));
  assert.match(say(done), /--split/);
  assert.deepEqual([p.head(), p.raw()], before);
});

test("one-pr-per-story: --split with --unattended is refused, nothing is written", { timeout: 300000 }, (t) => {
  const p = board(t);
  const before = [p.head(), p.raw()];
  const done = p.agreed("--unattended", "--split");
  assert.notEqual(done.status, 0, say(done));
  assert.match(say(done), /--split/);
  assert.deepEqual([p.head(), p.raw()], before, "no step, no child");
});

test("one-pr-per-story: a row added to the table later gets a step; a removed row is listed and its line ends as spec changed", { timeout: 300000 }, (t) => {
  const p = board(t);
  assert.equal(p.agreed("--agreed").status, 0);
  const file = path.join(p.wt, ...SPEC.split("/"));
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^\| C \|.*\n/m, "").replace(/^(\| B \|.*)$/m, "$1\n| D | A later concern | 2 |"));
  p.git("-C", p.wt, "commit", "-qam", "row C out, row D in");
  const again = p.agreed("--agreed");
  assert.equal(again.status, 0, say(again));
  assert.deepEqual(texts(p), ["Part A: Reopen", "Part B: Children made", "Part C: Parent stage", "Part D: A later concern"]);
  assert.match(again.stdout, /removed[^\n]*\bC\b/i, "the removed row is listed");
  assert.equal(p.steps()[2].resolution?.reason, "spec changed", "its line has ended");
});

test("one-pr-per-story: a sub-story with a Parts table gets steps, not children", { timeout: 300000 }, (t) => {
  const p = board(t, THREE, [story(5, { title: "Main five", level: "main" })]);
  p.edit((list) => { list.items.find((one) => one.id === 1).parent = 5; });
  const done = p.agreed("--agreed");
  assert.equal(done.status, 0, say(done));
  assert.equal(p.steps().length, 3);
  assert.equal(p.items().length, 2, "no child of the sub-story");
});

test("one-pr-per-story: a story that already has part children never gets steps; a missing row gets a child", { timeout: 300000 }, (t) => {
  const p = board(t);
  assert.equal(p.agreed(...SPLIT).status, 0);
  const file = path.join(p.wt, ...SPEC.split("/"));
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^(\| C \|.*)$/m, "$1\n| D | A later concern | 2 |"));
  p.git("-C", p.wt, "commit", "-qam", "row D in");
  const again = p.agreed("--agreed");
  assert.equal(again.status, 0, say(again));
  assert.match(again.stdout, /parts: created [^\n]*\(#4\)/);
  assert.ok(p.child("D"));
  assert.deepEqual(p.steps(), [], "the old path only");
});

test("one-pr-per-story: the lines of the parts the job card names show the running agent", { timeout: 300000 }, (t) => {
  const p = board(t);
  assert.equal(p.agreed("--agreed").status, 0);
  p.edit((list) => { list.items[0].agent = "builder"; });
  const cards = path.join(path.dirname(p.file), "cards");
  fs.mkdirSync(cards, { recursive: true });
  fs.writeFileSync(path.join(cards, "1.json"), JSON.stringify({ id: 1, text: "# Cart totals: parts A and C (#1)\n" }));
  const shown = p.cli(["show", "1"]).stdout;
  assert.match(shown, /Part A: Reopen · builder on it/);
  assert.match(shown, /Part C: Parent stage · builder on it/);
  assert.doesNotMatch(shown, /Part B: Children made · /);
});
