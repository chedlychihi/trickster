// docs/specs/story-list-line.md, values 1-3, 5 and 6, journey one-list (#1191): one order, the line, its count, where new
// stories go, and who may change them. The real story CLI in throwaway projects.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { storyProject, CLI } = require("../helpers/story-mgmt");
const { openStore } = require("../../scripts/story/store");
const { orderOf } = require("../../scripts/story/next-list");

const T = { timeout: 180000 };

/** A project with the docs stories "Story 1 é" … "Story n é" (#1 … #n) */
function world(t, n = 0) {
  const p = storyProject(t);
  for (let at = 1; at <= n; at += 1) p.ok("add", `Story ${at} é`, "--kind", "docs");
  p.file = path.join(p.state, "stories.json");
  p.bytes = () => fs.readFileSync(p.file, "utf8");
  p.stored = (id) => p.list().items.find((one) => one.id === id);
  /** every id in the one order */
  p.ordered = () => orderOf({ list: openStore(p.main).read() });
  p.listed = () => [...p.ok("list").split(/^Done/m)[0].matchAll(/^\s*\d+\. .*?\(#(\d+)\)/gm)].map((found) => Number(found[1]));
  p.merge = (id) => assert.equal(openStore(p.main).record({ story: String(id), kind: "merged", by: "watcher", via: "tool", data: { pr: id + 20 } }).error, undefined);
  p.counted = (done, all) => assert.match(p.ok("line"), new RegExp(`\\b${done} of ${all} done\\b`));
  /** refused with `message`, the list byte for byte the same */
  p.refused = (args, message, env = {}) => {
    const before = p.bytes();
    Object.assign(p.env, env);
    const done = p.run(...args);
    for (const key of Object.keys(env)) delete p.env[key];
    assert.equal(done.status, 1, `${args.join(" ")}: ${done.stdout}${done.stderr}`);
    assert.match(done.stderr, message, args.join(" "));
    assert.equal(p.bytes(), before, `${args.join(" ")}: a refusal writes nothing`);
  };
  return p;
}
const uniqueOrders = (p) => {
  const orders = p.list().items.filter((item) => !item.inbox).map((item) => item.order);
  assert.ok(orders.every(Number.isInteger), `whole numbers: ${orders}`);
  assert.equal(new Set(orders).size, orders.length, `no number twice: ${orders}`);
};

test("journey one-list: `move <id> first` puts a story, a main story with its parts, at the head of the next start and of story list", T, (t) => {
  const p = world(t, 4);
  p.ok("set", "4", "--parent", "3", "--why", "a part é");
  p.ok("move", "2", "first");
  assert.equal(p.ordered()[0], 2);
  assert.equal(p.listed()[0], 2);
  p.ok("move", "3", "first");
  assert.deepEqual(p.ordered().slice(0, 3), [3, 4, 2]);
  assert.deepEqual(p.listed().slice(0, 3), [3, 4, 2]);
  p.ok("move", "1", "--before", "4");
  assert.deepEqual(p.ordered().slice(0, 3), [3, 1, 4], "--before puts it right before the named one");
  uniqueOrders(p);
});

test("journey one-list: the count follows merges and drops, the line does not move by itself, and only a new stretch restarts the count", T, (t) => {
  const p = world(t, 5);
  p.ok("end", "1", "answered", "--why", "built é"); // finished before the stretch: counts nowhere
  p.ok("line", "after", "4", "--goal", "Safe agents", "--until", "Thursday 12:00");
  const { line } = p.list();
  assert.equal(line.goal, "Safe agents");
  assert.equal(line.until, "Thursday 12:00");
  assert.ok(p.stored(4).order < line.order && line.order < p.stored(5).order, `the line lies between #4 and #5: ${line.order}`);
  assert.match(p.ok("line"), /Safe agents[\s\S]*Thursday 12:00|Thursday 12:00[\s\S]*Safe agents/);
  p.counted(0, 3);
  p.merge(2);
  p.counted(1, 3);
  assert.equal(p.list().line.order, line.order, "a merge does not move the line");
  p.ok("end", "3", "dropped", "--why", "not needed é");
  p.counted(1, 2);
  p.ok("line", "after", "5");
  p.counted(1, 3);
  assert.equal(p.list().line.at, line.at, "moving the line keeps the stretch's begin");
  p.ok("line", "after", "5", "--new");
  p.counted(0, 2);
  assert.ok(Date.parse(p.list().line.at) > Date.parse(line.at), "--new begins a stretch");
});

test("journey one-list: a main story counts once, its parts not; a goal over 120 characters is refused", T, (t) => {
  const p = world(t, 4);
  p.ok("set", "2", "--parent", "1", "--why", "a part é");
  p.ok("set", "3", "--parent", "1", "--why", "a part é");
  p.ok("line", "after", "4");
  p.counted(0, 2);
  p.merge(2);
  p.counted(0, 2);
  p.refused(["line", "after", "4", "--goal", "x".repeat(121)], /120/);
});

test("journey one-list: a new story goes after its track, without a track last, a part after its main story; only the part pulled above the line is a detour", T, (t) => {
  const p = world(t);
  p.ok("track", "add", "Shop", "--direction", "go é");
  p.ok("track", "add", "Docs", "--direction", "write é");
  const add = (title, ...more) => p.ok("add", title, "--kind", "docs", ...more);
  add("Main é", "--track", "shop"); // #1
  add("Pages é", "--track", "docs"); // #2
  add("Cart é", "--track", "shop"); // #3
  add("Loose é"); // #4
  add("Part one é", "--parent", "1"); // #5
  add("Part two é", "--parent", "1"); // #6
  assert.deepEqual(p.ordered(), [1, 5, 6, 3, 2, 4]);
  assert.equal(p.stored(3).track, "shop");
  assert.equal(p.stored(4).track ?? null, null);
  p.ok("set", "4", "--track", "shop");
  assert.equal(p.stored(4).track, "shop");
  p.ok("set", "4", "--track", "none");
  assert.equal(p.stored(4).track ?? null, null);

  p.ok("line", "after", "3");
  assert.ok(p.list().items.every((item) => !item.joined), "stories above the line because the line was set are no detours");
  p.ok("set", "4", "--parent", "1", "--why", "found on the way é");
  assert.ok(p.stored(4).order < p.list().line.order, "a part of a story above the line comes above it");
  assert.deepEqual(p.ordered().slice(0, 4), [1, 5, 6, 4], "right after its main story's last part");
  assert.equal(p.stored(4).joined?.why, "found on the way é");
  assert.ok(Date.parse(p.stored(4).joined.at));
  p.ok("move", "2", "above", "--why", "asked for é");
  assert.ok(p.stored(2).order < p.list().line.order);
  assert.equal(p.ordered().indexOf(2), 5, "the last place above the line: after #1 #5 #6 #4 #3");
  assert.equal(p.stored(2).joined?.why, "asked for é");
  p.ok("line", "after", "2");
  assert.equal(p.stored(3).joined ?? null, null);
  uniqueOrders(p);
});

test("journey one-list: a subagent never moves a story, the line or a track, nor adds a part above the line; with a line `story add` is refused", T, (t) => {
  const p = world(t, 3);
  p.ok("track", "add", "Shop", "--direction", "go é");
  p.ok("line", "after", "1");
  const agent = { TRICKSTER_AGENT: "builder" };
  const only = /main conversation/;
  p.refused(["move", "2", "first"], only, agent);
  p.refused(["move", "2", "above", "--why", "mine é"], only, agent);
  p.refused(["line", "after", "2"], only, agent);
  p.refused(["line", "none"], only, agent);
  p.refused(["set", "2", "--track", "shop"], only, agent);
  p.refused(["set", "2", "--parent", "1", "--why", "mine é"], only, agent);
  p.refused(["add", "Late é", "--kind", "docs"], /new work goes through story idea/i);
});

test("journey one-list: two moves at the same moment are both kept and no number is used twice", T, async (t) => {
  const p = world(t, 5);
  const move = (id) => new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, "story", "move", String(id), "first"], { cwd: p.wt, windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env } });
    t.after(() => { child.kill(); });
    let text = "";
    child.stderr.on("data", (chunk) => { text += chunk; });
    child.stdout.resume();
    child.on("close", (status) => resolve({ status, text }));
  });
  for (const done of await Promise.all([move(4), move(5)])) assert.equal(done.status, 0, done.text);
  assert.deepEqual(p.ordered().slice(0, 2).sort(), [4, 5]);
  assert.equal(p.list().items.length, 5);
  uniqueOrders(p);
});

test("journey one-list: `line none` removes the line; each old command names the new one, exits 1 and changes nothing", T, (t) => {
  const p = world(t, 2);
  p.ok("line", "after", "1");
  p.ok("line", "none");
  assert.equal(p.list().line ?? null, null);
  const named = /trickster story (line|move|set|track|status|list)/;
  for (const args of [["batch", "set", "Night", "1"], ["batch", "add", "2", "--why", "é"], ["batch", "done"], ["status", "step", "add", "Ship it"],
    ["track", "order", "shop", "1"], ["track", "move", "1", "shop"], ["track", "remove", "1"], ["track", "loose"], ["track", "keep", "shop"], ["track", "decline", "Shop"], ["track", "first", "shop"],
    ["next-list"], ["plan", "--path"], ["plan", "30"]]) p.refused(args, named);
});

test("journey one-list: `line after` a main story keeps its parts above the line; a done story does not move", T, (t) => {
  const p = world(t, 4);
  p.ok("set", "3", "--parent", "2", "--why", "a part é");
  p.ok("line", "after", "2");
  assert.ok(p.stored(3).order < p.list().line.order, "the part is above the line with its main story");
  assert.ok(p.stored(4).order > p.list().line.order);
  p.ok("end", "1", "answered", "--why", "built é");
  p.refused(["move", "1", "above", "--why", "again é"], /done/);
});

test("journey one-list: a main story whose only part was dropped is worked itself: its merge ends it", T, (t) => {
  const p = world(t, 2);
  p.ok("set", "2", "--parent", "1", "--why", "a part é");
  p.ok("end", "2", "dropped", "--why", "not needed é");
  p.merge(1);
  assert.equal(openStore(p.main).read().items.find((one) => one.id === 1).stage, "done");
});

test("journey one-list: a subagent never puts a planned part away", T, (t) => {
  const p = world(t, 3);
  p.ok("set", "2", "--parent", "1", "--why", "a part é");
  p.ok("line", "after", "3");
  p.refused(["put", "2", "into", "3"], /main conversation/, { TRICKSTER_AGENT: "builder" });
});

test("journey one-list: story list keeps the one order when a story's wait has ended", T, (t) => {
  const p = world(t, 4);
  p.ok("set", "4", "--after", "1");
  p.ok("end", "1", "answered", "--why", "built é");
  assert.deepEqual(p.listed(), [2, 3, 4]);
});

test("journey one-list: each move keeps who, when and why in the story's log", T, (t) => {
  const p = world(t, 3);
  p.ok("move", "3", "first", "--why", "urgent é");
  p.ok("move", "1", "--before", "3");
  p.ok("line", "after", "1");
  p.ok("move", "2", "above", "--why", "asked for é");
  const last = (id) => p.stored(id).log.at(-1);
  assert.equal(last(3).text, "Moved first: urgent é");
  assert.equal(last(1).text, "Moved before #3");
  assert.equal(last(2).text, "Moved above the line: asked for é");
  assert.equal(last(3).by, "claude");
  assert.ok(Date.parse(last(3).at));
});

test("journey one-list: the status line stands at the top of story orchestrate; a line without a goal is the Plan", T, (t) => {
  const p = world(t, 2);
  p.ok("line", "after", "1");
  assert.match(p.ok("orchestrate", "--no-status"), /^◆ Plan · 0 of 1 · next: Story 1 é \(#1\)$/m);
  const status = p.ok("status", "--no-file");
  assert.match(status, /^\*\*Plan\.\*\*$/m);
  assert.doesNotMatch(status, /No plan set/);
});

test("journey one-list: moving a punch list adds no finding to it", T, (t) => {
  const p = world(t, 2);
  p.ok("add", "Punch list: docs", "--kind", "docs");
  p.ok("move", "3", "first", "--why", "urgent é");
  assert.ok(!(p.stored(3).log || []).length);
  assert.doesNotMatch(p.ok("show", "3"), /Moved/);
});
