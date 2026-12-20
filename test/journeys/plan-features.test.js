// docs/specs/plan-three-features.md part A (#1093), journey plan-features: the plan is the open batch of at most 3 features,
// its parts are in it through their main story, `batch add | remove | order` change it in the open, joins and removals are
// kept with date and why, part B shows the feature table and plans by feature position, `batch done` keeps the closed plan, and the format 19 step leaves an old batch as it is.
// The story CLI and the real agents-status hook in a throwaway project. Shape of the change list: helpers/simplify.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const { world, dated, shownPlan, merge, threeNamed } = require("../helpers/plan-world");
const { CLI } = require("../helpers/story-mgmt");
const { changesOf, simplify } = require("../helpers/simplify");
const { openStore } = require("../../scripts/story/store");
const { logCall } = require("../../scripts/story/call-log");
const { MIGRATIONS } = require("../../scripts/lib/migrations");
const { FORMAT } = require("../../scripts/lib/config");


test("refuses a fourth feature, naming the three and asking which one goes out", { timeout: 180000 }, (t) => {
  const p = world(t);
  threeNamed(p.refused(["batch", "set", "Night", "1", "2", "3", "4"], /which/i));
  p.ok("batch", "set", "Night", "1", "2", "3");
  threeNamed(p.refused(["batch", "add", "4", "--why", "owner asked é"], /which/i));
});

test("a picked feature becomes a main story outside the main-story cap; a sub-story is no feature", { timeout: 180000 }, (t) => {
  const p = world(t, { stories: { caps: { mains: 1 } } });
  p.refused(["batch", "set", "Night", "5"], /#5\b/);
  p.ok("batch", "set", "Night", "3", "1", "2");
  assert.deepEqual(p.ids(), [3, 1, 2], "the owner's order");
  assert.deepEqual([1, 2, 3].map((id) => p.item(id).level), ["main", "main", "main"]);
});

test("a part of a planned feature can start; a story outside the plan is refused", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1", "2");
  const part = p.start(5);
  assert.equal(part.status, 0, part.stderr);
  const outside = p.start(8);
  assert.equal(outside.status, 2, outside.stderr);
  assert.match(outside.stderr, /outside the open batch.*batch add 8 --why/s);
});

test("a finished feature frees its slot; the refusal names only unfinished ones (#1105)", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1", "2", "3");
  p.ok("done", "2");
  p.ok("batch", "add", "4", "--why", "next é");
  const refused = p.refused(["batch", "add", "8", "--why", "too many é"], /which/i);
  assert.doesNotMatch(refused, /#2\b/);
});

test("a feature finishes when its parts are merged or dropped, and batch done keeps the plan and its changes", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1", "2");
  p.ok("batch", "remove", "2", "--why", "later é");
  p.ok("done", "5");
  p.ok("drop", "6", "--reason", "not needed é");
  p.refused(["batch", "done"], /Batch done waits/); // #7 is still open
  openStore(p.main).record({ story: "7", kind: "merged", by: "watcher", via: "tool", data: { pr: 9 } }); // another clone's merge
  p.ok("batch", "done");
  const { batch, lastBatch } = p.list();
  assert.equal(batch ?? null, null);
  assert.equal(lastBatch.name, "Night");
  assert.deepEqual(lastBatch.ids, [1]);
  assert.deepEqual(changesOf(lastBatch, "removed").map((one) => [one.id, one.why]), [[2, "later é"]]);
});

test("an open plan refuses `batch set`; remove needs a why and lists the story; order only reorders", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1", "2", "3");
  p.refused(["batch", "set", "Other", "4"], /batch add|batch remove/);
  p.refused(["batch", "remove", "2"], /--why/);
  p.refused(["batch", "remove", "8", "--why", "x"], /#8\b/);
  p.ok("batch", "remove", "2", "--why", "owner dropped it é");
  assert.deepEqual(p.ids(), [1, 3]);
  const [gone, ...more] = changesOf(p.list().batch, "removed");
  assert.deepEqual([gone.id, gone.why, more.length], [2, "owner dropped it é", 0]);
  dated(gone);
  p.ok("batch", "order", "3", "1");
  assert.deepEqual(p.ids(), [3, 1]);
  p.refused(["batch", "order", "3"], /#1\b/);
  p.refused(["batch", "order", "3", "1", "4"], /#4\b/);
});

test("a blocker joins a full plan and its join is kept with date and why", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1", "2", "3");
  p.ok("set", "8", "--tag", "ship-blocker");
  p.ok("batch", "add", "8", "--why", "main is red é");
  const join = changesOf(p.list().batch, "joined").find((one) => one.id === 8);
  assert.equal(join?.why, "main is red é");
  dated(join);
});

test("a new child of a planned feature is refused without a why and recorded with it; an Inbox find is not counted", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1", "2");
  p.ok("set", "4", "--parent", "3"); // #3 is not planned: no why
  p.refused(["set", "8", "--parent", "1"], /--why/);
  p.ok("set", "8", "--parent", "1", "--why", "review found it é");
  p.ok("idea", "A low find é", "--from", "5", "--track", "general");
  const find = openStore(p.main).read().items.find((one) => one.title === "A low find é").id;
  assert.deepEqual(changesOf(p.list().batch, "joined").map((one) => [one.id, one.why]), [[8, "review found it é"]], "the find is no join");
  assert.deepEqual(p.ids(), [1, 2]);
  p.refused(["triage", String(find), "accept", "--main", "2"], /--why/);
  p.ok("triage", String(find), "accept", "--main", "2", "--why", "it breaks the feature é");
  const join = changesOf(p.list().batch, "joined").find((one) => one.id === find);
  assert.equal(join?.why, "it breaks the feature é");
  dated(join);
});

test("an agent cannot set, remove, order or end the plan", { timeout: 180000 }, (t) => {
  const p = world(t);
  const env = { ...process.env, ...p.env };
  delete env.TRICKSTER_AGENT;
  const story = (extra, ...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...env, ...extra } });
  const refused = (extra, ...args) => {
    const before = JSON.stringify(p.list().batch ?? null);
    const done = story(extra, ...args);
    assert.equal(done.status, 1, `${args.join(" ")}: ${done.stdout}${done.stderr}`);
    assert.match(done.stderr, /only the main conversation/, args.join(" "));
    assert.equal(JSON.stringify(p.list().batch ?? null), before, args.join(" "));
  };
  const agent = { TRICKSTER_AGENT: "builder" };
  refused(agent, "batch", "set", "Night", "1");
  p.ok("batch", "set", "Night", "1", "2");
  refused(agent, "batch", "remove", "2", "--why", "x");
  refused(agent, "batch", "order", "2", "1");
  for (const id of ["5", "6", "7", "1", "2"]) p.ok("done", id); // a batch done that would otherwise pass
  refused(agent, "batch", "done");
  refused(agent, "batch", "clear");
  // no TRICKSTER_AGENT: the hook-written call log names the caller
  logCall(p.state, { agent: "builder", cwd: p.main, cmd: "story batch remove 2 --why sneaking" });
  refused({}, "batch", "remove", "2", "--why", "sneaking");
});

test("a picked feature with only an Inbox find and a dropped part is still worked, and its own merge counts", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "2", "3");
  p.ok("idea", "A find é", "--main", "2", "--track", "general");
  p.ok("set", "8", "--parent", "2", "--why", "owner é");
  p.ok("drop", "8", "--reason", "not needed é");
  openStore(p.main).record({ story: "2", kind: "merged", by: "watcher", via: "tool", data: { pr: 9 } });
  assert.equal(p.item(2).stage, "done");
  p.ok("set", "4", "--parent", "3", "--why", "open part é");
  p.ok("set", "3", "--branch", "feature/own");
  openStore(p.main).record({ story: "3", kind: "merged", by: "watcher", via: "tool", data: { pr: 10, branch: "feature/own" } });
  assert.equal(p.item(3).resolution?.kind, "done", "the feature's own PR is recorded while a part is open");
  assert.notEqual(p.item(3).stage, "done");
});

test("an agent cannot add work to the plan through the Inbox, and an Inbox find under a feature cannot start", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1");
  p.ok("idea", "Loose find é", "--from", "5", "--track", "general");
  p.ok("idea", "Child find é", "--main", "1", "--track", "general");
  const id = (title) => openStore(p.main).read().items.find((one) => one.title === title).id;
  const env = { ...process.env, ...p.env, TRICKSTER_AGENT: "builder" };
  for (const find of [id("Loose find é"), id("Child find é")]) {
    const done = spawnSync(process.execPath, [CLI, "story", "triage", String(find), "accept", "--main", "1", "--why", "sneak"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env });
    assert.equal(done.status, 1, done.stdout + done.stderr);
    assert.match(done.stderr, /only the main conversation/);
    assert.equal(p.item(find).inbox, true);
    assert.equal(p.start(find).status, 2);
  }
  assert.deepEqual(changesOf(p.list().batch, "joined"), []);
});

test("a sweep apply batch entry never overwrites an open plan", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1", "2");
  const before = JSON.stringify(p.list().batch);
  const file = require("node:path").join(p.dir, "sweep é.json");
  fs.writeFileSync(file, JSON.stringify({ items: [{ kind: "batch", ids: [3] }] }));
  assert.match(p.ok("sweep", "apply", file), /Dropped batch: A plan is open/);
  assert.equal(JSON.stringify(p.list().batch), before);
});

test("status shows each feature's parts done, added and taken out in place of the typed steps", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("status", "step", "add", "Typed step é");
  p.ok("set", "4", "--parent", "3");
  p.ok("set", "3", "--branch", "feature/own");
  p.ok("batch", "set", "Night", "1", "2", "3");
  p.ok("done", "5");
  p.ok("drop", "6", "--reason", "not needed é");
  merge(p, 7, 9); // another clone's merge
  p.ok("set", "8", "--parent", "1", "--why", "review found it é");
  p.ok("done", "2");
  openStore(p.main).record({ story: "3", kind: "merged", by: "watcher", via: "tool", data: { pr: 10, branch: "feature/own" } });
  const plan = shownPlan(p);
  assert.deepEqual([1, 2, 3].map((id) => [plan.row(id)[0], ...plan.row(id).slice(2)]),
    [["1", "2 of 3", "1", "1"], ["2", "1 of 1", "0", "0"], ["3", "1 of 2", "0", "0"]], plan.text);
  assert.match(plan.row(1)[1], /Feature 1 é/);
  assert.doesNotMatch(plan.text, /Typed step é|Step \| State/);
});

test("status lists what was taken out and joined with date and why, a blocker above the table, and no Inbox find", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("add", "Red main é", "--kind", "docs");
  p.ok("set", "9", "--tag", "ship-blocker");
  p.ok("batch", "set", "Night", "1", "2");
  p.ok("batch", "remove", "2", "--why", "later é");
  p.ok("set", "8", "--parent", "1", "--why", "review found it é");
  p.ok("drop", "6", "--reason", "not needed é");
  p.ok("batch", "add", "9", "--why", "main is red é");
  p.ok("idea", "A low find é", "--from", "5", "--track", "general");
  const plan = shownPlan(p);
  for (const [id, why] of [[2, "later é"], [8, "review found it é"], [6, "not needed é"]]) {
    const line = plan.lines.find((one) => new RegExp(`#${id}\\b`).test(one) && one.includes(why));
    assert.match(line || "", /\d{4}-\d{2}-\d{2}|\b\d{1,2}[-./]\d{1,2}\b/, `#${id} with its date and why:\n${plan.text}`);
  }
  assert.equal(plan.row(1)[2], "0 of 3", "#5 #7 #8; not the dropped #6, not the find");
  assert.equal(plan.row(9).length, 0, "a blocker is no feature row");
  const above = plan.lines.findIndex((line) => /#9\b.*blocks shipping/.test(line));
  assert.ok(above >= 0 && above < plan.head, plan.text);
});

test("the planner offers the first feature's parts first, in the owner's order", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("set", "8", "--parent", "2");
  p.ok("batch", "set", "Night", "2", "1");
  const first = () => { // of the parts #5 (feature 1) and #8 (feature 2), which the path names first
    const path = p.ok("plan", "--path").split("Parallel now")[0];
    const at = [5, 8].map((id) => path.search(new RegExp(`#${id}\\b`)));
    assert.ok(at.every((one) => one >= 0), path);
    return at[0] < at[1] ? 5 : 8;
  };
  assert.equal(first(), 8);
  p.ok("batch", "order", "1", "2");
  assert.equal(first(), 5);
});

test("the format 19 step keeps an old batch of five stories as it is, and a second run changes nothing", { timeout: 180000 }, (t) => {
  const p = simplify(t);
  for (let at = 2; at <= 5; at += 1) p.ok("add", `Old ${at} é`);
  const list = JSON.parse(fs.readFileSync(p.listFile, "utf8"));
  const old = { name: "Old", goal: "g é", ids: [1, 2, 3, 4, 5], at: "2026-12-01T10:00:00.000Z" };
  fs.writeFileSync(p.listFile, JSON.stringify({ ...list, batch: old }, null, 2));
  assert.ok(FORMAT >= 19, "the config format is at least 19");
  const step = MIGRATIONS.find((one) => one.to === 19 && typeof one.state === "function");
  assert.ok(step, "MIGRATIONS has no step `to: 19` that migrates the state");
  step.state(p.state);
  const once = fs.readFileSync(p.listFile, "utf8");
  const after = JSON.parse(once);
  const { name, goal, ids, at } = after.batch;
  assert.deepEqual({ name, goal, ids, at }, old);
  assert.deepEqual(after.items.map((one) => one.level), list.items.map((one) => one.level), "today's stories are left as they are");
  step.state(p.state);
  assert.equal(fs.readFileSync(p.listFile, "utf8"), once);
  assert.match(p.ok("batch", "show"), /\(#1\), .*\(#2\), .*\(#3\), .*\(#4\), .*\(#5\)/);
  // an old batch names stories, not features: status keeps the typed steps and no feature table (Rollout)
  p.ok("status", "step", "add", "Typed step é");
  const shown = p.ok("status", "--no-file");
  assert.match(shown, /Typed step é/);
  assert.doesNotMatch(shown, /Taken out/);
});
