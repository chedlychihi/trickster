// Triage and the one list (#1191): a move renumbers, so no number of its own is part of an answer or its undo.
const test = require("node:test");
const assert = require("node:assert/strict");
const { pile, open, main } = require("../helpers/triage-pass");

const dups = (from, to, target = 99) => Array.from({ length: to - from + 1 }, (_, at) => ({ id: from + at, exit: "duplicate", to: target }));

/** The placed stories in the one order, and those above the line */
const ordered = (p) => {
  const list = JSON.parse(p.raw()), placed = list.items.filter((item) => !item.inbox).sort((a, b) => a.order - b.order);
  assert.equal(new Set(placed.map((item) => item.order)).size, placed.length, `no number twice: ${placed.map((item) => item.order)}`);
  return { all: placed.map((item) => item.id), above: placed.filter((item) => item.order < list.line.order).map((item) => item.id) };
};
const lined = (t) => {
  const p = pile(t, [main(10), open(11), open(12), open(13), open(99)]);
  assert.equal(p.cli(["line", "after", "10"]).status, 0);
  p.pack();
  return p;
};

test("one list: undo of a home puts the story back below the line it came from, every number once", { timeout: 120000 }, (t) => {
  const p = lined(t), lines = [{ id: 11, exit: "home", parent: 10 }];
  p.check(lines);
  assert.equal(p.apply(lines).status, 0);
  assert.deepEqual(ordered(p).above, [10, 11], "the part came above the line with its main story");
  assert.equal(p.tri("undo").status, 0);
  assert.deepEqual(ordered(p).above, [10]);
});

test("one list: a move after the pass loses no agreed answer", { timeout: 120000 }, (t) => {
  const p = lined(t), lines = dups(12, 12);
  p.check(lines);
  assert.equal(p.cli(["move", "99", "first"]).status, 0);
  const done = p.apply(lines);
  assert.doesNotMatch(done.stdout, /changed since/, done.stdout);
  assert.equal(p.item(12).resolution?.kind, "duplicate");
});

test("one list: undo after a move restores the story, below the line with every number once", { timeout: 120000 }, (t) => {
  const p = lined(t), lines = dups(12, 12);
  p.check(lines);
  assert.equal(p.apply(lines).status, 0);
  assert.equal(p.cli(["move", "13", "first"]).status, 0);
  const done = p.tri("undo");
  assert.doesNotMatch(done.stdout, /changed since/, done.stdout);
  assert.equal(p.item(12).resolution, undefined);
  const { all, above } = ordered(p);
  assert.ok(all.includes(12) && !above.includes(12), `#12 below the line: ${all} / ${above}`);
});

test("one list: undo never moves a story over a line set after the pass, unless it takes back a home", { timeout: 120000 }, (t) => {
  // no line at the pass: neither the duplicate nor its target rises above a later one
  const none = pile(t, [main(10), open(11), open(12), open(13), open(99)]), lines = dups(12, 12);
  none.pack();
  none.check(lines);
  assert.equal(none.apply(lines).status, 0);
  assert.equal(none.cli(["line", "after", "10"]).status, 0);
  assert.equal(none.tri("undo").status, 0);
  assert.deepEqual(ordered(none).above, [10]);
  // the line moved past the story since: it stays above
  const later = lined(t);
  later.check(lines);
  assert.equal(later.apply(lines).status, 0);
  assert.equal(later.cli(["line", "after", "13"]).status, 0);
  const { above } = ordered(later);
  assert.equal(later.tri("undo").status, 0);
  assert.deepEqual(ordered(later).above, above);
  assert.ok(above.includes(12));
});

test("one list: a home given without a line comes back below a line set since", { timeout: 120000 }, (t) => {
  const p = pile(t, [main(10), open(11), open(12)]), lines = [{ id: 11, exit: "home", parent: 10 }];
  p.pack();
  p.check(lines);
  assert.equal(p.apply(lines).status, 0);
  assert.equal(p.cli(["line", "after", "10"]).status, 0);
  assert.equal(p.tri("undo").status, 0);
  assert.deepEqual(ordered(p).above, [10]);
});
