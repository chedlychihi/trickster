// The planner's pure rules (docs/specs/planner.md, "Ranking", "Carried over", "Parallel now", "Parked", Test plan
// "Rules", story #87) on a fake list and facts, nothing read from disk. The shapes these tests fix (the spec names the
// functions, not their results): rankPath(list, ctx) → { path: [{ id, unblocks: [ids], … }], cycles: [[ids]] };
// parallelNow(path, list, facts, slots) → { you, agents: [ids], testWriter }; offPath(list, path) → the parked
// stories; postponed(list, session, facts) → [{ id, times, line }] (session: readSession's { text, at, history }).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

const planner = () => require(path.join(ROOT, "scripts", "story", "planner.js"));
const NOW = Date.parse("2026-11-27T10:00:00Z");
const T = { timeout: 10000 };
const story = (id, fields = {}) => ({ id, title: `Story ${id}`, kind: "fix", stage: "todo", size: "M", ...fields });
const waits = (...ids) => ({ after: ids.map((id) => ({ id })) });
const listOf = (...items) => ({ items });
const ranked = (list) => planner().rankPath(list, { facts: [], now: NOW });
const ids = (list) => ranked(list).path.map((entry) => entry.id);
const before = (order, a, b) => assert.ok(order.indexOf(a) >= 0 && order.indexOf(a) < order.indexOf(b), `#${a} before #${b} in ${order}`);

test("rank: a story 2 others wait on ranks before one 1 waits on; a ship-blocker ranks first", T, () => {
  const list = listOf(story(1), story(2), story(3, waits(2)), story(4, waits(2)), story(5, waits(1)), story(6, { tag: "ship-blocker" }));
  const order = ids(list);
  assert.equal(order[0], 6, "the ship-blocker leads");
  before(order, 2, 1);
  assert.deepEqual(ranked(list).path.find((entry) => entry.id === 2).unblocks, [3, 4], "the stories it unblocks, direct waits");
});

test("rank: a leverage story ranks above a feature that unblocks more, below a ship-blocker", T, () => {
  const order = ids(listOf(story(1, { kind: "feature" }), story(2, waits(1)), story(3, waits(1)), story(4, { tag: "leverage" }), story(5, { tag: "ship-blocker" })));
  before(order, 5, 4);
  before(order, 4, 1);
});

test("rank: two leverage stories keep unblocks, in progress, Next order and estimate between them", T, () => {
  const lev = (id, fields) => story(id, { tag: "leverage", ...fields });
  before(ids(listOf(lev(1), lev(2), story(3, waits(2)))), 2, 1);
  before(ids(listOf(lev(1), lev(2, { stage: "building" }))), 2, 1);
  before(ids(listOf(lev(1, { order: 5 }), lev(2, { order: 1 }))), 2, 1);
  before(ids(listOf(lev(1, { size: "L" }), lev(2, { size: "S" }))), 2, 1);
});

test("rank: a leverage story never precedes a story its after names", T, () => {
  before(ids(listOf(story(1, { kind: "feature" }), story(2, { tag: "leverage", ...waits(1) }))), 1, 2);
});

test("rank: same unblocks: in progress before Todo, then the Next order, then the smaller estimate", T, () => {
  before(ids(listOf(story(1), story(2, { stage: "spec" }))), 2, 1);
  before(ids(listOf(story(1, { order: 9 }), story(2, { order: 3 }))), 2, 1);
  before(ids(listOf(story(1, { size: "L" }), story(2, { size: "S" }))), 2, 1);
});

test("rank: a story never precedes a story its after names, a ship-blocker neither", T, () => {
  before(ids(listOf(story(1, { tag: "ship-blocker", ...waits(2) }), story(2), story(3, waits(1)), story(4, waits(1)))), 2, 1);
});

test("rank: an after cycle is reported, never looped", T, () => {
  const done = ranked(listOf(story(1, waits(2)), story(2, waits(1)), story(3)));
  assert.ok(done.cycles.some((cycle) => [...cycle].sort().join() === "1,2"), JSON.stringify(done.cycles));
  assert.ok(done.path.some((entry) => entry.id === 3));
});

test("rank: a story waiting on a cycle member stays off the path, as the cycle does", T, () => {
  const order = ids(listOf(story(1, waits(2)), story(2, waits(1)), story(3, waits(1)), story(4, waits(3)), story(5)));
  for (const id of [1, 2, 3, 4]) assert.ok(!order.includes(id), `#${id} off the path: ${order}`);
  assert.deepEqual(order, [5]);
});

test("rank: the path holds at most 6 stories; Done, Inbox and on-hold stories never", T, () => {
  const list = listOf(...[1, 2, 3, 4, 5, 6, 7, 8].map((id) => story(id)), story(9, { stage: "done" }), story(10, { stage: "inbox" }), story(11, { stage: "hold" }));
  const order = ids(list);
  assert.equal(order.length, 6);
  for (const id of [9, 10, 11]) assert.ok(!order.includes(id), `#${id}`);
});

// Lanes: spec / look → you; tests without a tests-written fact → test-writer; a tests-written fact, no agent → agents
const laneList = () => listOf(story(1, { stage: "spec" }), story(2, { stage: "look" }), story(3, { stage: "tests" }), story(4, { stage: "tests" }),
  story(5, { stage: "building" }), story(6, { stage: "tests" }), story(7, { stage: "building", agent: "builder" }));
const written = [5, 6, 7].map((id) => ({ ts: "2026-11-27T09:00:00Z", kind: "tests-written", story: String(id), by: "test-writer" }));

test("parallel: one story per lane, a story in one lane only", T, () => {
  const list = laneList();
  const lanes = planner().parallelNow(ranked(list).path, list, written, 3);
  const taken = [lanes.you, lanes.testWriter, ...lanes.agents].filter((id) => id !== null && id !== undefined);
  assert.equal(new Set(taken).size, taken.length, `no story twice: ${taken}`);
  assert.ok([1, 2].includes(lanes.you), `you: ${lanes.you}`);
  assert.ok([3, 4].includes(lanes.testWriter), `test-writer: ${lanes.testWriter}`);
  assert.ok(!lanes.agents.includes(7), "a story with a running agent takes no slot");
});

test("parallel: the agents' lane respects the slot count", T, () => {
  const list = laneList();
  const path_ = ranked(list).path;
  assert.equal(planner().parallelNow(path_, list, written, 1).agents.length, 1);
  assert.deepEqual([...planner().parallelNow(path_, list, written, 2).agents].sort(), [5, 6]);
});

test("offPath: every open story off the path blocking no path story, once; Done, Inbox, on-hold never", T, () => {
  const list = listOf(...[1, 2, 3, 4, 5, 6, 7, 8].map((id) => story(id)), story(9, { stage: "done" }), story(10, { stage: "inbox" }), story(11, { stage: "hold" }));
  const parked = planner().offPath(list, ranked(list).path).map((one) => one.id);
  assert.deepEqual([...parked].sort((a, b) => a - b), [7, 8]);
});

test("offPath: a story a path story waits on is not parked", T, () => {
  const list = listOf(story(1), story(2, waits(1)));
  const parked = planner().offPath(list, [{ id: 2 }]).map((one) => one.id);
  assert.ok(!parked.includes(1));
});

// Carried over: two hand-offs (the saved one and one in its history) naming #3
const session = (texts, at = ["2026-11-26T18:00:00Z", "2026-11-26T22:00:00Z"]) => ({ text: texts.at(-1), at: at.at(-1), history: texts.slice(0, -1).map((text, i) => ({ text, at: at[i] })) });
const carried = (list, saved, facts = []) => planner().postponed(list, saved, facts);

test("carried over: named in 2 hand-offs with no start fact → 'postponed 2 times: speeds up' its waiting stories", T, () => {
  const list = listOf(story(3), story(4, waits(3)), story(5, waits(3)));
  const found = carried(list, session(["Next: #3, then #4", "Still next: #3"])).find((one) => one.id === 3);
  assert.ok(found, "a line for #3");
  assert.match(found.line, /^#3 \(.+\): postponed 2 times: speeds up #4, #5$/);
});

test("carried over: a leverage story speeds up every next story", T, () => {
  const found = carried(listOf(story(3, { tag: "leverage" })), session(["#3 first", "#3 again"])).find((one) => one.id === 3);
  assert.match(found?.line || "", /postponed 2 times: speeds up every next story/);
});

test("carried over: named once, or started after the second hand-off → no line", T, () => {
  const list = listOf(story(3), story(4, waits(3)));
  assert.deepEqual(carried(list, session(["#3 next", "Other work"])), []);
  const started = [{ ts: "2026-11-26T23:00:00Z", kind: "agent-started", story: "3", by: "orchestrator", data: { role: "builder" } }];
  assert.deepEqual(carried(list, session(["#3 next", "#3 next"]), started), []);
  const moved = listOf(story(3, { stage: "spec", stageLog: [{ stage: "spec", at: "2026-11-26T23:00:00Z", by: "claude" }] }), story(4, waits(3)));
  assert.deepEqual(carried(moved, session(["#3 next", "#3 next"])), []);
});

test("carried over: a hand-off history missing or unreadable → no line, no throw", T, () => {
  const list = listOf(story(3));
  for (const saved of [null, undefined, { text: 5, history: "x" }, { history: [null, { text: null }] }]) assert.deepEqual(carried(list, saved), [], JSON.stringify(saved));
});
