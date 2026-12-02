// #438 Fix 8 (docs/specs/workflow-simplify-part2.md "Fix 8: scope lock, session start"): while a batch is open `story idea`
// writes a hidden Inbox idea (not on the board, not in the sweep, never changing a batch story or its order, its expiry
// started only at Batch done), `story add` refuses, `story batch done` shows the ideas and prints their count, and `batch
// clear` is an alias that refuses as `batch done` does while a batch story is open. The story CLI in a temp project
// (spaces, non-ASCII letters, helpers/simplify.js); the dashboard's box text is read from its assets.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify } = require("../helpers/simplify");
const { ROOT } = require("../helpers/project");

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

test("with a batch open, `story idea` writes a hidden idea that the board and the sweep omit", T, (t) => {
  const p = batched(t);
  p.ok("idea", "Rename the badge ü");
  assert.equal(p.byTitle("Rename the badge ü").hidden, true);
  assert.doesNotMatch(p.ok("list"), /Rename the badge/);
  assert.doesNotMatch(p.ok("sweep"), /Rename the badge/);
});

test("with no batch an idea is visible: no hidden flag, on the board", T, (t) => {
  const p = simplify(t);
  p.ok("idea", "Rename the badge ü");
  assert.notEqual(p.byTitle("Rename the badge ü").hidden, true);
  assert.match(p.ok("list"), /Rename the badge/);
});

test("an idea never changes the batch or a batch story", T, (t) => {
  const p = batched(t);
  const before = [JSON.stringify(p.list().batch), JSON.stringify(p.item(2))];
  p.ok("idea", "Rename the badge ü");
  assert.deepEqual([JSON.stringify(p.list().batch), JSON.stringify(p.item(2))], before);
});

test("`story add` refuses while a batch is open, pointing to story idea; nothing written", T, (t) => {
  const p = batched(t);
  p.refuses(["add", "A new story é"], /Batch open: new work goes through story idea/);
});

test("`story batch done` shows the hidden ideas and prints their count", T, (t) => {
  const p = batched(t);
  p.ok("idea", "First idea é");
  p.ok("idea", "Second idea ü");
  p.ok("done", "2");
  const said = p.ok("batch", "done");
  assert.match(said, /\b2\b/);
  assert.equal(p.list().batch ?? null, null, "the batch is closed");
  for (const title of ["First idea é", "Second idea ü"]) assert.notEqual(p.byTitle(title).hidden, true, title);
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
  p.ok("idea", "An old idea é");
  p.ok("add", "Batch story é", "--done-when", "it works");
  p.ok("batch", "set", "night", "2");
  p.ok("done", "2");
  p.ok("batch", "done");
});

test("a hidden idea from a reviewer expires 14 days after Batch done, never while the batch is open", T, (t) => {
  const p = batched(t);
  p.ok("idea", "A reviewer's finding é", "--from", "2");
  assert.equal(p.byTitle("A reviewer's finding é").expiresAt ?? null, null, "no expiry while hidden");
  p.ok("done", "2");
  p.ok("batch", "done");
  const idea = p.byTitle("A reviewer's finding é");
  assert.equal(isIdea(idea) && idea.hidden !== true, true);
  assert.ok(near(idea.expiresAt, 14), String(idea.expiresAt));
});

test("the dashboard's Add-idea box says its idea is kept for after the batch", () => {
  const dir = path.join(ROOT, "scripts", "dashboard");
  const text = (folder) => fs.readdirSync(folder, { withFileTypes: true }).map((entry) => (entry.isDirectory() ? text(path.join(folder, entry.name)) : fs.readFileSync(path.join(folder, entry.name), "utf8"))).join("\n");
  assert.match(text(dir), /kept for after the batch/);
});
