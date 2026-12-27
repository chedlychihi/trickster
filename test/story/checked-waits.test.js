// Story #931 (docs/specs/checked-waits.md, Test plan journey checked-waits, points 1, 2, 3, 5, 6): a hold that checks itself.
// Points 4, 7, 8, 9 are in checked-waits-2.test.js. Unit rules: test/unit/checked-waits.test.js.
// Interface these tests assume (the spec fixes the first three lines; the rest is this test's choice, to be built):
//   story hold <id> "<why>" [--after <n>|"PR <n>"]… [--until <yyyy-mm-dd>] [--words]   prints one line of: `Ends when #1 is done`,
//     `Ends on 2026-12-20`, `Nothing ends this by itself: asked again on 20-12` (dd-mm); refusals exit 1, stderr, nothing written
//   story hold <id> --still-true            prints the same `asked again on <dd-mm>` line; a subagent (TRICKSTER_AGENT) is refused
//   TRICKSTER_NOW=<iso time>                the clock of the story CLI (store.now); the calendar day is that time's own day
//   the observed pull requests: <state>/view.json prs { "77": { state: "MERGED" | "CLOSED" | "OPEN", branch } }
//   a story's hold: { reason, at, until, ask, days }; after the hold ends the story has `freed: { at, why }` and a log entry by
//     trickster `free again: #1 is done`; `story status` prints `Free again: #2 (Story 2 é): #1 is done`
//   `story orchestrate` (session start) prints `Needs you: 1 wait (about 1 min)` and below it a block `Waits to ask:` with one line
//     per wait (`#2 Story 2 é: "<reason>" (7 days)`), oldest first
const test = require("node:test");
const assert = require("node:assert/strict");
const { waitsProject, DAY0, plus } = require("../helpers/checked-waits");

const asked = (text) => /Needs you:[^\n]*\b1 wait\b/.test(text);
const clear = (text) => !/\bwaits?\b/.test((/Needs you:[^\n]*/.exec(text) || [""])[0]);

test("a hold after a story ends by itself when that story is done: free, the log, the mark and the status line", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  assert.match(p.okAt(DAY0, "hold", "2", "needs the first", "--after", "1"), /Ends when [^\n]*\(#1\) is done/);
  assert.ok(p.heldAt(DAY0, 2));
  p.finish(plus(DAY0, 1), 1);
  const item = p.at(plus(DAY0, 1), 2);
  assert.notEqual(item.stage, "hold");
  assert.equal(item.freed.why, "#1 is done");
  assert.match(JSON.stringify(item.log), /free again: #1 is done/);
  assert.match(JSON.stringify(item.log), /trickster/);
  assert.match(p.okAt(plus(DAY0, 1), "status"), /Free again: Story 2 é \(#2\): Story 1 é \(#1\) is done/);
});

test("a hold after two stories stays until both are done", { timeout: 120000 }, (t) => {
  const p = waitsProject(t, 3);
  p.okAt(DAY0, "hold", "3", "needs both", "--after", "1", "--after", "2");
  p.finish(plus(DAY0, 1), 1);
  assert.ok(p.heldAt(plus(DAY0, 1), 3), "one of two is not enough");
  p.finish(plus(DAY0, 2), 2);
  assert.equal(p.heldAt(plus(DAY0, 2), 3), false);
});

test("a hold after a pull request without a story ends when a teammate's merge shows in the observed pull requests", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  assert.match(p.okAt(DAY0, "hold", "2", "needs the teammate", "--after", "PR 77"), /Ends when PR 77 is merged/);
  p.view({ 77: { state: "OPEN", branch: "feature/x" } });
  assert.ok(p.heldAt(plus(DAY0, 1), 2));
  p.view({ 77: { state: "MERGED", branch: "feature/x", mergedAt: plus(DAY0, 1) } });
  assert.equal(p.heldAt(plus(DAY0, 1), 2), false);
});

test("a hold until a date ends on that day and not the day before", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  assert.match(p.okAt(DAY0, "hold", "1", "after the release", "--until", "2026-12-20"), /Ends on 2026-12-20/);
  assert.ok(p.heldAt("2026-12-19", 1), "the day before");
  assert.equal(p.heldAt("2026-12-20", 1), false, "on the day");
});

test("a wait in words is not asked for 6 days and is asked on day 7 under Needs you", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  assert.match(p.okAt(DAY0, "hold", "1", "two weeks of real use", "--ask"), /Nothing ends this by itself: asked again on 20-12/);
  assert.ok(clear(p.asks(plus(DAY0, 6))), "day 6");
  const text = p.asks(plus(DAY0, 7));
  assert.ok(asked(text), text);
  assert.match(text, /two weeks of real use/);
  assert.match(text, /7 days/);
});

test("still true asks again after 14 days, then 28, and not before", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  p.okAt(DAY0, "hold", "1", "two weeks of real use", "--ask");
  const first = plus(DAY0, 7), second = plus(first, 14), third = plus(second, 28);
  assert.match(p.okAt(first, "hold", "1", "--still-true"), /asked again on 03-01/);
  assert.ok(clear(p.asks(plus(second, -1))));
  assert.ok(asked(p.asks(second)));
  assert.match(p.okAt(second, "hold", "1", "--still-true"), /asked again on 31-01/);
  assert.ok(clear(p.asks(plus(third, -1))));
  assert.ok(asked(p.asks(third)));
});

test("a subagent's --still-true is refused and the hold is unchanged", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  p.okAt(DAY0, "hold", "1", "two weeks of real use", "--ask");
  const before = p.bytes();
  const done = p.as("builder", plus(DAY0, 7), "hold", "1", "--still-true");
  assert.equal(done.status, 1, done.stdout + done.stderr);
  assert.match(done.stderr, /subagent|owner|main conversation/i);
  assert.deepEqual(p.bytes(), before);
});

test("a reason that names an open story with no end given is refused and nothing is written; --ask holds it", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  const before = p.bytes();
  const done = p.go(DAY0, "hold", "2", "waits for #1 to land");
  assert.equal(done.status, 1, done.stdout + done.stderr);
  assert.ok(done.stderr.includes("the reason names Story 1 é (#1): add --after 1, or --ask when that is not the wait"), done.stderr);
  assert.deepEqual(p.bytes(), before);
  p.okAt(DAY0, "hold", "2", "waits for #1 to land", "--ask");
  assert.ok(p.heldAt(DAY0, 2));
});

const REFUSED = [
  ["a story that waits for itself", (p) => ["hold", "1", "x", "--after", "1"], /itself/],
  ["a story that waits for one that waits for it", (p) => { p.okAt(DAY0, "hold", "2", "x", "--after", "1"); return ["hold", "1", "y", "--after", "2"]; }, /#2/],
  ["an Inbox idea", (p) => { p.okAt(DAY0, "idea", "Only an idea ü", "--why", "Why and what"); return ["hold", "1", "y", "--after", String(p.id("Only an idea ü"))]; }, /Inbox|idea/i],
  ["a date that is today", () => ["hold", "1", "y", "--until", DAY0], /future|today/i],
  ["a date in the past", () => ["hold", "1", "y", "--until", "2026-12-01"], /future|past/i],
];
for (const [name, args, pattern] of REFUSED) {
  test(`refuses ${name} and writes nothing`, { timeout: 120000 }, (t) => {
    const p = waitsProject(t);
    const argv = args(p);
    const before = p.bytes();
    const done = p.go(DAY0, ...argv);
    assert.equal(done.status, 1, done.stdout + done.stderr);
    assert.match(done.stderr, pattern);
    assert.deepEqual(p.bytes(), before);
  });
}

test("a held story held again takes the new end only", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  p.okAt(DAY0, "hold", "3", "needs the first", "--after", "1");
  assert.match(p.okAt(DAY0, "hold", "3", "needs the second now", "--after", "2"), /Ends when [^\n]*\(#2\) is done/);
  assert.deepEqual(p.at(DAY0, 3).after.map((entry) => entry.id), [2]);
  assert.equal(p.at(DAY0, 3).hold.reason, "needs the second now");
  p.finish(plus(DAY0, 1), 1);
  assert.ok(p.heldAt(plus(DAY0, 1), 3), "the old end no longer counts");
  p.finish(plus(DAY0, 2), 2);
  assert.equal(p.heldAt(plus(DAY0, 2), 3), false);
});
