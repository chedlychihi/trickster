// story-list-line.md values 5 and 6 (#1191; before it #438 Fix 8, the batch's scope lock): while a line is set `story idea`
// writes a plain Inbox idea (listed, triageable, no flag, no place in the order, never changing the line or a planned story)
// and `story add` refuses. No idea gets an end date and none is declined by itself. The story CLI in a temp project
// (spaces, non-ASCII letters, helpers/simplify.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { simplify } = require("../helpers/simplify");

const T = { timeout: 120000 };
const isIdea = (one) => one.inbox === true || one.stage === "inbox";

/** stories #1 (the seed) and #2 above the line */
function lined(t) {
  const p = simplify(t);
  p.ok("add", "Planned story é", "--done-when", "it works");
  p.ok("line", "after", "2");
  return p;
}

test("with a line set, `story idea` writes a plain Inbox idea that `story list` shows (the sweep has no Triage section: #713)", T, (t) => {
  const p = lined(t);
  p.ok("idea", "Rename the badge ü", "--why", "Why and what");
  const idea = p.byTitle("Rename the badge ü");
  assert.equal(idea.stage, "inbox");
  assert.equal(Object.hasOwn(p.list().items.find((one) => one.id === idea.id), "hidden"), false, "no hidden flag is written");
  assert.match(p.ok("list"), /Inbox \(1\)[^]*Rename the badge/);
});

test("with a line set, an idea can be triaged at once", T, (t) => {
  const p = lined(t);
  p.ok("idea", "Rename the badge ü", "--why", "Why and what");
  p.ok("triage", String(p.id("Rename the badge ü")), "decline", "--reason", "not now é");
  assert.notEqual(p.byTitle("Rename the badge ü").stage, "inbox", "it left the Inbox by the decline");
  assert.equal(p.facts().filter((fact) => fact.kind === "triaged" && fact.data?.exit === "decline").length, 1);
});

test("with no line an idea is visible: no hidden flag, on the board", T, (t) => {
  const p = simplify(t);
  p.ok("idea", "Rename the badge ü", "--why", "Why and what");
  assert.notEqual(p.byTitle("Rename the badge ü").hidden, true);
  assert.match(p.ok("list"), /Rename the badge/);
});

test("an idea never changes the line or a planned story, gets no place and no end date", T, (t) => {
  const p = lined(t);
  const before = [JSON.stringify(p.list().line), JSON.stringify(p.item(2))];
  p.ok("idea", "Rename the badge ü", "--why", "Why and what");
  p.ok("idea", "A reviewer's finding é", "--why", "Why and what", "--from", "2");
  assert.deepEqual([JSON.stringify(p.list().line), JSON.stringify(p.item(2))], before);
  for (const title of ["Rename the badge ü", "A reviewer's finding é"]) {
    const idea = p.byTitle(title);
    assert.equal(idea.stage, "inbox", "listed in the Inbox, not hidden");
    assert.equal(JSON.parse(require("node:fs").readFileSync(p.listFile, "utf8")).items.find((one) => one.title === title).order ?? null, null, "no place in the saved list");
    assert.equal(idea.expiresAt ?? null, null, "no end date");
    assert.equal(Object.hasOwn(idea, "filedInBatch"), false);
  }
});

test("`story add` refuses while a line is set, pointing to story idea; nothing written", T, (t) => {
  const p = lined(t);
  p.refuses(["add", "A new story é"], /A line is set: new work goes through story idea/);
});

// Guards (#732): what the plan's own views keep, and what the sweep never does
test("the sweep never declines an old idea by itself, with a line or without", T, (t) => {
  const p = lined(t);
  p.ok("idea", "Old idea é", "--why", "Why and what");
  p.ok("idea", "Old finding ü", "--why", "Why and what", "--from", "2");
  for (const title of ["Old idea é", "Old finding ü"]) p.patch(p.id(title), { touchedAt: "2026-01-01T00:00:00.000Z", expiresAt: "2026-01-15T00:00:00.000Z" });
  for (const line of [true, false]) {
    if (!line) p.ok("line", "none");
    p.ok("sweep");
    for (const title of ["Old idea é", "Old finding ü"]) assert.equal(isIdea(p.byTitle(title)), true, title);
  }
  assert.deepEqual(p.facts().filter((fact) => fact.kind === "triaged" && fact.data?.exit === "decline"), []);
});

test("an idea is no planned step and not counted by the line; it is one more open story in status", T, (t) => {
  const p = lined(t);
  const status = () => JSON.parse(p.ok("status", "--json", "--no-file"));
  const total = (m) => m.noTrack.open + m.tracks.reduce((sum, track) => sum + track.rows.length + track.later.length, 0); // placed or not, the idea is one more open story
  const open = total(status()), line = p.ok("line");
  p.ok("idea", "Rename the badge ü", "--why", "Why and what");
  const model = status();
  assert.deepEqual(model.goal.steps.map((step) => step.story).filter((id) => id === p.id("Rename the badge ü")), []);
  assert.equal(total(model), open + 1, "counted in the open number");
  assert.equal(p.ok("line"), line, "the line's count and its stories are as before");
});

test("an idea accepted by an agent does not come above the line", T, (t) => {
  const p = lined(t);
  p.ok("idea", "Sneak é", "--why", "Why and what");
  const id = String(p.id("Sneak é"));
  p.as("builder", "triage", id, "accept");
  const list = p.list();
  assert.ok(isIdea(p.byTitle("Sneak é")) || p.byTitle("Sneak é").order > list.line.order, "still an idea, or below the line");
});
