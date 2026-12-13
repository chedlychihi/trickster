// #855: additional regressions written before the implementation. The existing contract tests stay unchanged.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify, story: stored } = require("../helpers/simplify");
const { PIN } = require("../helpers/project");
const planner = require("../../scripts/story/planner");
const config = (work = {}) => require("../../scripts/lib/config").withDefaults({ version: 8, trickster: PIN, work });
const story = (id, fields = {}) => ({ id, title: `Story ${id}`, stage: "todo", kind: "fix", size: "S", ...fields });
const track = (id, stories, extra = {}) => ({ id, name: id, direction: id, stories, retiredAt: null, ...extra });
const rank = (items, ctx = {}) => planner.rankPath({ items }, { facts: [], ...ctx }).path;
const writePlan = (p, tracks) => fs.writeFileSync(path.join(p.state, "plan.json"), JSON.stringify({ version: 1, tracks, needs: [] }));
function accepting(t, tracks) {
  const p = simplify(t);
  p.ok("main", "add", "Parent");
  p.ok("idea", "An idea");
  writePlan(p, tracks);
  return p;
}
const ACCEPT = ["triage", "3", "accept", "--main", "2", "--aim", "ship", "--gain", "large", "--size", "S"];

test("one list uses both orders, ignores retired tracks and breaks equal gains by active track order", { timeout: 120000 }, () => {
  const items = [story(1, { gain: "small" }), story(2, { gain: "large" }), story(3, { gain: "large" }), story(4), story(5, { gain: "medium" })];
  const tracks = [track("retired", [5], { retiredAt: "2026-12-01" }), track("first", [1, 4]), track("second", [3, 2])];
  for (const [planOrder, expected] of [["track", [1, 4, 2, 3, 5]], ["gain", [2, 3, 5, 1, 4]]]) {
    assert.deepEqual(rank(items, { tracks, planOrder }).map((entry) => entry.id), expected, planOrder);
  }
});

test("the score has a floor of ten minutes, for every aim and gain", { timeout: 120000 }, () => {
  const { score, AIMS } = require("../../scripts/story/criteria");
  for (const aim of AIMS) for (const [gain, weight] of [["small", 1], ["medium", 3], ["large", 6]]) {
    for (const minutes of [0, 1, 9, 10]) assert.equal(score({ aim, gain }, minutes), weight / 10);
    assert.equal(score({ aim, gain }, 20), weight / 20);
  }
});

test("no gains or tracks keeps today's complete path lines apart from the because", { timeout: 120000 }, () => {
  const items = [story(1, { size: "L" }), story(2, { size: "M", after: [{ id: 1 }] }), story(3, { tag: "leverage" }), story(4, { size: "M", order: 2 }), story(5)];
  const entries = rank(items);
  assert.deepEqual(entries.map((entry) => entry.id), [1, 3, 5, 2, 4], "waits beat leverage; the remaining legacy tie breakers hold");
  for (const entry of entries) {
    const old = `#${entry.id} (Story ${entry.id}) · ${entry.minutes} min${entry.unblocks.length ? " · unblocks #2" : ""} · few runs`;
    assert.equal(planner.pathLine(entry).split(" · because ")[0], old);
    assert.match(planner.pathLine(entry), / · because /);
  }
});

test("accept survives a gone track with all fields saved and no plan write", { timeout: 120000 }, (t) => {
  const p = accepting(t, []), file = path.join(p.state, "plan.json"), before = fs.readFileSync(file, "utf8");
  const text = p.ok(...ACCEPT, "--track", "gone");
  assert.match(text, /#3.*in no track.*gone|#3.*gone.*in no track/);
  assert.equal(p.item(3).stage, "todo");
  assert.deepEqual([p.item(3).aim, p.item(3).gain, p.item(3).size], ["ship", "large", "S"]);
  assert.equal(fs.readFileSync(file, "utf8"), before);
});

test("accept survives a full track; invalid criteria refuse the entire accept", { timeout: 120000 }, (t) => {
  const p = accepting(t, []);
  const items = p.list().items;
  p.seed([...items, ...Array.from({ length: 60 }, (_, i) => stored(i + 10))]);
  writePlan(p, [track("full", Array.from({ length: 60 }, (_, i) => i + 10))]);
  const file = path.join(p.state, "plan.json"), before = fs.readFileSync(file, "utf8");
  p.refuses(["triage", "3", "accept", "--main", "2", "--gain", "huge"], /small.*medium.*large/);
  assert.equal(p.item(3).stage, "inbox");
  assert.equal(p.item(3).gain, undefined);
  assert.match(p.ok(...ACCEPT, "--track", "full"), /in no track/);
  assert.equal(p.item(3).stage, "todo");
  assert.equal(fs.readFileSync(file, "utf8"), before);
});

test("a loose title with markup prints as text and stays escaped on a page", { timeout: 120000 }, (t) => {
  const p = simplify(t), title = '<img src=x onerror="bad()"> & <b>story</b>';
  p.seed([stored(7, { title, aim: "cheap", gain: "small", size: "M" })]);
  assert.match(p.ok("track", "loose"), new RegExp(`#7 ${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  const { nextHtml } = require("../../scripts/dashboard/status-band");
  const html = nextHtml(rank([story(7, { title })]), { list: { items: [story(7, { title })] } });
  assert.match(html, /&lt;img/);
  assert.match(html, /&amp;/);
  assert.doesNotMatch(html, /<img|<b>story/);
});

test("unreadable plan refuses decline and keep and cannot lose an accept", { timeout: 120000 }, (t) => {
  const p = accepting(t, []), file = path.join(p.state, "plan.json"), bad = "{ broken é";
  fs.writeFileSync(file, bad);
  for (const args of [["decline", "New angle"], ["keep", "missing"]]) p.refuses(["track", ...args], /plan.json/);
  assert.match(p.ok(...ACCEPT, "--track", "gone"), /in no track/);
  assert.equal(p.item(3).gain, "large");
  assert.equal(fs.readFileSync(file, "utf8"), bad);
});

test("sweep saves criteria with the accept and leaves an invalid proposal entirely in the Inbox", { timeout: 120000 }, (t) => {
  const p = accepting(t, [track("good", [])]);
  p.ok("idea", "Invalid gain");
  const file = path.join(p.dir, "apply é.json");
  fs.writeFileSync(file, JSON.stringify({ items: [
    { kind: "triage", id: 3, exit: "accept", main: 2, aim: "early", gain: "medium", size: "S", track: "good", updatedAt: p.item(3).updatedAt },
    { kind: "triage", id: 4, exit: "accept", main: 2, aim: "cheap", gain: "huge", track: "good", updatedAt: p.item(4).updatedAt },
  ] }));
  assert.match(p.ok("sweep", "apply", file), /#3 added to track good/);
  assert.deepEqual([p.item(3).aim, p.item(3).gain, p.item(3).size], ["early", "medium", "S"]);
  assert.equal(p.item(4).stage, "inbox");
  assert.equal(p.item(4).aim, undefined);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(p.state, "plan.json"), "utf8")).tracks[0].stories, [3]);
});

test("Away follows the scored path and cap; a too-long prerequisite also keeps its dependent out", { timeout: 120000 }, () => {
  const { awayPlan } = require("../../scripts/story/needs-you");
  const cfg = config({ profiles: { normal: { stories: 1, planOrder: "gain" } } });
  cfg.modes.awayLengths = [1];
  const ready = (id, fields) => story(id, { stage: "checks", ...fields });
  const plan = awayPlan({ stories: [ready(1), ready(2, { gain: "large" }), ready(3)], config: cfg });
  assert.deepEqual(plan.ids, [2]);
  assert.match(plan.left, /#1.*cap/);
  const blocked = awayPlan({ stories: [ready(1, { size: "L" }), ready(2, { after: [{ id: 1 }] }), ready(3)], config: cfg });
  assert.deepEqual(blocked.ids, [3]);
  assert.match(blocked.left, /#1.*fit/);
  assert.match(blocked.left, /#2.*wait/);
});

test("Prepared counts agreed specs and required written tests, and honors zero minutes", { timeout: 120000 }, () => {
  const items = [story(1, { kind: "feature", agreed: true }), story(2, { kind: "feature", agreed: true }), story(3, { kind: "feature" })];
  const ctx = { facts: [{ kind: "tests-written", story: "1" }], config: config() };
  const minutes = rank(items, ctx)[0].minutes;
  assert.match(planner.planText({ items }, null, ctx), new RegExp(`Prepared: ${minutes} of 180 min`));
  assert.match(planner.planText({ items }, null, { ...ctx, prepareMinutes: 0 }), /Prepared: 0 of 0 min/);
});

test("Away takes ready stories past six unready ones at the front, and its left line names at most 5 and ends +n more", { timeout: 120000 }, () => {
  const { awayPlan } = require("../../scripts/story/needs-you");
  const cfg = config({ profiles: { normal: { stories: 3 } } });
  cfg.modes.awayLengths = [8];
  const unready = Array.from({ length: 8 }, (_, i) => story(i + 1, { kind: "feature", order: -10 + i }));
  const plan = awayPlan({ stories: [...unready, story(9), story(10)], config: cfg });
  assert.deepEqual(plan.ids, [9, 10]);
  assert.equal((plan.left.match(/#\d+:/g) || []).length, 5);
  assert.match(plan.left, /no agreed spec/);
  assert.match(plan.left, /\+3 more$/);
});

test("rankPath gives the whole ranking next to the capped path, which stays 6 besides those in progress", { timeout: 120000 }, () => {
  const items = Array.from({ length: 9 }, (_, i) => story(i + 1, { order: i }));
  const ranked = planner.rankPath({ items }, { facts: [] });
  assert.equal(ranked.path.length, 6);
  assert.deepEqual(ranked.all.map((entry) => entry.id), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test("batch done prints the finished tracks and never the loose list", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  p.seed([stored(1, { stage: "done" }), stored(2, { aim: "ship", gain: "small", size: "S" })], { batch: { name: "b1", goal: null, ids: [], at: new Date().toISOString() } });
  writePlan(p, [track("t", [1], { name: "T" })]);
  const text = p.ok("batch", "done");
  assert.match(text, /Track T: all 1 stor/);
  assert.doesNotMatch(text, /#2\b/);
  assert.doesNotMatch(text, /loose|in no track/i);
});

// --- fix round 1 (PR 439): value 11 through accept, one profile read, small ones ---------------------------------------
const OWNERS = /Tracks and plan notes are the owner's/;
const bytesOf = (p) => [fs.readFileSync(path.join(p.state, "plan.json"), "utf8"), fs.readFileSync(p.listFile, "utf8")];

test("an agent's triage accept with --track is refused by environment, plan.json and the story unchanged", { timeout: 120000 }, (t) => {
  const p = accepting(t, [track("t1", [])]), before = bytesOf(p);
  const done = p.as("builder", "triage", "3", "accept", "--main", "2", "--track", "t1");
  assert.equal(done.status, 1);
  assert.match(done.stderr, OWNERS);
  assert.deepEqual(bytesOf(p), before);
  assert.equal(p.as("builder", "triage", "3", "accept", "--main", "2").status, 0, "without --track an agent's accept stays as today");
});

test("a caller found in the call log is refused the same way, in triage and in sweep apply", { timeout: 120000 }, (t) => {
  const p = accepting(t, [track("t1", [])]), before = bytesOf(p);
  const { openStore } = require("../../scripts/story/store");
  const store = openStore(p.main), said = [];
  const ctx = { store, env: {}, out: () => {}, err: (text) => said.push(text), local: (id) => ({ id }), cwd: p.wt, caller: () => "builder" };
  assert.equal(require("../../scripts/story/cli-inbox").run("triage", ["3", "accept", "--main", "2", "--track", "t1"], ctx), 1);
  const file = path.join(p.dir, "apply.json");
  fs.writeFileSync(file, JSON.stringify({ items: [{ kind: "triage", id: 3, exit: "accept", main: 2, track: "t1", updatedAt: p.item(3).updatedAt }] }));
  assert.equal(require("../../scripts/story/sweep-apply").run(["apply", file], ctx), 1);
  assert.equal(said.length, 2);
  assert.deepEqual(bytesOf(p), before);
});

test("the guard refuses story triage with --track in every form, and leaves an accept without it", { timeout: 120000 }, () => {
  const { refusal } = require("../../scripts/hooks/fact-guard");
  for (const form of ["triage 3 accept --main 2 --track t", "triage 3 accept --track=t --main 2", "triage 3 accept --main 2 --aim ship --track t --gain small"]) {
    assert.match(String(refusal(`trickster story ${form}`)), OWNERS, form);
  }
  assert.equal(refusal("trickster story triage 3 accept --main 2"), null);
});

test("one planText reads the profile once, and a complete context reads it never", { timeout: 120000 }, (t) => {
  const mode = require("../../scripts/lib/workflow-mode");
  const real = mode.profileOf;
  let reads = 0;
  t.mock.method(mode, "profileOf", (...args) => { reads += 1; return real(...args); });
  const p = accepting(t, []);
  const { openStore } = require("../../scripts/story/store");
  const store = openStore(p.main), list = store.read();
  planner.planText(list, null, { store, facts: [] });
  assert.equal(reads, 1);
  reads = 0;
  planner.planText(list, null, { store, facts: [], planOrder: "track", prepareMinutes: 180 });
  assert.equal(reads, 0);
});

test("a track name in jumps track is one line", { timeout: 120000 }, () => {
  const items = [story(1, { gain: "small" }), story(2, { gain: "large" })];
  const tracks = [track("b", [1], { name: "Top\nname" }), track("a", [2], { name: "Low\nline" })];
  const entries = rank(items, { tracks, planOrder: "track" });
  const jumped = entries.map((entry) => entry.because).filter((text) => /jumps track/.test(text));
  assert.ok(jumped.length, "one story jumps");
  for (const text of jumped) assert.doesNotMatch(text, /\n/);
});

test("Away counts the stories already in flight against the cap; one in flight is no new start", { timeout: 120000 }, () => {
  const { awayPlan } = require("../../scripts/story/needs-you");
  const cfg = config({ profiles: { normal: { stories: 2 } } });
  cfg.modes.awayLengths = [8];
  const plan = awayPlan({ stories: [story(1, { stage: "building", agent: "a" }), story(2), story(3)], config: cfg });
  assert.deepEqual(plan.ids, [2]);
  assert.match(plan.left, /#3.*cap/);
});
