// The planner's pure rules (docs/specs/planner.md, "Ranking", "Carried over", "Parallel now", "Parked", Test plan
// "Rules", story #87) on a fake list and facts, nothing read from disk. The shapes these tests fix (the spec names the
// functions, not their results): rankPath(list, ctx) → { path: [{ id, unblocks: [ids], … }], cycles: [[ids]] };
// parallelNow(path, list, facts, slots) → { you, agents: [ids], testWriter }; offPath(list, path) → the parked
// stories; postponed(list, session, facts) → [{ id, times, line }] (session: readSession's { text, at, history }).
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

test("rank: a story 2 others wait on ranks before one 1 waits on; a ship-blocker ranks first", { timeout: 120000 }, () => {
  const list = listOf(story(1), story(2), story(3, waits(2)), story(4, waits(2)), story(5, waits(1)), story(6, { tag: "ship-blocker" }));
  const order = ids(list);
  assert.equal(order[0], 6, "the ship-blocker leads");
  before(order, 2, 1);
  assert.deepEqual(ranked(list).path.find((entry) => entry.id === 2).unblocks, [3, 4], "the stories it unblocks, direct waits");
});

test("rank: a story others wait on beats leverage; a ship-blocker leads both", { timeout: 120000 }, () => {
  const order = ids(listOf(story(1, { kind: "feature" }), story(2, waits(1)), story(3, waits(1)), story(4, { tag: "leverage" }), story(5, { tag: "ship-blocker" })));
  before(order, 5, 4);
  before(order, 1, 4);
});

test("rank: two leverage stories keep unblocks, in progress, Next order and estimate between them", { timeout: 120000 }, () => {
  const lev = (id, fields) => story(id, { tag: "leverage", ...fields });
  before(ids(listOf(lev(1), lev(2), story(3, waits(2)))), 2, 1);
  before(ids(listOf(lev(1), lev(2, { stage: "building" }))), 2, 1);
  before(ids(listOf(lev(1, { order: 5 }), lev(2, { order: 1 }))), 2, 1);
  before(ids(listOf(lev(1, { size: "L" }), lev(2, { size: "S" }))), 2, 1);
});

test("rank: a leverage story never precedes a story its after names", { timeout: 120000 }, () => {
  before(ids(listOf(story(1, { kind: "feature" }), story(2, { tag: "leverage", ...waits(1) }))), 1, 2);
});

test("rank: same unblocks: in progress before Todo, then the Next order, then the smaller estimate", { timeout: 120000 }, () => {
  before(ids(listOf(story(1), story(2, { stage: "spec" }))), 2, 1);
  before(ids(listOf(story(1, { order: 9 }), story(2, { order: 3 }))), 2, 1);
  before(ids(listOf(story(1, { size: "L" }), story(2, { size: "S" }))), 2, 1);
});

test("rank: a story never precedes a story its after names, a ship-blocker neither", { timeout: 120000 }, () => {
  before(ids(listOf(story(1, { tag: "ship-blocker", ...waits(2) }), story(2), story(3, waits(1)), story(4, waits(1)))), 2, 1);
});

test("rank: ship-blocker, in progress, then the plan's feature position, then as today", { timeout: 120000 }, () => {
  const list = listOf(story(1, { level: "main" }), story(2, { level: "main" }), story(3, { parent: 1 }), story(4, { parent: 2 }), story(5), story(6, waits(5)), story(7, waits(5)), story(8, { parent: 1, stage: "building" }), story(9, { tag: "ship-blocker" }));
  list.batch = { ids: [2, 1] };
  assert.deepEqual(ids(list).slice(0, 5), [9, 8, 4, 3, 5]);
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

test("offPath: every open story off the path blocking no path story, once; Done, Inbox, on-hold never", { timeout: 120000 }, () => {
  const list = listOf(...[1, 2, 3, 4, 5, 6, 7, 8].map((id) => story(id)), story(9, { stage: "done" }), story(10, { stage: "inbox" }), story(11, { stage: "hold" }));
  const parked = planner().offPath(list, ranked(list).path).map((one) => one.id);
  assert.deepEqual([...parked].sort((a, b) => a - b), [7, 8]);
});

test("offPath: a story a path story waits on is not parked", { timeout: 120000 }, () => {
  const list = listOf(story(1), story(2, waits(1)));
  const parked = planner().offPath(list, [{ id: 2 }]).map((one) => one.id);
  assert.ok(!parked.includes(1));
});

// Carried over: two hand-offs (the saved one and one in its history) naming #3
const session = (texts, at = ["2026-11-26T18:00:00Z", "2026-11-26T22:00:00Z"]) => ({ text: texts.at(-1), at: at.at(-1), history: texts.slice(0, -1).map((text, i) => ({ text, at: at[i] })) });
const carried = (list, saved, facts = []) => planner().postponed(list, saved, facts);

test("carried over: named in 2 hand-offs with no start fact → 'postponed 2 times: speeds up' its waiting stories", { timeout: 120000 }, () => {
  const list = listOf(story(3), story(4, waits(3)), story(5, waits(3)));
  const found = carried(list, session(["Next: #3, then #4", "Still next: #3"])).find((one) => one.id === 3);
  assert.ok(found, "a line for #3");
  assert.match(found.line, /^#3 \(.+\): postponed 2 times: speeds up #4, #5$/);
});

test("carried over: a leverage story speeds up every next story", { timeout: 120000 }, () => {
  const found = carried(listOf(story(3, { tag: "leverage" })), session(["#3 first", "#3 again"])).find((one) => one.id === 3);
  assert.match(found?.line || "", /postponed 2 times: speeds up every next story/);
});

test("carried over: named once, or started after the second hand-off → no line", { timeout: 120000 }, () => {
  const list = listOf(story(3), story(4, waits(3)));
  assert.deepEqual(carried(list, session(["#3 next", "Other work"])), []);
  const started = [{ ts: "2026-11-26T23:00:00Z", kind: "agent-started", story: "3", by: "orchestrator", data: { role: "builder" } }];
  assert.deepEqual(carried(list, session(["#3 next", "#3 next"]), started), []);
  const moved = listOf(story(3, { stage: "spec", history: [{ stage: "spec", at: "2026-11-26T23:00:00Z", by: "claude" }] }), story(4, waits(3)));
  assert.deepEqual(carried(moved, session(["#3 next", "#3 next"])), []);
});

test("carried over: a hand-off history missing or unreadable → no line, no throw", { timeout: 120000 }, () => {
  const list = listOf(story(3));
  for (const saved of [null, undefined, { text: 5, history: "x" }, { history: [null, { text: null }] }]) assert.deepEqual(carried(list, saved), [], JSON.stringify(saved));
});

// The spec-aware planner (docs/specs/spec-aware-planner.md, Test plan "Rules", story #326). The shapes these tests fix:
// ctx.specs is specSources' Map(id → { files, depends, formats }) (its `.note` the "Specs not read" reason) and ctx.config
// the project's { version, planner: { sharedFiles } }; clashesOf(path, specs, { version, shared }) → [{ a, b, files, format }].
const CONFIG = { version: 3, planner: { sharedFiles: ["README.md", "CHANGELOG.md"] } };
const specMap = (fields, note) => Object.assign(new Map(Object.entries(fields).map(([id, one]) => [Number(id), { files: [], depends: [], formats: [], ...one }])), note ? { note } : {});
const rankedWith = (list, extra) => planner().rankPath(list, { facts: [], now: NOW, config: CONFIG, ...extra });
const textOf = (list, extra) => planner().planText(list, null, { facts: [], now: NOW, config: CONFIG, ...extra });
// The indented lines under a heading at column 0 (null: no such heading)
const under = (text, name) => { const all = text.split("\n"); const at = all.indexOf(name); if (at < 0) return null; const rest = all.slice(at + 1); const end = rest.findIndex((line) => !line.startsWith(" ")); return end < 0 ? rest : rest.slice(0, end); };
const mergedFact = (id, pr, ts = "2026-11-21T10:00:00Z") => ({ ts, kind: "merged", story: String(id), by: "watcher", data: { pr } });
const mergeStory = (id, pr = 9, fields = {}) => story(id, { stage: "merge", link: { pr }, history: [{ stage: "merge", at: "2026-11-20T10:00:00Z" }], ...fields });
const onPath = (list, id, extra) => rankedWith(list, extra).path.some((entry) => entry.id === id);

test("depends: a Depends on id ranks the story after it, even when it ranks higher; an after link beside it counts once", { timeout: 120000 }, () => {
  const list = listOf(story(300, { tag: "leverage" }), story(313));
  assert.deepEqual(rankedWith(list).path.map((entry) => entry.id), [300, 313], "without the spec #300 leads");
  const done = rankedWith(list, { specs: specMap({ 300: { depends: [313] } }) });
  assert.deepEqual(done.path.map((entry) => entry.id), [313, 300]);
  assert.deepEqual(done.path[0].unblocks, [300]);
  const both = rankedWith(listOf(story(300, { tag: "leverage", ...waits(313) }), story(313)), { specs: specMap({ 300: { depends: [313] } }) });
  assert.deepEqual(both.path[0].unblocks, [300], "once");
});

test("depends: a Done, Inbox, on-hold, merged, missing or own id is ignored", { timeout: 120000 }, () => {
  const list = listOf(story(1, { tag: "leverage" }), story(2, { stage: "done" }), story(3, { stage: "inbox" }), story(4, { stage: "hold" }), mergeStory(5), story(6));
  const done = rankedWith(list, { facts: [mergedFact(5, 9)], specs: specMap({ 1: { depends: [2, 3, 4, 5, 77, 1] } }) });
  assert.deepEqual(done.path.map((entry) => entry.id), [1, 6]);
  assert.deepEqual(done.cycles, []);
});

test("depends: a cycle with an after link is reported once, by the existing cycle line", { timeout: 120000 }, () => {
  const list = listOf(story(300, waits(313)), story(313), story(5));
  const text = textOf(list, { specs: specMap({ 313: { depends: [300] } }) });
  assert.equal(text.split("\n").filter((line) => line.startsWith("Cycle in after:")).length, 1, text);
});

test("clashes: #300 and #313 both claim FORMAT 4 → one line under Clashes, after Parked, naming both, though #300 depends on #313", { timeout: 120000 }, () => {
  const list = listOf(story(300, { title: "Work router: the next job" }), story(313, { title: "Self-maintaining stories: parts" }));
  const text = textOf(list, { specs: specMap({ 300: { formats: [4], depends: [313] }, 313: { formats: [4, 5] } }) });
  assert.deepEqual(under(text, "Clashes"), ["  #300 (Work router) and #313 (Self-maintaining stories) both claim config FORMAT 4"]);
  assert.ok(text.indexOf("Clashes") > text.indexOf("Parked"));
});

test("clashes: #227 and #313 both change files → one line with both; at most 3 files then 'and N more'; shared files left out", { timeout: 120000 }, () => {
  const list = listOf(story(227, { title: "Rules sweep: wording" }), story(313, { title: "Self-maintaining stories: parts" }));
  const two = textOf(list, { specs: specMap({ 227: { files: ["skills/orchestrate/SKILL.md", "rules/", "README.md"] }, 313: { files: ["skills/orchestrate/SKILL.md", "rules/stories.md", "README.md"] } }) });
  const lines = under(two, "Clashes");
  assert.equal(lines.length, 1, two);
  assert.match(lines[0], /^ {2}#227 \(Rules sweep\) and #313 \(Self-maintaining stories\) both change /);
  assert.match(lines[0], /skills\/orchestrate\/SKILL\.md/);
  assert.match(lines[0], /rules\//);
  assert.doesNotMatch(lines[0], /README/);
  const many = ["a.js", "b.js", "c.js", "d.js", "e.js"];
  const five = textOf(list, { specs: specMap({ 227: { files: many }, 313: { files: many } }) });
  assert.match(under(five, "Clashes")[0], /both change [^,]+, [^,]+, [^,]+ and 2 more$/);
});

test("clashes: no Clashes section without a clash; none among stories off the path", { timeout: 120000 }, () => {
  const list = listOf(story(1), story(2));
  assert.equal(under(textOf(list, { specs: specMap({ 1: { files: ["a.js"] }, 2: { files: ["b.js"] } }) }), "Clashes"), null);
  const off = listOf(...[1, 2, 3, 4, 5, 6, 7, 8].map((id) => story(id, { order: id })));
  const text = textOf(off, { specs: specMap({ 7: { files: ["a.js"] }, 8: { files: ["a.js"] } }) });
  assert.equal(under(text, "Clashes"), null, "#7 and #8 are off the path");
});

test("no sources: the plan as today plus 'Specs not read: <reason>'", { timeout: 120000 }, () => {
  const list = listOf(story(1), story(2, waits(1)));
  const plain = textOf(list);
  const noted = textOf(list, { specs: specMap({}, "git timed out after 10 s") });
  assert.match(noted, /^Specs not read: git timed out after 10 s$/m);
  assert.deepEqual(noted.split("\n").filter((line) => !line.startsWith("Specs not read")), plain.split("\n"));
});

test("merged (#317): a Waiting merge story with a merged fact for its PR is off the path, off Parked, under Merged, not moved", { timeout: 120000 }, () => {
  const list = listOf(story(1), mergeStory(223, 9, { title: "Old work: merged" }), story(5, waits(223)));
  const facts = [mergedFact(223, 9)];
  assert.deepEqual(under(textOf(list, { facts }), "Merged, not moved"), ["  #223 (Old work): PR #9 merged: move it (story set 223 --stage done)"]);
  assert.ok(!onPath(list, 223, { facts }));
  assert.ok(!(under(textOf(list, { facts }), "Parked") || []).some((line) => line.includes("#223")));
  assert.equal(under(textOf(listOf(story(1))), "Merged, not moved"), null, "only when it has lines");
});

test("merged (#317): a story waiting only on a merged story counts no wait and is not parked for it", { timeout: 120000 }, () => {
  const facts = [mergedFact(223, 9)];
  const done = rankedWith(listOf(mergeStory(223), story(5, waits(223))), { facts });
  assert.deepEqual(done.path.map((entry) => entry.id), [5]);
  const wait = listOf(mergeStory(223), ...[1, 2, 3, 4, 5, 6].map((id) => story(id, { order: id })), story(7, { order: 7, ...waits(223) }));
  const parked = planner().offPath(wait, rankedWith(wait, { facts }).path).map((one) => one.id);
  assert.ok(!parked.includes(223), `never parked: ${parked}`);
});

test("merged (#317): an agent-started fact or a stage move after the merged fact puts the story on the path; another PR's fact does not merge it", { timeout: 120000 }, () => {
  const started = { ts: "2026-11-22T10:00:00Z", kind: "agent-started", story: "223", by: "orchestrator", data: { role: "builder" } };
  assert.ok(onPath(listOf(mergeStory(223)), 223, { facts: [mergedFact(223, 9), started] }));
  const moved = mergeStory(223, 9, { history: [{ stage: "merge", at: "2026-11-20T10:00:00Z" }, { stage: "building", at: "2026-11-22T10:00:00Z" }] });
  assert.ok(onPath(listOf(moved), 223, { facts: [mergedFact(223, 9)] }));
  assert.ok(onPath(listOf(mergeStory(223)), 223, { facts: [mergedFact(223, 8)] }), "a merged fact of PR #8 is not PR #9's merge");
});

test("in progress (#317): a story ranked 8th is on the path with its open wait placed before it; the 6 other stories stay", { timeout: 120000 }, () => {
  const lever = [1, 2, 3, 4, 5, 6, 7].map((id) => story(id, { tag: "leverage", order: id }));
  const order = ids(listOf(...lever, story(8, { stage: "building", ...waits(9) }), story(9)));
  assert.ok(order.includes(8) && order.includes(9), `${order}`);
  before(order, 9, 8);
  assert.equal(order.filter((id) => id <= 7).length, 6, `6 other stories: ${order}`);
  assert.equal(order.length, 8);
});

test("merged (#317): a To do story whose linked PR merged (a part, nothing started since) is not Parked", { timeout: 120000 }, () => {
  const list = listOf(story(1), story(19, { title: "Setup: part 3", link: { pr: 94 } }));
  const text = textOf(list, { facts: [mergedFact(19, 94)] });
  assert.deepEqual(under(text, "Merged, not moved"), ["  #19 (Setup): PR #94 merged: move it (story set 19 --stage done)"]);
  assert.ok(!(under(text, "Parked") || []).some((line) => line.includes("#19")), text);
});
