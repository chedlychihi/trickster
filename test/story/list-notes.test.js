// Punch lists that empty themselves, part 2 of the triage pass (docs/specs/triage-pass.md values 9 and 10, story #917;
// Test plan: journey list-notes). The batch-done half (value 11) is gone (no note is packed any more, #1151), the rules
// test/unit/list-notes-rules.test.js. The triage pass of part 1 (pack, answer, check, apply, undo) is reused as it is:
// test/helpers/triage-pass.js; this part adds only the helpers of test/helpers/list-notes.js (the shapes of a note).
//
// Interface assumed (the spec fixes the commands, not these lines):
//   story show <punch list>      `<n> open notes, oldest <d> days`, then each file as a heading line (`src/cart.js`, a note without
//                                one under `(no file)`), under it `  <number>. <text after "<file>: "> (from #<story>)`; no card,
//                                no "Done when"; closed notes are neither counted nor listed
//   story log <list> --kind note  refused for everyone: old lists take no new find (docs/specs/board-keeps-itself.md value 7, #1151)
//   story notes --for <id>       the open notes whose files are in that story's spec `## Touches` (read from git as the planner does),
//                                at most 5, oldest first, lines `<k>. #<list> note <n>: <text>`; a proposed file does not count
//   story notes --for <id> --take <list>.<n>[,<list>.<n>]
//                                closes each as `taken by #<id>` (closed.by) and prints the line for the spec (the note's text);
//                                a note not offered for that story, or already closed, is refused and nothing is written
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { fresh, open, note, punch, notesProject, specOf, notesOf, openOf, offered } = require("../helpers/list-notes");

const CLI = path.join(ROOT, "bin", "trickster.js");
const CHILD_LIMIT_MS = 100000; // a child that hangs is stopped before the test's own limit
const MARKUP ='src/cart.js: <b>bold</b> & "q" <script>x</script>';
const list50 = () => punch(50, [
  note("src/cart.js: rounds wrong", { days: 10, from: 21 }), note("src/badge.js: wrong colour", { days: 4, from: 22 }), note(MARKUP, { days: 2, from: 21 }),
  note("src/cart.js: old leftover", { days: 20, closed: "taken by #30" }), note("flaky somewhere in the suite", { days: 3 })]);

test("show: a punch list prints its open notes, the oldest, and the notes grouped by file with their story, and no card", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [list50()]);
  const shown = p.cli(["show", "50"]);
  assert.equal(shown.status, 0, shown.stderr);
  const lines = shown.stdout.split(/\r?\n/);
  assert.match(shown.stdout, /\b4 open notes, oldest 10 days\b/);
  const at = (pattern) => lines.findIndex((one) => pattern.test(one));
  assert.ok(at(/^\s*src\/cart\.js\s*$/) >= 0 && at(/^\s*src\/badge\.js\s*$/) >= 0 && at(/^\s*\(no file\)\s*$/) >= 0, shown.stdout);
  assert.ok(at(/^\s*src\/cart\.js\s*$/) < at(/^\s*1\.\s.*rounds wrong.*#21/) && at(/^\s*1\.\s.*rounds wrong.*#21/) < at(/^\s*src\/badge\.js\s*$/), "note 1 sits under its file with its story");
  assert.ok(at(/^\s*2\.\s.*wrong colour.*#22/) > at(/^\s*src\/badge\.js\s*$/), "note 2 sits under src/badge.js");
  assert.ok(at(/^\s*5\.\s.*flaky somewhere/) > at(/^\s*\(no file\)\s*$/), "an old note without a file is kept, under (no file)");
  assert.ok(shown.stdout.includes('<b>bold</b> & "q" <script>x</script>'), "markup is printed as text");
  assert.doesNotMatch(shown.stdout, /old leftover|Done when/i);
});

test("filing: an old punch list takes no new note, from an agent or the main conversation, and keeps the ones it has", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [punch(50, [note("src/cart.js: first", { from: 21 })]), open(21)]);
  const before = p.raw();
  for (const env of [{}, { TRICKSTER_AGENT: "card-reviewer" }]) {
    const refused = p.cli(["log", "50", "--kind", "note", "src/badge.js: wrong colour"], env);
    assert.notEqual(refused.status, 0, refused.stdout);
    assert.match(refused.stderr, /story idea/, "it says where a find goes");
  }
  assert.equal(p.raw(), before);
  assert.equal(p.cli(["log", "21", "--kind", "note", "an ordinary note"]).status, 0, "an ordinary story's note is as it was");
});

test("a punch list is in no plan and no quick win, and its story is not a card", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [list50(), fresh(1, { size: "S" })]);
  assert.match(p.cli(["show", "50"]).stdout, /4 open notes/, "the punch-list view, so the checks below look at a punch list");
  assert.doesNotMatch(p.cli(["plan", "--path"]).stdout, /Punch list/);
  assert.ok(!JSON.parse(p.cli(["sweep", "--json"]).stdout).quickWins.some((win) => win.id === 50));
  assert.notEqual(p.cli(["card", "brief", "50"]).status, 0, "a punch list has no card");
});

test("for: a spec that touches files offers their open notes, at most 5, oldest first; closed, other files and no file stay out", { timeout: 120000 }, (t) => {
  const notes = [...Array.from({ length: 7 }, (_, at) => note(`src/cart.js: leftover ${at + 1}`, { days: 30 - at * 2, from: 21 })),
    note("src/cart.js: taken", { days: 40, closed: "taken by #30" }), note("src/badge.js: elsewhere", { days: 35 }), note("no file here", { days: 36 })];
  const p = notesProject(t, [punch(50, notes), open(20, { title: "Fix the cart", kind: "fix" })]);
  specOf(p, 20, ["src/cart.js"]);
  const shown = p.cli(["notes", "--for", "20"]);
  assert.equal(shown.status, 0, shown.stderr);
  assert.deepEqual(offered(shown.stdout).map((one) => one.n), [1, 2, 3, 4, 5], "the five oldest of the open notes on src/cart.js: note 1 is the oldest");
  assert.deepEqual(offered(shown.stdout).map((one) => one.k), [1, 2, 3, 4, 5]);
  assert.doesNotMatch(shown.stdout, /elsewhere|no file here|taken/);
});

test("for: a note's text with markup is printed as text", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [punch(50, [note(MARKUP, { from: 21 })]), open(20)]);
  specOf(p, 20, ["src/cart.js"]);
  assert.ok(p.cli(["notes", "--for", "20"]).stdout.includes('<b>bold</b> & "q" <script>x</script>'));
});

test("for: a file an agent added counts only after the yes, so a proposed file is not offered", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [punch(50, [note("rounds wrong", { files: [{ path: "src/cart.js", proposed: true }] }), note("src/cart.js: sure", { files: ["src/cart.js"] })]), open(20)]);
  specOf(p, 20, ["src/cart.js"]);
  assert.deepEqual(offered(p.cli(["notes", "--for", "20"]).stdout).map((one) => one.n), [2]);
});

test("take: a picked note is closed as taken by the story and printed as a line of its spec; the others stay open", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [punch(50, [note("src/cart.js: rounds wrong", { days: 9 }), note("src/cart.js: no tax", { days: 8 }), note("src/cart.js: slow", { days: 7 })]), open(20)]);
  specOf(p, 20, ["src/cart.js"]);
  const done = p.cli(["notes", "--for", "20", "--take", "50.2"]);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.ok(done.stdout.includes("no tax"), "the line for the spec");
  assert.equal(notesOf(p, 50)[1].closed, "taken by #20");
  assert.deepEqual(openOf(p, 50), [1, 3]);
  assert.equal(p.stage(50), "todo", "a punch list with open notes is not Done");
});

test("take: a note not offered for the story, or already taken, is refused and nothing is written", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [punch(50, [note("src/cart.js: a", { days: 9 }), note("src/badge.js: b", { days: 8 }), note("src/cart.js: c", { days: 7, closed: "taken by #30" })]), open(20)]);
  specOf(p, 20, ["src/cart.js"]);
  assert.equal(p.cli(["notes", "--for", "20", "--take", "50.1"]).status, 0, "the offered note is taken");
  const before = p.raw();
  for (const pick of ["50.2", "50.3", "50.1", "50.9"]) {
    const done = p.cli(["notes", "--for", "20", "--take", pick]);
    assert.notEqual(done.status, 0, pick);
    assert.match(done.stderr, new RegExp(pick.replace(".", "\\.")), `${pick} is named`);
  }
  assert.equal(p.raw(), before);
});

test("take: two stories that take the same note at once leave it taken by exactly one", { timeout: 120000 }, async (t) => {
  const p = notesProject(t, [punch(50, [note("src/cart.js: contested", { days: 9 })]), open(20), open(21)]);
  specOf(p, 20, ["src/cart.js"]);
  specOf(p, 21, ["src/cart.js"]);
  const run = (id) => new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, "story", "notes", "--for", String(id), "--take", "50.1"], { cwd: p.wt, env: p.env, windowsHide: true });
    let err = "";
    child.stderr.on("data", (chunk) => { err += chunk; });
    const timer = setTimeout(() => child.kill(), CHILD_LIMIT_MS);
    child.on("close", (status) => { clearTimeout(timer); resolve({ status, err }); });
  });
  const [a, b] = await Promise.all([run(20), run(21)]);
  assert.deepEqual([a.status, b.status].sort(), [0, 1], `one wins: ${a.err}${b.err}`);
  const winner = a.status === 0 ? 20 : 21;
  assert.equal(notesOf(p, 50)[0].closed, `taken by #${winner}`);
  assert.match(a.status === 0 ? b.err : a.err, new RegExp(`taken by .*\\(#${winner}\\)`), "the loser is told who took it");
});

test("the last open note taken closes the punch list: it is Done", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [punch(50, [note("src/cart.js: only one", { days: 9 }), note("src/cart.js: closed before", { closed: "owner" })]), open(20)]);
  specOf(p, 20, ["src/cart.js"]);
  assert.notEqual(p.stage(50), "done");
  assert.equal(p.cli(["notes", "--for", "20", "--take", "50.1"]).status, 0);
  assert.equal(p.stage(50), "done");
});

test("two clones: a note taken in one clone leaves the other clone's list as it is", { timeout: 120000 }, (t) => {
  const a = notesProject(t, [punch(50, [note("src/cart.js: shared", { days: 9 })]), open(20)]);
  const b = notesProject(t, [punch(50, [note("src/cart.js: shared", { days: 9 })]), open(20)]);
  fs.writeFileSync(path.join(b.state, "clone.json"), JSON.stringify({ cloneId: "b" }));
  specOf(a, 20, ["src/cart.js"]);
  specOf(b, 20, ["src/cart.js"]);
  assert.equal(a.cli(["notes", "--for", "20", "--take", "50.1"]).status, 0);
  assert.equal(notesOf(a, 50)[0].closed, "taken by #20");
  assert.equal(notesOf(b, 50)[0].closed, undefined);
  assert.deepEqual(offered(b.cli(["notes", "--for", "20"]).stdout).map((one) => one.n), [1], "clone b still offers it");
});

test("the session hand-off counts each file's open notes when printed and stores none of them", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [punch(50, [note("src/cart.js: rounds wrong"), note("src/cart.js: second"), note("src/badge.js: old", { closed: "outdated" })]), open(20)]);
  for (const args of [["handoff", "session", "Next: the cart"], ["handoff", "session"]]) {
    const shown = p.cli(args);
    assert.equal(shown.status, 0, shown.stderr);
    assert.match(shown.stdout, /Open punch-list notes: 2\s+src\/cart\.js: 2/);
    assert.doesNotMatch(shown.stdout, /badge|rounds wrong/);
  }
  assert.doesNotMatch(JSON.stringify(require("../../scripts/story/handoffs").readSession(p.state)), /cart\.js/);
});
