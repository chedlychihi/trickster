// docs/specs/story-pipeline.md part C (#1116): intake and upkeep. R6 `story idea` needs --why, lists up to 3 close open stories, then files;
// the other filers (Inbox.idea itself) are unchanged. R8 `status` drift lists stories with no description. R10 a track never changes the plan's order.
// Parts A and B already cover R7's attach (set --parent, undo, part of a part), R1-R5, R11; R9 is the orchestrator's behaviour, not a script's.
// Choices of these tests (the spec leaves them open): the --why text is stored as the story's details; a close story is listed as a line
// holding "#<id>" before the filed line; the drift line for a story without details says "no description". Temp project with spaces and accents.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify, story } = require("../helpers/simplify");

const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
const merged = (id, title) => story(id, { title, doneAt: ago(1), resolution: { kind: "done", merged: true, pr: 900 + id, by: "merge", at: ago(1) } });

function project(t, items) {
  const p = simplify(t);
  p.seed(items);
  p.view({});
  fs.writeFileSync(path.join(p.state, "plan.json"), JSON.stringify({ version: 1, tracks: [], needs: [] }, null, 2));
  /** files an idea with --why; returns { filed: its id, listed: the story numbers printed before the filed line } */
  p.idea = (text, why = "Customers lose the discount é at checkout, so we add it") => {
    const done = p.run("idea", text, "--why", why);
    assert.equal(done.status, 0, `story idea: ${done.stdout}${done.stderr}`);
    const lines = done.stdout.split(/\r?\n/);
    const at = lines.findIndex((line) => /^idea\b.*\(#\d+\)\s*$/i.test(line));
    assert.ok(at >= 0, `a filed line in: ${done.stdout}`);
    const listed = lines.slice(0, at).flatMap((line) => [...line.matchAll(/#(\d+)/g)].map((m) => Number(m[1])));
    return { filed: Number(/\(#(\d+)\)\s*$/.exec(lines[at])[1]), listed };
  };
  return p;
}

test("story idea without --why exits 1, names --why and files nothing", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1)]);
  p.refuses(["idea", "Cart discount é"], /--why/);
  p.refuses(["idea", "Cart discount é", "--why", ""], /--why/);
});

test("story idea --why files the story in the Inbox with the why as its description", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1, { title: "Unrelated billing" })]);
  const { filed } = p.idea("Cart discount é", "Shoppers lose the code é at checkout");
  assert.equal(p.item(filed).stage, "inbox");
  assert.match(p.item(filed).details, /Shoppers lose the code é at checkout/);
});

test("a two-line idea keeps its body in the details next to the why, and a why past the details cap is refused", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1, { title: "Unrelated billing" })]);
  const { filed } = p.idea("Cart discount é\nBody line: the code é vanishes", "Customers lose it");
  assert.match(p.item(filed).details, /Body line: the code é vanishes/);
  assert.match(p.item(filed).details, /Why: Customers lose it/);
  // 70000 characters do not fit one Windows command line, so the cap is checked on the function itself
  const { withWhy } = require("../../scripts/story/idea-intake");
  const filedItem = { id: 9, title: "Another idea", details: "Another idea" };
  const refused = withWhy({ item: filedItem, list: { items: [filedItem] } }, "x".repeat(70000));
  assert.ok(refused.error, "a why past the details cap is refused");
  assert.equal(filedItem.details, "Another idea", "the item is left as it was");
});

test("it lists at most 3 open stories with close words, before it files; done and unrelated stories stay out", { timeout: 180000 }, (t) => {
  const items = [1, 2, 3, 4].map((id) => story(id, { title: `Cart discount é flow ${id}` }))
    .concat(story(5, { title: "Billing invoices é" }), merged(6, "Cart discount é old"));
  const p = project(t, items);
  const { listed, filed } = p.idea("Cart discount é code");
  assert.equal(new Set(listed).size, 3, `three close stories, got ${listed}`);
  for (const id of listed) assert.ok([1, 2, 3, 4].includes(id), `#${id} is a close open story`);
  assert.equal(p.item(filed).stage, "inbox", "it still files");
});

test("one close story is listed alone, and no close story lists nothing", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1, { title: "Cart discount é" }), story(2, { title: "Billing invoices é" })]);
  assert.deepEqual(p.idea("Cart discount é code").listed, [1]);
  assert.deepEqual(p.idea("Zebra quagga é").listed, []);
});

test("the other filers are unchanged: Inbox.idea files with no why", { timeout: 60000 }, () => {
  const Inbox = require("../../scripts/story/inbox");
  const done = Inbox.idea({ version: 3, next: 1, items: [], foreign: [] }, "Swept finding é", { by: "sweep", now: new Date().toISOString() });
  assert.ok(!done.error && done.item?.stage === "inbox", JSON.stringify(done.error));
});

test("drift lists the open stories with no description, not the described or finished ones", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1, { details: "" }), story(2, { details: "Why é and what" }), merged(3, "Done bare é")]);
  const lines = p.ok("status", "--no-file").split(/\r?\n/).filter((line) => /no description/i.test(line));
  assert.equal(lines.filter((line) => /#1\b/.test(line)).length, 1, `#1 listed: ${lines}`);
  assert.equal(lines.filter((line) => /#2\b|#3\b/.test(line)).length, 0, `#2 and #3 not listed: ${lines}`);
});

test("a track never changes the plan's order: the plan's stories lead next-list as the plan orders them", { timeout: 180000 }, (t) => {
  const p = project(t, [1, 2, 3, 4].map((id) => story(id)));
  fs.writeFileSync(path.join(p.state, "plan.json"), JSON.stringify({ version: 1, tracks: [{ id: "alpha", name: "alpha", direction: "Why", stories: [1, 2, 3, 4], retiredAt: null }], needs: [] }, null, 2));
  p.ok("batch", "set", "Night é", "3", "1", "2");
  const done = p.run("next-list");
  assert.equal(done.status, 0, done.stderr);
  const ids = done.stdout.split(/\r?\n/).filter((line) => /^\s*\d+\D.*#\d+/.test(line)).map((line) => Number(/#(\d+)/.exec(line)[1]));
  assert.deepEqual(ids.slice(0, 3), [3, 1, 2]);
});
