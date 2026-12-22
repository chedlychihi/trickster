// #1178 (docs/specs/speedometer.md, Test plan "Journey speedometer" and -broken, -clone, -off): the line and the hint as
// the next, show and status commands print them, over facts made here.
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../helpers/speedometer");

const { W, world, story, mergedStory, span, verdict, fact, shipped, lineOf, breakdown, under } = S;
const show = (p, id) => p.ok("show", String(id));
const nextAll = (p) => W.nextOk(p);
const status = (p) => p.ok("status", "--no-file");
const stepName = (p, id) => /^next: (.+), by /.exec(W.stories(p, `#${id}`)[0].line)[1];
const ready = (id, ago) => fact(ago, id, 0, "tests-written", { branch: `feature/s${id}`, commit: "c", failing: 1 });

test("speedometer: refused twice for a place, a fix round, merged: the line leads with the round, names each wait, and its parts add up", { timeout: 120000 }, (t) => {
  const p = world(t, [story(1), story(2)]);
  // while it is refused, next names the wait
  p.log([fact(40, 1, 0, "capped", { cap: "inFlight", role: "test-writer" }), fact(40, 1, 20, "capped", { cap: "inFlight", role: "test-writer" })]);
  const waiting = breakdown(lineOf(W.nextOk(p, "#1"), "next while refused"));
  assert.ok(waiting.of("place") >= 39 && waiting.of("place") <= 42, `the wait for a place, about 40 min: ${waiting.of("place")}`);
  // then it starts, gets a fix round, merges
  p.seed([mergedStory(1), story(2)]);
  const B = 600;
  const heart = Array.from({ length: 13 }, (_, i) => fact(B, 2, i * 20, "added", { title: "other" })); // the session is on
  p.log([...heart, fact(B, 1, 0, "capped", { cap: "inFlight", role: "test-writer" }), fact(B, 1, 40, "capped", { cap: "inFlight", role: "test-writer" }),
    ...span(B, 1, "test-writer", 94, 104),
    fact(B, 1, 104, "hold", { reason: "after the other", after: [{ id: 2 }] }), fact(B, 1, 169, "unhold"),
    ...span(B, 1, "builder", 169, 199), fact(B, 1, 199, "built"),
    ...span(B, 1, "code-reviewer", 202, 207), verdict(B, 1, 207, "CHANGES", "a"),
    ...span(B, 1, "builder", 217, 237),
    ...span(B, 1, "code-reviewer", 237, 242), verdict(B, 1, 242, "APPROVED", "b"),
    ...shipped(B, 1, 243, 258)]);
  const line = lineOf(W.nextOk(p, "#1"), "next, merged");
  assert.match(line, /^Needed 1 fix round\b/);
  const got = breakdown(line);
  assert.equal(got.of("place"), 94, line);
  assert.equal(got.of("another"), 65, line);
  assert.equal(got.of("work"), 45, `test-writer 10, builder 30, first review 5: ${line}`);
  assert.equal(got.of("rework"), 25, `after the first CHANGES: ${line}`);
  assert.equal(got.of("checks"), 15, line);
  assert.equal(got.of("fix"), 10, line);
  assert.equal(got.of("nothing"), 1, `nothing running is never folded into other: ${line}`);
  assert.equal(got.of("other"), 3, `a part under 5 min is other: ${line}`);
  assert.equal(got.total, 258, line);
  assert.equal(got.parts.reduce((sum, one) => sum + one.minutes, 0), got.total, line);
  const named = got.parts.filter((one) => !S.CAUSE.other.test(one.words)).map((one) => one.minutes);
  assert.deepEqual(named, [...named].sort((a, b) => b - a), `largest part first: ${line}`);
  assert.doesNotMatch(line, /so far|reopened/);
  assert.equal(lineOf(show(p, 1), "show"), line, "show leads with the same line");
  assert.ok(W.stories(p, "#1")[0].speed, "next --json carries speed");
});

test("speedometer: a wait of 29 minutes has no hint, one of 30 has it with its way out; status shows the hint only", { timeout: 120000 }, (t) => {
  const p = world(t, [story(1)]);
  const at = (ago) => p.log([...span(ago + 20, 1, "builder", 0, 20), fact(ago + 20, 1, 20, "built")]);
  at(29);
  assert.deepEqual(under(nextAll(p), 1), [], "29 minutes: no hint");
  at(30);
  const hint = under(nextAll(p), 1);
  assert.equal(hint.length, 1, `30 minutes: one hint, ${JSON.stringify(hint)}`);
  assert.ok(hint[0].includes(stepName(p, 1)), `review not started: the way out is the story's next step: ${hint[0]}`);
  const seen = status(p);
  assert.ok(seen.includes(hint[0]), `status shows the hint:\n${seen}`);
  assert.doesNotMatch(seen, /Right the first time|Needed \d+ fix|Not reviewed/, "never the whole line");
});

test("speedometer: refused a place, the way out is the oldest story in flight on which nothing runs", { timeout: 120000 }, (t) => {
  const p = world(t, [story(1), story(2), story(3, { addedAt: "2026-10-01T00:00:00.000Z" })]);
  p.log([ready(3, 300), ready(2, 200), ready(1, 60), ...[45, 30, 15].map((ago) => fact(ago, 1, 0, "capped", { cap: "inFlight", role: "builder" }))]);
  const hint = under(nextAll(p), 1);
  assert.equal(hint.length, 1, JSON.stringify(hint));
  assert.match(hint[0], /#3\b/, `the oldest idle story: ${hint[0]}`);
  assert.doesNotMatch(hint[0], /#2\b/);
});

test("speedometer: nothing running after tests-written gets a hint; after a stop with no step due, none", { timeout: 120000 }, (t) => {
  const p = world(t, [story(1), story(2)]);
  p.log([ready(1, 31), ...span(90, 2, "builder", 0, 59)]);
  const out = nextAll(p);
  const hint = under(out, 1);
  assert.equal(hint.length, 1, JSON.stringify(hint));
  assert.ok(hint[0].includes(stepName(p, 1)), `the way out is the next step: ${hint[0]}`);
  assert.deepEqual(under(out, 2), [], "a builder stopped 31 minutes ago, no step was due: counted, no hint");
  assert.ok(breakdown(lineOf(W.nextOk(p, "#2"), "#2")).of("nothing") >= 31, "the wait is still counted");
});

test("speedometer: under 15 minutes, or an open story without a builder: only the quality words; a waiting one still shows its time", { timeout: 120000 }, (t) => {
  const p = world(t, [mergedStory(1), mergedStory(2), story(3), story(4)]);
  const B = 600;
  const quick = (id, end) => [...span(B, id, "builder", 0, 10), verdict(B, id, 10, "APPROVED", "a"), ...shipped(B, id, 10, end)];
  p.log([...quick(1, 14), ...quick(2, 15), ...span(100, 3, "spec-reviewer", 0, 40), fact(40, 4, 0, "capped", { cap: "inFlight", role: "builder" })]);
  assert.match(lineOf(W.nextOk(p, "#1"), "14 min"), /^Right the first time\.?$/);
  assert.equal(breakdown(lineOf(W.nextOk(p, "#2"), "15 min")).total, 15);
  assert.match(lineOf(W.nextOk(p, "#3"), "no builder"), /^Not reviewed(?!.*\d+ (min|h)\b)/);
  const waiting = lineOf(W.nextOk(p, "#4"), "waiting for a place");
  assert.ok(breakdown(waiting).of("place") >= 39, waiting);
  assert.match(waiting, /so far/, "an open story says so far");
});

const BAD = new RegExp(`[${String.fromCharCode(27, 7, 0x202e, 0x2028)}]`);
const HOSTILE = `x${String.fromCharCode(27)}[31m${String.fromCharCode(0x202e)}y${String.fromCharCode(7)}`;

test("speedometer-broken: a cut-off line, a time in the future, bad data and control characters leave next, show and status working", { timeout: 120000 }, (t) => {
  const p = world(t, [mergedStory(1), story(2), story(3)]);
  const B = 600;
  const round = (at, sha) => verdict(B, 1, at, "CHANGES", sha, { classes: [HOSTILE] });
  p.log([...span(B, 1, "builder", 0, 30), round(30, "a"), ...span(B, 1, "builder", 30, 40), round(40, "b"), ...span(B, 1, "builder", 40, 50),
    verdict(B, 1, 50, "APPROVED", "c"), ...shipped(B, 1, 50, 60),
    [-5000000, 2, "agent-started", { role: "builder" }], [10, 2, "hold", { reason: HOSTILE, after: "not a list" }], [9, 2, "verdict", null], [8, 2, "capped", null]],
  [JSON.stringify({ ts: "not a time", story: "3", kind: "agent-started", data: { role: "builder" } }), JSON.stringify({ kind: "agent-stopped" }), "null", "[1,2]",
    '{"ts":"2026-01-01T00:00:00.000Z","story":"1","kind":"agent-st']);
  for (const id of [1, 2, 3]) {
    for (const [what, out] of [["next", W.nextOk(p, `#${id}`)], ["show", show(p, id)]]) {
      assert.doesNotMatch(out, BAD, `${what} #${id}: control characters`);
      assert.doesNotMatch(out, /NaN|undefined|Infinity|-\d+ (min|h)\b/, `${what} #${id}`);
    }
  }
  const line = lineOf(W.nextOk(p, "#1"), "the good story beside the damage");
  assert.match(line, /^Needed 2 fix rounds/);
  assert.equal(breakdown(line).total, 60, line);
  assert.doesNotMatch(nextAll(p), BAD);
  assert.doesNotMatch(status(p), BAD);
});

test("speedometer-clone: another clone's facts are not counted", { timeout: 120000 }, (t) => {
  const p = world(t, [mergedStory(1)]);
  const other = `${p.clone === "z" ? "y" : "z"}-1`;
  const B = 600;
  p.log([...span(B, 1, "builder", 0, 30), verdict(B, 1, 30, "APPROVED", "a"), ...shipped(B, 1, 30, 40),
    ...span(B + 100, other, "builder", 0, 90), verdict(B, other, 20, "CHANGES", "f"), fact(B, other, 5, "capped", { cap: "inFlight" })]);
  const line = lineOf(W.nextOk(p, "#1"), "next");
  assert.match(line, /^Right the first time/);
  assert.equal(breakdown(line).total, 40, line);
});

test("speedometer-off: with waitHintMinutes 0 there is no hint anywhere and show still answers; a higher value moves the hint", { timeout: 120000 }, (t) => {
  const knob = (value) => ({ work: { profiles: { normal: { waitHintMinutes: value } } } });
  for (const value of [0, 60]) {
    const p = world(t, [story(1)], knob(value));
    p.log([ready(1, 45)]);
    assert.deepEqual(under(nextAll(p), 1), [], `knob ${value}: no hint in next`);
    assert.doesNotMatch(status(p), /nothing was running/i, `knob ${value}: no hint in status`);
    assert.match(lineOf(show(p, 1), "show"), /^Not reviewed/);
  }
  const p = world(t, [story(1)], knob(40));
  p.log([ready(1, 45)]);
  assert.equal(under(nextAll(p), 1).length, 1, "45 minutes over a knob of 40");
});
