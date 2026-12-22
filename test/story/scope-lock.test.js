// #438 Fix 8 (docs/specs/workflow-simplify-part2.md "Fix 8: scope lock, session start"): while a batch is open `story idea`
// writes a plain Inbox idea (#732: listed, swept, triageable, no `hidden` flag, never changing a batch story or its order,
// its expiry started only at Batch done), `story add` refuses, `story batch done` starts the ideas' 14 days and prints their count, and `batch
// clear` is an alias that refuses as `batch done` does while a batch story is open. The story CLI in a temp project
// (spaces, non-ASCII letters, helpers/simplify.js); the dashboard's box text is read from its assets.
const test = require("node:test");
const assert = require("node:assert/strict");
const { simplify } = require("../helpers/simplify");

const T = { timeout: 120000 };
const DAY = 86400000;
const near = (iso, days) => Math.abs(Date.parse(iso) - (Date.now() + days * DAY)) < DAY;
const isIdea = (one) => one.inbox === true || one.stage === "inbox";

/** story #1 (the seed) and #2 in a batch "night" */
function batched(t) {
  const p = simplify(t);
  p.ok("add", "Batch story é", "--done-when", "it works");
  p.ok("batch", "set", "night", "2");
  return p;
}

test("with a batch open, `story idea` writes a plain Inbox idea that `story list` shows (the sweep has no Triage section: #713)", T, (t) => {
  const p = batched(t);
  p.ok("idea", "Rename the badge ü", "--why", "Why and what", "--track", "general");
  const idea = p.byTitle("Rename the badge ü");
  assert.equal(idea.stage, "inbox");
  assert.equal(Object.hasOwn(p.list().items.find((one) => one.id === idea.id), "hidden"), false, "no hidden flag is written");
  assert.match(p.ok("list"), /Inbox \(1\)[^]*Rename the badge/);
});

test("with a batch open, an idea can be triaged at once", T, (t) => {
  const p = batched(t);
  p.ok("idea", "Rename the badge ü", "--why", "Why and what", "--track", "general");
  p.ok("triage", String(p.id("Rename the badge ü")), "decline", "--reason", "not now é");
  assert.notEqual(p.byTitle("Rename the badge ü").stage, "inbox", "it left the Inbox by the decline");
  assert.equal(p.facts().filter((fact) => fact.kind === "triaged" && fact.data?.exit === "decline").length, 1);
});

test("with no batch an idea is visible: no hidden flag, on the board", T, (t) => {
  const p = simplify(t);
  p.ok("idea", "Rename the badge ü", "--why", "Why and what");
  assert.notEqual(p.byTitle("Rename the badge ü").hidden, true);
  assert.match(p.ok("list"), /Rename the badge/);
});

test("an idea never changes the batch or a batch story", T, (t) => {
  const p = batched(t);
  const before = [JSON.stringify(p.list().batch), JSON.stringify(p.item(2))];
  p.ok("idea", "Rename the badge ü", "--why", "Why and what", "--track", "general");
  assert.deepEqual([JSON.stringify(p.list().batch), JSON.stringify(p.item(2))], before);
});

test("`story add` refuses while a batch is open, pointing to story idea; nothing written", T, (t) => {
  const p = batched(t);
  p.refuses(["add", "A new story é"], /Batch open: new work goes through story idea/);
});

test("`story batch done` prints the count of ideas whose 14 days start now, and never says they were kept", T, (t) => {
  const p = batched(t);
  p.ok("idea", "First idea é", "--why", "Why and what", "--track", "general");
  p.ok("idea", "Second idea ü", "--why", "Why and what", "--track", "general");
  p.ok("done", "2");
  const said = p.ok("batch", "done");
  assert.match(said, /\b2\b/);
  assert.doesNotMatch(said, /kept for after the batch/);
  assert.equal(p.list().batch ?? null, null, "the batch is closed");
  for (const title of ["First idea é", "Second idea ü"]) assert.ok(near(p.byTitle(title).expiresAt, 14), title);
  assert.match(p.ok("list"), /First idea/);
});

test("`story batch done` and the `batch clear` alias refuse while a batch story is neither Done nor waiting on the owner", T, (t) => {
  const p = batched(t);
  p.refuses(["batch", "done"], /#2/);
  p.refuses(["batch", "clear"], /#2/);
  assert.ok(p.list().batch, "the batch is still open");
});

test("open Inbox ideas never block Batch done", T, (t) => {
  const p = simplify(t);
  p.ok("idea", "An old idea é", "--why", "Why and what");
  p.ok("add", "Batch story é", "--done-when", "it works");
  p.ok("batch", "set", "night", "2");
  p.ok("done", "2");
  p.ok("batch", "done");
});

test("a reviewer's idea filed in a batch is in the Inbox with no expiry, and expires 14 days after Batch done", T, (t) => {
  const p = batched(t);
  p.ok("idea", "A reviewer's finding é", "--why", "Why and what", "--from", "2", "--track", "general");
  const filed = p.byTitle("A reviewer's finding é");
  assert.equal(filed.stage, "inbox", "listed in the Inbox, not hidden");
  assert.equal(filed.expiresAt ?? null, null, "no expiry while the batch is open");
  p.ok("done", "2");
  p.ok("batch", "done");
  const idea = p.byTitle("A reviewer's finding é");
  assert.equal(isIdea(idea), true);
  assert.ok(near(idea.expiresAt, 14), String(idea.expiresAt));
});

// Guards (#732, they hold today and after): what the batch's own views and the plan keep, and what the sweep never does
test("the sweep never declines an idea filed in a batch while the batch is open, however old", T, (t) => {
  const p = batched(t);
  p.ok("idea", "Old batch idea é", "--why", "Why and what", "--track", "general");
  p.ok("idea", "Old finding ü", "--why", "Why and what", "--from", "2", "--track", "general");
  for (const title of ["Old batch idea é", "Old finding ü"]) p.patch(p.id(title), { touchedAt: "2026-01-01T00:00:00.000Z", expiresAt: undefined });
  p.ok("sweep");
  for (const title of ["Old batch idea é", "Old finding ü"]) assert.equal(isIdea(p.byTitle(title)), true, title);
  assert.deepEqual(p.facts().filter((fact) => fact.kind === "triaged" && fact.data?.exit === "decline"), []);
});

test("the batch's own views list `batch.ids` only; an idea filed in it is no goal step, not on the plan path, one more open story in status", T, (t) => {
  const p = batched(t);
  const status = () => JSON.parse(p.ok("status", "--json", "--no-file"));
  const total = (m) => m.noTrack.open + m.tracks.reduce((sum, track) => sum + track.rows.length + track.later.length, 0); // placed or not, the idea is one more open story
  const open = total(status());
  p.ok("idea", "Rename the badge ü", "--why", "Why and what", "--track", "general");
  const model = status();
  assert.deepEqual(model.goal.steps.map((step) => step.story), [2]);
  assert.equal(total(model), open + 1, "counted in the open number");
  assert.doesNotMatch(p.ok("batch", "show"), /Rename the badge|#3\b/);
  assert.doesNotMatch(p.ok("plan", "--path"), new RegExp(`\\(#${p.id("Rename the badge ü")}\\)`));
});

test("an idea filed in a batch and triaged away is not counted or restamped by Batch done, and loses its flag", T, (t) => {
  const p = batched(t);
  p.ok("idea", "Declined idea é", "--why", "Why and what", "--track", "general");
  p.ok("idea", "Open idea ü", "--why", "Why and what", "--track", "general");
  p.ok("triage", String(p.id("Declined idea é")), "decline", "--reason", "not now");
  const before = p.byTitle("Declined idea é");
  p.ok("done", "2");
  const said = p.ok("batch", "done");
  assert.match(said, /: 1 idea filed/);
  const after = p.byTitle("Declined idea é");
  assert.equal(after.expiresAt, before.expiresAt, "no new expiry on a triaged item");
  assert.equal(after.touchedAt, before.touchedAt, "not touched again");
  assert.equal(Object.hasOwn(after, "filedInBatch"), false, "the flag left with the Inbox");
  assert.ok(near(p.byTitle("Open idea ü").expiresAt, 14));
});

test("a batch idea put on hold loses its flag", T, (t) => {
  const p = batched(t);
  p.ok("idea", "Promoted idea é", "--why", "Why and what", "--track", "general");
  p.ok("hold", String(p.id("Promoted idea é")), "parked é");
  assert.equal(Object.hasOwn(p.byTitle("Promoted idea é"), "filedInBatch"), false);
});
