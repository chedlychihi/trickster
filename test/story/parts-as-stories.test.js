// A spec's parts as child stories, now only the owner's yes (docs/specs/parts-as-stories.md, story #993; docs/specs/one-pr-per-story.md R3, R8, R9,
// story #1164): the agreeing run with `--split` on a spec whose `## Parts` table has 2+ rows makes one child per row after the first;
// the parent is main, shows the children's stage once part A merged; `story reopen` is the main conversation's. Without `--split` a spec makes
// steps (one-pr-per-story.test.js). Story #1 "Cart totals" on feature/x (checked out in p.wt). Ship: parts-as-stories-ship.test.js.
// Rule tests: test/story/story-reopen.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { inbox, story } = require("../helpers/inbox-work");
const { changesOf } = require("../helpers/simplify");
const { board, say, THREE, SPEC } = require("../helpers/parts-board");

const SPLIT = ["--agreed", "--split"];

test("parts-as-stories: --agreed --split on a 3-row spec makes children for B and C with title, text, marker and parent; the parent is main", { timeout: 300000 }, (t) => {
  const p = board(t);
  const done = p.agreed(...SPLIT);
  assert.equal(done.status, 0, say(done));
  assert.match(done.stdout, /parts: created [^\n]*\(#2\), [^\n]*\(#3\)/);
  const [b, c] = [p.child("B"), p.child("C")];
  assert.deepEqual([b.id, b.title, c.id, c.title], [2, "Cart totals, part B: Children made", 3, "Cart totals, part C: Parent stage"]);
  assert.match(b.details, /src\/cart\.js/, "the spec's Touches");
  assert.equal(p.item(1).level, "main");
  assert.equal(p.items().length, 3, "no child for part A");
  assert.deepEqual(p.steps(), [], "the split path adds no steps");
});

test("parts-as-stories: parts of a planned feature are recorded as joins, the spec as their why", { timeout: 300000 }, (t) => {
  const p = board(t);
  const planned = p.cli(["batch", "set", "Night", "1"]);
  assert.equal(planned.status, 0, say(planned));
  assert.equal(p.agreed(...SPLIT).status, 0);
  const joins = changesOf(p.saved().batch, "joined");
  assert.deepEqual(joins.map((one) => one.id), [2, 3]);
  for (const join of joins) assert.ok(join.why.includes(SPEC) && Number.isFinite(Date.parse(join.at)), JSON.stringify(join));
});

test("parts-as-stories: a story with children that is agreed again makes nothing new, with or without --split", { timeout: 300000 }, (t) => {
  const p = board(t);
  assert.match(p.agreed(...SPLIT).stdout, /parts: created [^\n]*\(#2\), [^\n]*\(#3\)/);
  const again = p.agreed("--agreed");
  assert.equal(again.status, 0, say(again));
  assert.match(again.stdout, /parts: none new/);
  assert.equal(p.items().length, 3);
  assert.deepEqual(p.steps(), [], "children exist: never steps");
});

test("parts-as-stories: a renamed spec finds its children by parent plus letter and makes none twice", { timeout: 300000 }, (t) => {
  const p = board(t);
  assert.match(p.agreed(...SPLIT).stdout, /parts: created [^\n]*\(#2\), [^\n]*\(#3\)/);
  p.git("-C", p.wt, "mv", SPEC, "docs/specs/renamed-1.md");
  p.git("-C", p.wt, "commit", "-qm", "rename the spec");
  const again = p.agreed("--agreed");
  assert.equal(again.status, 0, say(again));
  assert.match(again.stdout, /parts: none new/);
  assert.equal(p.items().length, 3);
});

test("parts-as-stories: a row added later gets a child; a removed row is listed and its child left alone", { timeout: 300000 }, (t) => {
  const p = board(t);
  assert.match(p.agreed(...SPLIT).stdout, /parts: created [^\n]*\(#2\), [^\n]*\(#3\)/);
  const file = path.join(p.wt, ...SPEC.split("/"));
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/^\| C \|.*\n/m, "").replace(/^(\| B \|.*)$/m, "$1\n| D | A later concern | 2 |"));
  p.git("-C", p.wt, "commit", "-qam", "row C out, row D in");
  const again = p.agreed("--agreed");
  assert.equal(again.status, 0, say(again));
  assert.match(again.stdout, /parts: created [^\n]*\(#4\)/);
  assert.match(again.stdout, /removed[^\n]*\bC\b/i, "the removed row is listed");
  assert.ok(p.child("C"), "its child stays");
  assert.equal(p.items().length, 4, "nothing deleted");
  assert.deepEqual(p.steps(), [], "a story with children never gets steps");
});

test("parts-as-stories: a one-part spec, --still-right and --changes make nothing; --agreed --split after them makes the children", { timeout: 300000 }, (t) => {
  const one = board(t, [["A", "The change"]]);
  assert.equal(one.agreed("--agreed").status, 0);
  assert.equal(one.items().length, 1, "a one-part spec: unchanged");
  assert.deepEqual(one.steps(), [], "one row: no steps");
  const p = board(t, THREE, [], "agreed"); // --still-right needs the Owner line
  assert.equal(p.agreed("--still-right", "nothing moved").status, 0);
  assert.equal(p.agreed("--changes").status, 0);
  assert.equal(p.items().length, 1, "only the agreeing run makes children");
  assert.equal(p.agreed(...SPLIT).status, 0);
  assert.equal(p.items().length, 3);
});

test("parts-as-stories: --agreed --split on a sub-story is refused with its text and nothing written", { timeout: 300000 }, (t) => {
  const p = board(t, THREE, [story(5, { title: "Main five", level: "main" })]);
  p.edit((list) => { list.items.find((one) => one.id === 1).parent = 5; });
  const before = [p.head(), p.raw()];
  const done = p.agreed(...SPLIT);
  assert.notEqual(done.status, 0, say(done));
  assert.match(say(done), /\(#1\) is a sub-story of [^\n]*\(#5\): one level only, a part spec belongs on the main story/);
  assert.deepEqual([p.head(), p.raw()], before, "no Owner line, no child, no level change");
});

test("parts-as-stories: a list that cannot take the children is left whole: no half-made parts", { timeout: 300000 }, (t) => {
  const p = board(t, [["A", "The change"], ["B", "x".repeat(200)], ["C", "Parent stage"]]); // child B's title is over the 120-character limit
  const before = p.raw();
  const done = p.agreed(...SPLIT);
  assert.notEqual(done.status, 0, say(done));
  assert.equal(p.raw(), before, "no child C either, the parent not main");
});

test("parts-as-stories: the parent shows its own stage until part A merges, then its children's; Done when all are", { timeout: 300000 }, (t) => {
  const p = board(t, [["A", "Reopen"], ["B", "Children made"]]);
  p.edit((list) => { list.items.find((one) => one.id === 1).link.pr = 5; });
  assert.equal(p.agreed(...SPLIT).status, 0);
  const stage = (id) => p.store().read().items.find((one) => one.id === id).stage;
  const child = (link) => p.edit((list) => { const one = list.items.find((entry) => entry.id === 2); if (link) one.link = link; else delete one.link; });
  p.view({ prs: { 5: { state: "OPEN" } } });
  assert.equal(stage(1), "merge", "its own stage until part A merges");
  p.view({ prs: { 5: { state: "MERGED" } } });
  assert.equal(stage(1), "todo", "part A merged, the child not started: the child's stage");
  child({ pr: 6 });
  p.view({ prs: { 5: { state: "MERGED" }, 6: { state: "OPEN" } } });
  assert.equal(stage(1), "merge", "the child's PR open");
  p.view({ prs: { 5: { state: "MERGED" }, 6: { state: "MERGED" } } });
  assert.equal(stage(1), "done", "its own PR and every child Done");
});

test("parts-as-stories: reopen is refused for a subagent; for the main conversation it keeps the old PR link and counts", { timeout: 300000 }, (t) => {
  const done = { kind: "done", at: "2026-11-01T09:00:00.000Z", by: "claude", pr: 7 };
  const p = inbox(t, [story(5, { title: "Old part", kind: "feature", link: { pr: 7 }, resolution: done, doneAt: done.at })]);
  const refused = p.cli(["reopen", "5", "part B is its own story"], { TRICKSTER_AGENT: "builder" });
  assert.notEqual(refused.status, 0, say(refused));
  assert.match(say(refused), /only the main conversation/);
  assert.equal(p.item(5).resolution.kind, "done", "still Done");
  const ok = p.cli(["reopen", "5", "part B is its own story"]);
  assert.equal(ok.status, 0, say(ok));
  assert.deepEqual([p.item(5).link.pr, p.item(5).reopened, p.item(5).resolution], [7, 1, undefined]);
});

test("parts-as-stories: the parent takes part A's own brief after the parts exist", { timeout: 300000 }, (t) => {
  const p = board(t);
  assert.equal(p.agreed(...SPLIT).status, 0);
  assert.doesNotMatch(say(p.cli(["card", "brief", "1"])), /is a main story/);
});

test("parts-as-stories: a reopened story stays plain; it reads its own stage when it gets children, whatever their stage", { timeout: 300000 }, (t) => {
  const done = { kind: "done", at: "2026-11-01T09:00:00.000Z", by: "claude", pr: 7 };
  const p = inbox(t, [story(5, { title: "Old part", kind: "feature", link: { pr: 7 }, resolution: done, doneAt: done.at }), story(6, { title: "Child", kind: "feature" })]);
  assert.equal(p.cli(["reopen", "5", "it gets parts"]).status, 0);
  p.view({ prs: { 7: { state: "MERGED" } } });
  const stage = (id) => p.store().read().items.find((one) => one.id === id).stage;
  assert.notEqual(p.item(5).level, "main", "reopen no longer makes it main");
  assert.notEqual(stage(5), "done");
  assert.equal(p.cli(["set", "6", "--parent", "5"]).status, 0);
  assert.equal(p.item(5).level, "main", "main once it has a child");
  const list = p.saved();
  Object.assign(list.items.find((one) => one.id === 6), { resolution: { kind: "done", at: done.at, by: "claude", pr: 9 }, doneAt: done.at });
  fs.writeFileSync(p.file, JSON.stringify(list, null, 2));
  assert.equal(stage(5), "todo", "every child Done, its own work (the reopened story) is not: not Done");
});
