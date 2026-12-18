// The rules of the punch lists, part 2 of the triage pass (docs/specs/triage-pass.md values 9 to 11, story #917): what makes a
// story a punch list (one place, read by `story show`, the pile and the packs alike), and text with markup printed as text.
// The grouping limits and the order are in test/journeys/list-notes-batch.test.js and list-notes.test.js (through the commands).
// Interface assumed: see the header of test/journeys/list-notes.test.js and list-notes-batch.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { fresh, note, punch, notesProject, group, listed } = require("../helpers/list-notes");

const MARKERS = [["kind punch-list", { kind: "punch-list", title: "Leftovers Ω" }], ["title Punch list: tests", { title: "Punch list: tests" }], ["a bracketed punch list title", { title: "[Review] Punch list: Ω" }]];

for (const [name, fields] of MARKERS) {
  test(`punch list by ${name}: shown as one, never a story of the pile, its notes packed`, { timeout: 120000 }, (t) => {
    const p = notesProject(t, [fresh(1), punch(50, [note("src/cart.js: rounds wrong", { days: 10 })], fields)]);
    assert.match(p.cli(["show", "50"]).stdout, /1 open notes?, oldest 10 days/);
    const { text } = p.pack();
    assert.match(text, /#50 note 1 \(src\/cart\.js\)/, "the same rule packs its notes");
    assert.doesNotMatch(text, /#50 \(/, "and leaves the list itself out of the pile of stories");
    assert.match(text, /Pile Ω 1/);
  });
}

test("a story that only sounds like a punch list is a story: no notes view, in the pile", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [fresh(1, { title: "Punchy list of ideas" }), punch(50, [note("src/cart.js: x", { days: 10 })])]);
  assert.match(p.cli(["show", "50"]).stdout, /1 open note/, "a real punch list has the view");
  assert.doesNotMatch(p.cli(["show", "1"]).stdout, /open notes/);
  assert.match(p.pack().text, /#1 \(Punchy list of ideas\)/);
});

test("markup in a note is text in the pack and in the numbered list: nothing is stripped or escaped", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [punch(50, [...Array.from({ length: 3 }, (_, at) => note(`src/cart.js: <i>x${at}</i> & "q"`, { days: 10 }))])]);
  assert.ok(p.pack().text.includes('src/cart.js: <i>x0</i> & "q"'));
  const shown = p.check([group(50, [1, 2, 3], { title: 'Fix <b>cart</b> & "q"' })]);
  assert.equal(shown.status, 0, shown.stdout + shown.stderr);
  assert.ok(listed(shown.stdout)[0].text.includes('Fix <b>cart</b> & "q"'), shown.stdout);
});
