// Old punch lists, still readable (docs/specs/board-keeps-itself.md value 16, #1151; before it triage-pass.md values 9 and
// 10): `story show` prints a list's open notes grouped by file, it is in no plan, and nothing files or takes a note.
const test = require("node:test");
const assert = require("node:assert/strict");
const { fresh, note, punch, notesProject, specOf, open } = require("../helpers/list-notes");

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

test("a punch list is in no plan and no quick win, and its story is not a card", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [list50(), fresh(1, { size: "S" })]);
  assert.match(p.cli(["show", "50"]).stdout, /4 open notes/, "the punch-list view, so the checks below look at a punch list");
  assert.doesNotMatch(p.cli(["plan", "--path"]).stdout, /Punch list/);
  assert.ok(!JSON.parse(p.cli(["sweep", "--json"]).stdout).quickWins.some((win) => win.id === 50));
  assert.notEqual(p.cli(["card", "brief", "50"]).status, 0, "a punch list has no card");
});

test("notes are taken no more: story notes is gone and changes nothing", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [punch(50, [note("src/cart.js: rounds wrong", { days: 9 })]), open(20)]);
  specOf(p, 20, ["src/cart.js"]);
  const before = p.raw();
  for (const args of [["notes", "--for", "20"], ["notes", "--for", "20", "--take", "50.1"]]) assert.notEqual(p.cli(args).status, 0, args.join(" "));
  assert.equal(p.raw(), before);
});
