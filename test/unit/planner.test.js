// The planner's pure rules (docs/specs/planner.md, "Ranking", "Carried over", "Parallel now", "Parked", Test plan
// "Rules", story #87) on a fake list and facts, nothing read from disk. The shapes these tests fix (the spec names the
// functions, not their results): rankPath(list, ctx) → { path: [{ id, unblocks: [ids], … }], cycles: [[ids]] };
// parallelNow(path, list, facts, slots) → { you, agents: [ids], testWriter }.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const planner = () => require(path.join(ROOT, "scripts", "story", "planner.js"));
const NOW = Date.parse("2026-11-27T10:00:00Z");
const story = (id, fields = {}) => ({ id, title: `Story ${id}`, kind: "fix", stage: "todo", size: "M", ...fields });
const waits = (...ids) => ({ after: ids.map((id) => ({ id })) });
const listOf = (...items) => ({ items });
const ranked = (list) => planner().rankPath(list, { facts: [], now: NOW });
const ids = (list) => ranked(list).path.map((entry) => entry.id);
const before = (order, a, b) => assert.ok(order.indexOf(a) >= 0 && order.indexOf(a) < order.indexOf(b), `#${a} before #${b} in ${order}`);

// One list (#1191 value 1): the path is the list's own order; a tag, a stage, a size or a waiter moves nothing
test("rank: the list's order is the path's order: a ship-blocker, leverage, stage, size, a wait or a track moves no story", { timeout: 120000 }, () => {
  const list = listOf(story(1, { size: "L", ...waits(3) }), story(2, { tag: "leverage", size: "S" }), story(3, { stage: "building" }), story(4, waits(3)),
    story(5, { tag: "ship-blocker" }), story(6));
  assert.deepEqual(ids(list), [1, 2, 3, 4, 5, 6]);
  list.items.forEach((item) => { item.order = 7 - item.id; });
  assert.deepEqual(ids(list), [6, 5, 4, 3, 2, 1], "the stories' own numbers are the order");
  assert.deepEqual(ranked(list).path.find((entry) => entry.id === 3).unblocks, [1, 4], "the stories it unblocks, direct waits");
});

test("rank: an after cycle is reported, never looped", { timeout: 120000 }, () => {
  const done = ranked(listOf(story(1, waits(2)), story(2, waits(1)), story(3)));
  assert.ok(done.cycles.some((cycle) => [...cycle].sort().join() === "1,2"), JSON.stringify(done.cycles));
  assert.ok(done.path.some((entry) => entry.id === 3));
});

test("rank: a story waiting on a cycle member stays off the path, as the cycle does", { timeout: 120000 }, () => {
  const order = ids(listOf(story(1, waits(2)), story(2, waits(1)), story(3, waits(1)), story(4, waits(3)), story(5)));
  for (const id of [1, 2, 3, 4]) assert.ok(!order.includes(id), `#${id} off the path: ${order}`);
  assert.deepEqual(order, [5]);
});

test("rank: the path holds at most 6 stories; Done, Inbox and on-hold stories never", { timeout: 120000 }, () => {
  const list = listOf(...[1, 2, 3, 4, 5, 6, 7, 8].map((id) => story(id)), story(9, { stage: "done" }), story(10, { stage: "inbox" }), story(11, { stage: "hold" }));
  const order = ids(list);
  assert.equal(order.length, 6);
  for (const id of [9, 10, 11]) assert.ok(!order.includes(id), `#${id}`);
});

// Lanes: spec / look → you; tests without a tests-written fact → test-writer; a tests-written fact, no agent → agents
const laneList = () => listOf(story(1, { stage: "spec" }), story(2, { stage: "look" }), story(3, { stage: "tests" }), story(4, { stage: "tests" }),
  story(5, { stage: "building" }), story(6, { stage: "tests" }), story(7, { stage: "building", agent: "builder" }));
const written = [5, 6, 7].map((id) => ({ ts: "2026-11-27T09:00:00Z", kind: "tests-written", story: String(id), by: "test-writer" }));

test("parallel: one story per lane, a story in one lane only", { timeout: 120000 }, () => {
  const list = laneList();
  const lanes = planner().parallelNow(ranked(list).path, list, written, 3);
  const taken = [lanes.you, lanes.testWriter, ...lanes.agents].filter((id) => id !== null && id !== undefined);
  assert.equal(new Set(taken).size, taken.length, `no story twice: ${taken}`);
  assert.ok([1, 2].includes(lanes.you), `you: ${lanes.you}`);
  assert.ok([3, 4].includes(lanes.testWriter), `test-writer: ${lanes.testWriter}`);
  assert.ok(!lanes.agents.includes(7), "a story with a running agent takes no slot");
});

test("parallel: the agents' lane respects the slot count", { timeout: 120000 }, () => {
  const list = laneList();
  const path_ = ranked(list).path;
  assert.equal(planner().parallelNow(path_, list, written, 1).agents.length, 1);
  assert.deepEqual([...planner().parallelNow(path_, list, written, 2).agents].sort(), [5, 6]);
});

// The spec-aware planner (docs/specs/spec-aware-planner.md, Test plan "Rules", story #326). The shapes these tests fix:
// ctx.specs is specSources' Map(id → { files, depends, formats }) (its `.note` the "Specs not read" reason) and ctx.config
// the project's { version, planner: { sharedFiles } }; clashesOf(path, specs, { version, shared }) → [{ a, b, files, format }].
const CONFIG = { version: 3, planner: { sharedFiles: ["README.md", "CHANGELOG.md"] } };
const specMap = (fields, note) => Object.assign(new Map(Object.entries(fields).map(([id, one]) => [Number(id), { files: [], depends: [], formats: [], ...one }])), note ? { note } : {});
const rankedWith = (list, extra) => planner().rankPath(list, { facts: [], now: NOW, config: CONFIG, ...extra });
const clashesIn = (list, specs) => planner().clashesOf(rankedWith(list, { specs }).path, specs, { version: CONFIG.version, shared: CONFIG.planner.sharedFiles });
const mergedFact = (id, pr, ts = "2026-11-21T10:00:00Z") => ({ ts, kind: "merged", story: String(id), by: "watcher", data: { pr } });
const mergeStory = (id, pr = 9, fields = {}) => story(id, { stage: "merge", link: { pr }, history: [{ stage: "merge", at: "2026-11-20T10:00:00Z" }], ...fields });
const onPath = (list, id, extra) => rankedWith(list, extra).path.some((entry) => entry.id === id);

test("depends: a Depends on id is a wait, moves no story, and counts once beside an after link", { timeout: 120000 }, () => {
  const list = listOf(story(300, { tag: "leverage" }), story(313));
  assert.deepEqual(rankedWith(list).path.map((entry) => entry.id), [300, 313], "without the spec #300 leads");
  const done = rankedWith(list, { specs: specMap({ 300: { depends: [313] } }) });
  assert.deepEqual(done.path.map((entry) => entry.id), [300, 313], "#300 keeps its place");
  assert.deepEqual(done.path[1].unblocks, [300]);
  const both = rankedWith(listOf(story(300, waits(313)), story(313)), { specs: specMap({ 300: { depends: [313] } }) });
  assert.deepEqual(both.path[1].unblocks, [300], "once");
});

test("depends: a Done, Inbox, on-hold, merged, missing or own id is ignored", { timeout: 120000 }, () => {
  const list = listOf(story(1, { tag: "leverage" }), story(2, { stage: "done" }), story(3, { stage: "inbox" }), story(4, { stage: "hold" }), mergeStory(5), story(6));
  const done = rankedWith(list, { facts: [mergedFact(5, 9)], specs: specMap({ 1: { depends: [2, 3, 4, 5, 77, 1] } }) });
  assert.deepEqual(done.path.map((entry) => entry.id), [1, 6]);
  assert.deepEqual(done.cycles, []);
});

test("depends: a cycle with an after link is reported once", { timeout: 120000 }, () => {
  const list = listOf(story(300, waits(313)), story(313), story(5));
  const done = rankedWith(list, { specs: specMap({ 313: { depends: [300] } }) });
  assert.equal(done.cycles.length, 1, JSON.stringify(done.cycles));
});

test("clashes: #300 and #313 both claim FORMAT 4 → one clash naming both, though #300 depends on #313", { timeout: 120000 }, () => {
  const list = listOf(story(300), story(313));
  assert.deepEqual(clashesIn(list, specMap({ 300: { formats: [4], depends: [313] }, 313: { formats: [4, 5] } })), [{ a: 300, b: 313, files: [], format: 4 }]);
});

test("clashes: none among stories off the path", { timeout: 120000 }, () => {
  const off = listOf(...[1, 2, 3, 4, 5, 6, 7, 8].map((id) => story(id, { order: id })));
  assert.deepEqual(clashesIn(off, specMap({ 7: { files: ["a.js"] }, 8: { files: ["a.js"] } })), []);
});

test("merged (#317): a Waiting merge story with a merged fact for its PR is off the path and named as merged", { timeout: 120000 }, () => {
  const list = listOf(story(1), mergeStory(223), story(5, waits(223)));
  const facts = [mergedFact(223, 9)];
  assert.deepEqual(planner().mergedOf(list, facts), [{ id: 223, pr: 9 }]);
  assert.ok(!onPath(list, 223, { facts }));
});

test("merged (#317): a story waiting only on a merged story counts no wait", { timeout: 120000 }, () => {
  const facts = [mergedFact(223, 9)];
  const done = rankedWith(listOf(mergeStory(223), story(5, waits(223))), { facts });
  assert.deepEqual(done.path.map((entry) => entry.id), [5]);
});

test("merged (#317): an agent-started fact or a stage move after the merged fact puts the story on the path; another PR's fact does not merge it", { timeout: 120000 }, () => {
  const started = { ts: "2026-11-22T10:00:00Z", kind: "agent-started", story: "223", by: "orchestrator", data: { role: "builder" } };
  assert.ok(onPath(listOf(mergeStory(223)), 223, { facts: [mergedFact(223, 9), started] }));
  const moved = mergeStory(223, 9, { history: [{ stage: "merge", at: "2026-11-20T10:00:00Z" }, { stage: "building", at: "2026-11-22T10:00:00Z" }] });
  assert.ok(onPath(listOf(moved), 223, { facts: [mergedFact(223, 9)] }));
  assert.ok(onPath(listOf(mergeStory(223)), 223, { facts: [mergedFact(223, 8)] }), "a merged fact of PR #8 is not PR #9's merge");
});

test("in progress (#317): a story ranked 8th is on the path with its open wait; the 6 other stories stay", { timeout: 120000 }, () => {
  const lever = [1, 2, 3, 4, 5, 6, 7].map((id) => story(id, { tag: "leverage", order: id }));
  const order = ids(listOf(...lever, story(8, { stage: "building", ...waits(9) }), story(9)));
  assert.ok(order.includes(8) && order.includes(9), `${order}`);
  assert.equal(order.filter((id) => id <= 7).length, 6, `6 other stories: ${order}`);
  assert.equal(order.length, 8);
});

test("merged (#317): a To do story whose linked PR merged (a part, nothing started since) is off the path", { timeout: 120000 }, () => {
  const list = listOf(story(1), story(19, { link: { pr: 94 } }));
  assert.ok(!onPath(list, 19, { facts: [mergedFact(19, 94)] }));
});
