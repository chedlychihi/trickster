// What makes a story a punch list (one place, read by `story show`): an old list stays readable (#1151 value 7).
const test = require("node:test");
const assert = require("node:assert/strict");
const { fresh, note, punch, notesProject } = require("../helpers/list-notes");

const MARKERS = [["kind punch-list", { kind: "punch-list", title: "Leftovers Ω" }], ["title Punch list: tests", { title: "Punch list: tests" }], ["a bracketed punch list title", { title: "[Review] Punch list: Ω" }]];

for (const [name, fields] of MARKERS) {
  test(`punch list by ${name}: shown as one`, { timeout: 120000 }, (t) => {
    const p = notesProject(t, [fresh(1), punch(50, [note("src/cart.js: rounds wrong", { days: 10 })], fields)]);
    assert.match(p.cli(["show", "50"]).stdout, /1 open notes?, oldest 10 days/);
  });
}

test("a story that only sounds like a punch list is a story: no notes view", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [fresh(1, { title: "Punchy list of ideas" }), punch(50, [note("src/cart.js: x", { days: 10 })])]);
  assert.match(p.cli(["show", "50"]).stdout, /1 open note/, "a real punch list has the view");
  assert.doesNotMatch(p.cli(["show", "1"]).stdout, /open notes/);
});

test("markup in a note is text where the list is shown: nothing is stripped or escaped", { timeout: 120000 }, (t) => {
  const p = notesProject(t, [punch(50, [note('src/cart.js: <i>x</i> & "q"', { days: 10 })])]);
  assert.ok(p.cli(["show", "50"]).stdout.includes('<i>x</i> & "q"'));
});
