// Story #931 (docs/specs/checked-waits.md, Test plan "Rules"): the pure rules of scripts/story/waits.js. Interface assumed (new file):
//   dayOf(ms, offsetMinutes)                 the calendar day yyyy-mm-dd at a zone's offset east of UTC (the computer's own day)
//   nextDays(days, waitDays)                 the distance of the next question: null for waitDays 0; the first is waitDays, then twice, at most 28
//   ends(list, item, { view, now, offsetMinutes }) → { ended, why, question }   `why` "#1 is done"; `question` "#1 was dropped" …
//   check(list, id, { why, after: [refs], until, words }, { now, offsetMinutes }) → { error } | { line }
//   freeLines(items, max = 5) → ["Free again: #2 (Title): #1 is done", …, "+<n> more"]
// and wake(list, counts, now, touched) of management-facts.js frees a hold whose ends are reached, once.
const test = require("node:test");
const assert = require("node:assert/strict");
const Waits = require("../../scripts/story/waits");
const { wake } = require("../../scripts/story/management-facts");

const DAY = (day) => Date.parse(`${day}T12:00:00Z`);
const NOW = DAY("2026-12-13");
const story = (id, extra = {}) => ({ id, title: `Story ${id}`, stage: "todo", steps: [], log: [], after: [], ...extra });
const done = (id, extra = {}) => story(id, { stage: "done", resolution: { kind: "done" }, ...extra });
const held = (id, after, hold = {}) => story(id, { stage: "hold", hold: { reason: "needs it", at: "2026-12-01", ...hold }, after });
const ends = (items, id, extra = {}) => Waits.ends({ items }, items.find((one) => one.id === id), { view: {}, now: NOW, offsetMinutes: 0, ...extra });

test("the calendar day follows the zone: midnight in a zone east and west of UTC", { timeout: 120000 }, () => {
  const at = Date.parse("2026-12-13T23:30:00Z"); // 00:30 on the 14th at +01:00, 18:30 on the 13th at -05:00
  assert.equal(Waits.dayOf(at, 0), "2026-12-13");
  assert.equal(Waits.dayOf(at, 60), "2026-12-14");
  assert.equal(Waits.dayOf(at, -300), "2026-12-13");
  const midnight = Date.parse("2026-12-14T00:00:00Z");
  assert.equal(Waits.dayOf(midnight, 120), "2026-12-14");
  assert.equal(Waits.dayOf(midnight - 1, 0), "2026-12-13");
  assert.equal(Waits.dayOf(midnight, -1), "2026-12-13");
});

test("the question days are 7, 14, 28 and stay at 28; waitDays 0 never asks", { timeout: 120000 }, () => {
  assert.equal(Waits.nextDays(undefined, 7), 7);
  assert.equal(Waits.nextDays(7, 7), 14);
  assert.equal(Waits.nextDays(14, 7), 28);
  assert.equal(Waits.nextDays(28, 7), 28);
  assert.equal(Waits.nextDays(20, 10), 28, "at most 28");
  assert.equal(Waits.nextDays(undefined, 0), null);
  assert.equal(Waits.nextDays(7, 0), null);
});

test("a hold ends only when the awaited story's resolution is done", { timeout: 120000 }, () => {
  assert.deepEqual(ends([done(1), held(2, [{ id: 1 }])], 2), { ended: true, why: "#1 is done", question: null });
  const dropped = story(1, { stage: "done", resolution: { kind: "wont-do" } });
  const result = ends([dropped, held(2, [{ id: 1 }])], 2);
  assert.equal(result.ended, false);
  assert.match(result.question, /#1 was dropped/);
});

test("every awaited story must be done: one of two is not an end", { timeout: 120000 }, () => {
  assert.equal(ends([done(1), story(2), held(3, [{ id: 1 }, { id: 2 }])], 3).ended, false);
});

test("a pull request ends the hold only when merged; closed without a merge is a question; an open one is neither", { timeout: 120000 }, () => {
  const items = [held(2, [{ pr: 77 }])];
  assert.equal(ends(items, 2, { view: { prs: { 77: { state: "MERGED" } } } }).ended, true);
  assert.match(ends(items, 2, { view: { prs: { 77: { state: "CLOSED" } } } }).question, /PR 77 was closed/);
  const open = ends(items, 2, { view: { prs: { 77: { state: "OPEN" } } } });
  assert.deepEqual([open.ended, open.question], [false, null]);
});

test("a story that is gone is a question, not an end", { timeout: 120000 }, () => {
  const result = ends([held(2, [{ id: 9 }])], 2);
  assert.deepEqual([result.ended, /#9 is gone/.test(result.question)], [false, true]);
});

test("a date: not reached the day before, reached on the day, in the computer's day", { timeout: 120000 }, () => {
  const items = [held(2, [], { until: "2026-12-14" })];
  assert.equal(ends(items, 2, { now: DAY("2026-12-13") }).ended, false);
  assert.equal(ends(items, 2, { now: DAY("2026-12-14") }).ended, true);
  assert.equal(ends(items, 2, { now: Date.parse("2026-12-13T23:30:00Z"), offsetMinutes: 60 }).ended, true, "00:30 east of UTC is already the 14th");
});

test("a story and a date both must be reached", { timeout: 120000 }, () => {
  const items = [done(1), held(2, [{ id: 1 }], { until: "2026-12-20" })];
  assert.equal(ends(items, 2).ended, false);
  assert.equal(ends(items, 2, { now: DAY("2026-12-20") }).ended, true);
});

test("a duplicate or moved story is followed to the story that took it over, at most 5 steps", { timeout: 120000 }, () => {
  const chain = (length) => [...Array.from({ length }, (_, at) => story(at + 1, { stage: "done", resolution: { kind: "duplicate", to: at + 2 } })), done(length + 1), held(length + 2, [{ id: 1 }])];
  assert.equal(ends(chain(3), 5).ended, true, "three steps then a done story");
  assert.equal(ends(chain(5), 7).ended, true, "five steps");
  const far = ends(chain(6), 8);
  assert.equal(far.ended, false);
  assert.ok(far.question, "six steps: asked");
});

test("a circle of duplicates is a question and ends nothing", { timeout: 120000 }, () => {
  const items = [story(1, { stage: "done", resolution: { kind: "duplicate", to: 2 } }), story(2, { stage: "done", resolution: { kind: "duplicate", to: 1 } }), held(3, [{ id: 1 }])];
  const result = ends(items, 3);
  assert.deepEqual([result.ended, Boolean(result.question)], [false, true]);
});

test("a checked hold that stood 28 days is a question; counted from its date when it has one", { timeout: 120000 }, () => {
  const old = [story(1), held(2, [{ id: 1 }], { at: "2026-11-15" })]; // 28 days on 13-12
  assert.ok(ends(old, 2).question, "28 days");
  assert.equal(ends([story(1), held(2, [{ id: 1 }], { at: "2026-11-16" })], 2).question, null, "27 days");
  const later = [held(2, [], { at: "2026-10-01", until: "2027-02-11" })];
  assert.equal(ends(later, 2).question, null, "a date still to come is no stuck wait");
});

test("two syncs at once free a story once: one log line, one mark", { timeout: 120000 }, () => {
  const list = { items: [done(1), held(2, [{ id: 1 }])], view: {} };
  const first = wake(list, new Map(), NOW, []);
  const second = wake(first, new Map(), NOW, []);
  const item = second.items.find((one) => one.id === 2);
  assert.equal(item.stage, "todo");
  assert.equal(item.hold, undefined);
  assert.deepEqual([item.freed.why, item.freed.at], ["#1 is done", "2026-12-13"]);
  assert.equal(JSON.stringify(item.log).split("free again: #1 is done").length - 1, 1);
  assert.equal(second, first, "the second pass changes nothing");
});

test("a hold whose end is not reached is left alone by wake", { timeout: 120000 }, () => {
  const list = { items: [story(1), held(2, [{ id: 1 }])], view: {} };
  assert.equal(wake(list, new Map(), NOW, []), list);
});

const REFUSALS = [
  ["names an open story with no end", { why: "waits for #1 to land" }, "the reason names #1: add --after 1, or --words when that is not the wait"],
  ["waits for itself", { why: "x", after: ["2"] }, /itself/],
  ["waits for one that waits for it", { why: "x", after: ["3"] }, /#3/],
  ["waits for an Inbox idea", { why: "x", after: ["4"] }, /Inbox|idea/i],
  ["a date that is not in the future", { why: "x", until: "2026-12-13" }, /future/],
];
for (const [name, input, expected] of REFUSALS) {
  test(`check refuses a hold that ${name}`, { timeout: 120000 }, () => {
    const list = { items: [story(1), story(2), held(3, [{ id: 2 }]), story(4, { stage: "inbox", inbox: true })] };
    const result = Waits.check(list, 2, input, { now: NOW, offsetMinutes: 0 });
    assert.ok(result.error, JSON.stringify(result));
    if (typeof expected === "string") assert.equal(result.error, expected);
    else assert.match(result.error, expected);
  });
}

test("check prints what ends the hold: a story, a date, or nothing by itself with the day it is asked again", { timeout: 120000 }, () => {
  const list = { items: [story(1), story(2)] };
  const check = (input) => Waits.check(list, 2, input, { now: NOW, offsetMinutes: 0, waitDays: 7 });
  assert.equal(check({ why: "x", after: ["1"] }).line, "Ends when #1 is done");
  assert.equal(check({ why: "x", until: "2027-01-10" }).line, "Ends on 2027-01-10");
  assert.equal(check({ why: "x", words: true }).line, "Nothing ends this by itself: asked again on 20-12");
});

test("the free again lines show at most 5, then +<n> more", { timeout: 120000 }, () => {
  const items = Array.from({ length: 7 }, (_, at) => story(at + 1, { freed: { at: "2026-12-13", why: "#9 is done" } }));
  const lines = Waits.freeLines(items, 5);
  assert.equal(lines.length, 6);
  assert.equal(lines[0], "Free again: #1 (Story 1): #9 is done");
  assert.equal(lines[5], "+2 more");
  assert.equal(Waits.freeLines(items.slice(0, 2), 5).length, 2);
});

test("TRICKSTER_NOW moves the story clock only where the tests run (their gh seam is set); a real clone ignores it", { timeout: 120000 }, () => {
  const at = "2026-12-20T12:00:00.000Z";
  assert.equal(Waits.clock({ TRICKSTER_GH: "fake-gh.js", TRICKSTER_NOW: at })(), Date.parse(at));
  assert.equal(Waits.clock({ TRICKSTER_NOW: at }), Date.now, "no seam: the real clock");
  assert.equal(Waits.clock({ TRICKSTER_GH: "fake-gh.js", TRICKSTER_NOW: "not a time" }), Date.now);
});

test("the same read twice gives the same mark and log line, whatever the time of day; the write keeps one line", { timeout: 120000 }, () => {
  const list = { items: [done(1), held(2, [{ id: 1 }])], view: {} };
  const morning = Waits.release(list, Date.parse("2026-12-13T08:00:00Z"));
  const evening = Waits.release(list, Date.parse("2026-12-13T09:30:00Z"));
  assert.deepEqual(morning.items[1], evening.items[1], "one day, one result");
  const kept = Waits.release(morning, Date.parse("2026-12-13T10:00:00Z"));
  assert.equal(kept, morning, "a freed story is not freed again");
  assert.equal(JSON.stringify(kept.items[1].log).split("free again:").length - 1, 1);
});

test("holdFrom keeps only what is well formed and one clean line of reason", { timeout: 120000 }, () => {
  assert.deepEqual(Waits.holdFrom({ reason: "a\nb\x1b[0m", at: "2026-12-01", until: "2026-13-45", ask: 7, days: 3.5 }), { reason: "a b[0m".replace("[", "/"), at: "2026-12-01" });
  assert.deepEqual(Waits.holdFrom({ reason: "x", until: "2027-01-10", ask: "2026-12-20", days: 14 }), { reason: "x", until: "2027-01-10", ask: "2026-12-20", days: 14 });
  assert.equal(Waits.check({ items: [story(2)] }, 2, { why: "x", until: "2026-13-45" }, { now: NOW, offsetMinutes: 0 }).error.startsWith("Usage: trickster story hold"), true);
});
