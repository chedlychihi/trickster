// #249 the context warning (docs/specs/session-checkpoint.md, Flow 1-2): hook guided-collab reads the context size from the
// transcript and adds one line at handoff.warnTokens, once per session until a compact. The checkpoint itself:
// test/session-checkpoint.test.js. Every hook runs as a child that ends before the test does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { checkpointProject, usageLine, userLine, transcript, promptOf, compactOf } = require("./helpers/checkpoint");

const COMPACT_LINE = /Context 120k: run \/compact now \(work is live; a checkpoint is saved first\)\./;
const CLEAR_LINE = /Context 120k: save the hand-off \(`trickster story handoff session .+`\), then \/clear and orchestrate\./;

test("warns from 120000 tokens (the three usage counters summed), never at 119999", (t) => {
  const p = checkpointProject(t);
  const below = p.hook("guided-collab", promptOf(transcript(p, [userLine("hi"), usageLine(119999)])));
  assert.equal(below.status, 0, below.stderr);
  assert.doesNotMatch(below.context, /Context \d+k/);
  const at = p.hook("guided-collab", promptOf(transcript(p, [userLine("hi"), usageLine(119999), usageLine(120000)])));
  assert.match(at.context, CLEAR_LINE);
});

test("warns once: a second prompt of the same session gets no line", (t) => {
  const p = checkpointProject(t);
  const file = transcript(p, [usageLine(130000)]);
  assert.match(p.hook("guided-collab", promptOf(file)).context, /Context 130k: /);
  assert.doesNotMatch(p.hook("guided-collab", promptOf(file)).context, /Context \d+k/);
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(p.state, "context-warned.json"), "utf8"))), ["s1"], "the mark holds this session");
});

test("warns again after a checkpoint of the same session (a compact keeps the session id)", (t) => {
  const p = checkpointProject(t);
  const file = transcript(p, [usageLine(125000)]);
  assert.match(p.hook("guided-collab", promptOf(file)).context, /Context 125k: /);
  assert.equal(p.hook("checkpoint", compactOf("manual")).status, 0);
  assert.match(p.hook("guided-collab", promptOf(file)).context, /Context 125k: /);
});

test("warns again for a new session id, and the mark keeps only the newest session", (t) => {
  const p = checkpointProject(t);
  const file = transcript(p, [usageLine(125000)]);
  assert.match(p.hook("guided-collab", promptOf(file, "s1")).context, /Context 125k: /);
  assert.match(p.hook("guided-collab", promptOf(file, "s2")).context, /Context 125k: /);
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(p.state, "context-warned.json"), "utf8"))), ["s2"]);
});

test("takes the main-thread size: a newer sidechain entry is skipped, larger or smaller", (t) => {
  const p = checkpointProject(t);
  const small = p.hook("guided-collab", promptOf(transcript(p, [usageLine(130000), usageLine(10, { isSidechain: true })]), "a"));
  assert.match(small.context, /Context 130k: /, "a small sidechain entry does not hide the main thread's size");
  const large = p.hook("guided-collab", promptOf(transcript(p, [usageLine(50000), usageLine(200000, { isSidechain: true })]), "b"));
  assert.equal(large.status, 0, large.stderr);
  assert.doesNotMatch(large.context, /Context \d+k/, "a large sidechain entry is no main-thread size");
});

test("skips a zero-usage entry and a partial last line", (t) => {
  const p = checkpointProject(t);
  const zero = p.hook("guided-collab", promptOf(transcript(p, [usageLine(120000), usageLine(0)]), "a"));
  assert.match(zero.context, /Context 120k: /);
  const partial = p.hook("guided-collab", promptOf(transcript(p, [usageLine(121000)], '{"type":"assistant","message":{"usage":{"input_tok'), "b"));
  assert.equal(partial.status, 0, partial.stderr);
  assert.match(partial.context, /Context 121k: /);
});

test("a transcript with no usage entry gives no line and exit 0, the first big entry then gives it", (t) => {
  const p = checkpointProject(t);
  const none = p.hook("guided-collab", promptOf(transcript(p, [userLine("hi")])));
  assert.equal(none.status, 0, none.stderr);
  assert.doesNotMatch(none.context, /Context \d+k/);
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [userLine("hi"), usageLine(140000)]))).context, /Context 140k: /);
});

test("reads only the file's last 256 KB: a big entry before it does not count", (t) => {
  const p = checkpointProject(t);
  const padding = Array.from({ length: 300 }, (_, at) => userLine(`${at} ${"x".repeat(1000)}`));
  const file = transcript(p, [usageLine(500000), ...padding, usageLine(130000)]);
  assert.match(p.hook("guided-collab", promptOf(file, "a")).context, /Context 130k: /);
  const old = transcript(p, [usageLine(500000), ...padding]);
  assert.doesNotMatch(p.hook("guided-collab", promptOf(old, "b")).context, /Context 500k/);
});

test("live work (an agent running) gets the /compact line", (t) => {
  const p = checkpointProject(t);
  p.agent("builder", "#1 A story");
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [usageLine(120000)]))).context, COMPACT_LINE);
});

test("live work (a story in building with an open step) gets the /compact line", (t) => {
  const p = checkpointProject(t);
  p.add("Build it", { stage: "building", branch: "feature/b", steps: ["write the hook"] });
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [usageLine(120000)]))).context, COMPACT_LINE);
});

test("a story in spec only is not live: the hand-off and /clear line", (t) => {
  const p = checkpointProject(t);
  p.add("Only a spec", { stage: "spec", steps: ["ask the questions"] });
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [usageLine(120000)]))).context, CLEAR_LINE);
});

test("handoff.warnTokens moves the limit (1000 → a 2000-token context warns)", (t) => {
  const p = checkpointProject(t, { handoff: { warnTokens: 1000 } });
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [usageLine(2000)]))).context, /Context 2k: /);
});
