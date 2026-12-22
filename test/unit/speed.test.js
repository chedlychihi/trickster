// #1178 (docs/specs/speedometer.md, Test plan "Spans" and "Rules"; values 1-4): read through the next command run in
// process, so no shape of `speedOf` is assumed. One project for the file; each test seeds its stories and facts.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const S = require("../helpers/speedometer");

const { world, story, mergedStory, span, verdict, fact, shipped, lineOf, breakdown, under } = S;
const B = 600;
let p;
const cleanups = []; // the one project lives until the file ends
test.after(() => { for (const clean of cleanups) clean(); });

function next(...args) {
  const out = [], err = [];
  const code = require("../../scripts/story/next").main(args, p.wt, { out: (text) => out.push(text), err: (text) => err.push(text) });
  assert.equal(code, 0, err.join("\n"));
  return out.join("\n");
}
/** the facts of stories `items`; the line of the first of them */
function read(items, events) {
  p ||= world({ after: (fn) => cleanups.push(fn) }, items);
  p.seed(items);
  fs.rmSync(path.join(p.state, "agents-active.json"), { force: true });
  p.log(events);
  return lineOf(next(`#${items[0].id}`), `#${items[0].id}`);
}
const got = (events) => breakdown(read([mergedStory(1)], events));

test("spans: each start ends at its stop, resume and Codex ones too", { timeout: 120000 }, () => {
  const codex = (from, to, end) => [fact(B, 1, from, "codex-started"), fact(B, 1, to, end, { reason: "r" })];
  const time = got([...span(B, 1, "builder", 0, 20), ...codex(20, 35, "codex-done"), ...codex(35, 45, "codex-red"),
    fact(B, 1, 50, "agent-resumed", { role: "builder", agentId: "r" }), fact(B, 1, 60, "agent-stopped", { role: "builder", agentId: "r" }), ...shipped(B, 1, 60, 70)]);
  assert.equal(time.of("work"), 55);
  assert.equal(time.of("nothing"), 5);
  assert.equal(time.total, 70);
});

test("spans: overlapping agents count a minute once", { timeout: 120000 }, () => {
  const time = got([...span(B, 1, "builder", 0, 30), ...span(B, 1, "code-reviewer", 10, 20), ...span(B, 1, "test-writer", 25, 40), ...shipped(B, 1, 40, 50)]);
  assert.equal(time.of("work"), 40);
  assert.equal(time.total, 50);
});

test("spans: a start without a stop is unknown up to the next fact, never work", { timeout: 120000 }, () => {
  const time = got([fact(B, 1, 0, "agent-started", { role: "builder" }), ...shipped(B, 1, 29, 40)]);
  assert.equal(time.of("unknown"), 29);
  assert.equal(time.of("work"), 0);
  assert.equal(time.total, 40);
});

test("spans: an agent still on the running list counts until now", { timeout: 120000 }, () => {
  read([story(1)], [fact(40, 1, 0, "agent-started", { role: "builder" })]);
  fs.writeFileSync(path.join(p.state, "agents-active.json"), JSON.stringify([{ role: "builder", job: "#1 Story 1", since: S.iso(40) }]));
  const line = lineOf(next("#1"), "running");
  const time = breakdown(line);
  assert.ok(time.of("work") >= 40 && time.of("work") <= 41, line);
  assert.equal(time.of("unknown"), 0, line);
  assert.match(line, /so far/);
});

test("spans: a hand-back's late resume within 10 seconds of the stop leaves nobody running (guard, #1172)", { timeout: 120000 }, () => {
  const late = fact(B, 1, 20.05, "agent-resumed", { role: "builder", agentId: "a" });
  const time = got([...span(B, 1, "builder", 0, 20, "a"), late, ...shipped(B, 1, 40, 50)]);
  assert.equal(time.of("work"), 20);
  assert.equal(time.of("nothing"), 20);
  assert.equal(time.of("unknown"), 0);
});

test("rules: each cause of the table gets its minutes, and a pr-shipper after shipped counts as checks and merge", { timeout: 120000 }, () => {
  const time = got([...span(B, 1, "spec-reviewer", 0, 10), fact(B, 1, 10, "critiqued"), fact(B, 1, 22, "spec-agreed"),
    ...span(B, 1, "builder", 28, 48), fact(B, 1, 48, "built"),
    ...span(B, 1, "code-reviewer", 55, 60), verdict(B, 1, 60, "CHANGES", "a"),
    ...span(B, 1, "builder", 68, 78), fact(B, 1, 78, "capped", { cap: "inFlight" }),
    ...span(B, 1, "ci-fixer", 87, 98),
    fact(B, 1, 98, "hold", { after: [{ id: 9 }] }), fact(B, 1, 112, "unhold"),
    fact(B, 1, 112, "look-asked"), fact(B, 1, 127, "look-ok"),
    ...span(B, 1, "code-reviewer", 187, 193), verdict(B, 1, 193, "APPROVED", "b"),
    fact(B, 1, 193, "shipped"), ...span(B, 1, "pr-shipper", 193, 203), fact(B, 1, 209, "merged", { pr: 101 })]);
  const want = { work: 35, answer: 27, nothing: 6, review: 7, fix: 8, rework: 27, place: 9, another: 14, off: 60, checks: 16 };
  for (const [cause, minutes] of Object.entries(want)) assert.equal(time.of(cause), minutes, `${cause}: ${JSON.stringify(time.parts)}`);
  assert.equal(time.total, 209);
});

test("rules: where two causes fit a minute, the first row of the table wins", { timeout: 120000 }, () => {
  const time = got([...span(B, 1, "builder", 0, 10),
    fact(B, 1, 10, "hold", { after: [{ id: 9 }] }), fact(B, 1, 30, "capped", { cap: "inFlight" }), fact(B, 1, 30, "unhold"),
    ...span(B, 1, "builder", 40, 50),
    fact(B, 1, 50, "hold", { after: [{ id: 9 }] }), fact(B, 1, 110, "unhold"), // 60 silent minutes: session off beats the hold
    fact(B, 1, 110, "shipped"), fact(B, 1, 115, "capped", { cap: "inFlight" }), fact(B, 1, 120, "look-asked"), fact(B, 1, 130, "merged", { pr: 101 })]);
  assert.equal(time.of("another"), 20);
  assert.equal(time.of("place"), 10);
  assert.equal(time.of("off"), 60);
  assert.equal(time.of("checks"), 20);
  assert.equal(time.of("answer"), 0);
});

test("rules: a hold in words names no other story", { timeout: 120000 }, () => {
  const time = got([...span(B, 1, "builder", 0, 10), fact(B, 1, 10, "hold", { reason: "later", after: [] }), fact(B, 1, 30, "unhold"),
    ...span(B, 1, "builder", 30, 40), ...shipped(B, 1, 40, 50)]);
  assert.equal(time.of("another"), 0);
  assert.equal(time.of("nothing"), 20);
});

test("rules: the parts are rounded to minutes and the total is their sum", { timeout: 120000 }, () => {
  const time = got([...span(B, 1, "builder", 0, 10.4), fact(B, 1, 10.4, "capped", { cap: "inFlight" }),
    fact(B, 1, 20.8, "shipped"), fact(B, 1, 31.2, "merged", { pr: 101 })]);
  assert.deepEqual(time.parts.map((one) => one.minutes), [10, 10, 10]);
  assert.equal(time.total, 30);
});

test("rules: forced, malformed, ux and spec verdicts are no round", { timeout: 120000 }, () => {
  const forced = [...verdict(B, 1, 30, "CHANGES", "a"), { via: "forced" }];
  const line = read([mergedStory(1)], [...span(B, 1, "builder", 0, 30), forced,
    verdict(B, 1, 31, "CHANGES", "b", { why: "no valid verdict line" }), verdict(B, 1, 32, "CHANGES", "c", {}, "ux-reviewer"),
    verdict(B, 1, 33, "CHANGES", "d", {}, "spec-reviewer"), verdict(B, 1, 35, "APPROVED", "e"), ...shipped(B, 1, 40, 50)]);
  assert.match(line, /^Right the first time/);
  assert.equal(breakdown(line).of("rework"), 0, line);
});

test("rules: without an APPROVED of a code, security or lens reviewer it is Not reviewed", { timeout: 120000 }, () => {
  for (const events of [[], [verdict(B, 1, 30, "APPROVED", "a", {}, "ux-reviewer")], [verdict(B, 1, 30, "BLOCKED", "a")]]) {
    assert.match(read([mergedStory(1)], [...span(B, 1, "builder", 0, 30), ...events, ...shipped(B, 1, 30, 40)]), /^Not reviewed/);
  }
});

test("rules: security and lens rounds count, one per sha, and a class two rounds share is named", { timeout: 120000 }, () => {
  const line = read([mergedStory(1)], [...span(B, 1, "builder", 0, 30),
    verdict(B, 1, 30, "CHANGES", "a", { classes: ["race", "naming"] }, "security-reviewer"), verdict(B, 1, 30, "CHANGES", "a"),
    ...span(B, 1, "builder", 30, 40), verdict(B, 1, 40, "CHANGES", "b", { classes: ["Race"] }, "code-reviewer/tests"),
    ...span(B, 1, "builder", 40, 50), verdict(B, 1, 50, "APPROVED", "c"), ...shipped(B, 1, 50, 60)]);
  assert.match(line, /^Needed 2 fix rounds\b[^:]*race/i);
  assert.doesNotMatch(line, /naming/);
  assert.equal(breakdown(line).of("rework"), 20, line);
});

test("rules: an open round says Fix round, and next counts it from the verdicts", { timeout: 120000 }, () => {
  const line = read([story(1)], [...span(100, 1, "builder", 0, 20), verdict(100, 1, 20, "CHANGES", "a"), ...span(100, 1, "builder", 20, 40),
    verdict(100, 1, 40, "CHANGES", "b"), ...span(100, 1, "builder", 40, 60)]);
  assert.match(line, /^Fix round 2\b/);
  assert.match(next("#1"), /fix round 2:/, "the owner question line, with no `fixes` fact at all");
});

test("rules: after a reopening the clock starts again and the line says so", { timeout: 120000 }, () => {
  const reopened = story(1, { reopened: 1, reopenedAt: S.iso(100), reopenedPr: 101, link: { pr: 101, branch: "feature/s1" } });
  const line = read([reopened], [...span(B, 1, "builder", 0, 200), ...shipped(B, 1, 200, 210), ...span(60, 1, "builder", 0, 40)]);
  assert.match(line, /reopened after the merge/);
  assert.equal(breakdown(line).of("work"), 40, line);
  assert.ok(breakdown(line).total < 120, line);
});

test("rules: no hint names leaving something out, a cap or a route, and no list or status carries the line", { timeout: 120000 }, () => {
  const ready = (id) => fact(90, id, 0, "tests-written", { branch: `feature/s${id}`, commit: "c", failing: 1 });
  read([story(1), story(2), story(3)], [ready(3), ready(1), fact(45, 1, 0, "capped", { cap: "inFlight", role: "builder" }),
    ...span(70, 2, "builder", 0, 20), fact(50, 2, 0, "built")]);
  const out = next();
  const hints = [1, 2, 3].flatMap((id) => under(out, id));
  assert.equal(hints.length, 3, out);
  for (const hint of hints) assert.doesNotMatch(hint, /skip|leave out|without (a |the )?(check|review|question)|raise|bigger|increase|\bcap\b|\broute\b|\btiny\b|hurry|faster/i);
  for (const args of [["list"], ["status", "--no-file"]]) assert.doesNotMatch(p.ok(...args), /Right the first time|Needed \d+ fix round|Not reviewed/, args.join(" "));
});

test("rules: waitHintMinutes is a knob of every work profile, 30 by default, 0 to 1440", { timeout: 120000 }, () => {
  const { withDefaults, validateConfig, FORMAT } = require("../../scripts/lib/config");
  const { PIN } = require("../helpers/project");
  const valid = (waitHintMinutes) => ({ version: FORMAT, trickster: PIN, ...(waitHintMinutes === undefined ? {} : { work: { profiles: { normal: { waitHintMinutes } } } }) });
  for (const [name, profile] of Object.entries(withDefaults(valid()).work.profiles)) assert.equal(profile.waitHintMinutes, 30, name);
  for (const good of [0, 1440]) assert.deepEqual(validateConfig(valid(good)), [], String(good));
  for (const bad of [-1, 1441, 1.5, "30"]) assert.ok(validateConfig(valid(bad)).some((line) => line.startsWith("work.profiles.normal.waitHintMinutes: ")), String(bad));
});
