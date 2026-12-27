// Switch must part B, story list safety, second half (docs/specs/switch-part-b.md, story #376, Test plan): the stale
// agent cleared by the watcher, old Done stories leaving `story list`, the idle-slot line of `story orchestrate` and
// the move rules. Split from story-list-safety.test.js (the line limit); same fixed clock and throwaway project.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");

const lib = (name) => require(path.join(ROOT, "scripts", "story", `${name}.js`)); // inside each test: one missing module fails its tests only
const MIN = 60000;
const DAY = 24 * 60 * MIN;
const NOON = new Date(2026, 10, 10, 12, 0, 0).getTime(); // local noon: a day's writes never cross the local day boundary

const stageMoves = () => require("../helpers/stage-moves");
const clockOf = (start) => ({ now: start });
const storeOf = (p, clock) => lib("store").openStore(p.main, { now: () => clock.now });
const ok = (result) => { assert.ok(result && !result.error, result?.error); return result; };
const add = (store, fields) => ok(store.change((list) => lib("stories").addStory(list, { doneWhen: ["it works"], ...fields }, { by: "you", now: store.now() }))).item.id;
const patch = (store, id, fields) => ok(store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === id ? { ...one, ...fields } : one)) }, item: list.items.find((one) => one.id === id) })));
const fact = (store, id, kind, data, by = "hook") => ok(store.record({ story: String(id), kind, by, data }));
const git = (cwd, ...args) => spawnSync("git", args, { cwd, encoding: "utf8", windowsHide: true, timeout: 30000 });

// ---------- the stale agent (Spec values 4)

/** Stories with agents named 20 minutes ago (1 builder, 2 test-writer, 3 Codex, 4 a builder in the agents file) and 5 (a builder 2 minutes ago) */
function agents(t) {
  const p = storyProject(t, { stories: { caps: { inFlight: 9, inFlightPerMain: 9 } } }, { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p0(t), "gh.json") });
  const clock = clockOf(Date.now() - 20 * MIN);
  const store = storeOf(p, clock);
  for (const title of ["Cart", "Search", "Codex job", "Running", "Fresh"]) add(store, { title });
  fact(store, 1, "agent-started", { role: "builder", branch: "feature/a-1-cart" });
  fact(store, 2, "agent-started", { role: "test-writer", branch: "feature/a-2-search" });
  fact(store, 3, "codex-started", { branch: "feature/a-3-codex" });
  fact(store, 4, "agent-started", { role: "builder", branch: "feature/a-4-running" });
  clock.now = Date.now() - 2 * MIN;
  fact(store, 5, "agent-started", { role: "builder", branch: "feature/a-5-fresh" });
  return { p, store };
}
// the fake gh's file lives beside the project, made before it (storyProject takes its env up front)
const ghDirs = new WeakMap();
function p0(t) {
  if (!ghDirs.has(t)) {
    const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "trickster gh é ü "));
    fs.writeFileSync(path.join(dir, "gh.json"), "[]");
    t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
    ghDirs.set(t, dir);
  }
  return ghDirs.get(t);
}
const agentOf = (p, id) => p.item(id).agent;

test("stale agent: the watcher's pass clears a builder and a test-writer absent from the running agents for over 10 minutes; a read never does; Codex, a running and a fresh agent stay", { timeout: 180000 }, (t) => {
  const { p } = agents(t);
  fs.writeFileSync(path.join(p.state, "agents-active.json"), JSON.stringify([{ role: "builder", job: "#4 Running", since: new Date(Date.now() - 20 * MIN).toISOString() }]));
  p.ok("show", "1");
  p.ok("list");
  assert.equal(agentOf(p, 1), "builder", "a read clears nothing");
  const watched = p.run("watch", "--once");
  assert.equal(watched.status, 0, watched.stderr);
  assert.deepEqual([1, 2, 3, 4, 5].map((id) => agentOf(p, id)), [null, null, "codex", "builder", "builder"]);
  const stopped = p.facts().filter((one) => one.kind === "agent-stopped");
  assert.deepEqual(stopped.map((one) => lib("clone").parseRef(one.story).id).sort(), [1, 2]);
  assert.ok(stopped.every((one) => one.via === "watcher"), "the facts name the watcher");
});

test("stale agent: a missing agents file clears nothing", { timeout: 180000 }, (t) => {
  const { p } = agents(t);
  fs.rmSync(path.join(p.state, "agents-active.json"), { force: true });
  const watched = p.run("watch", "--once");
  assert.equal(watched.status, 0, watched.stderr);
  assert.deepEqual([1, 2, 3, 4, 5].map((id) => agentOf(p, id)), ["builder", "test-writer", "codex", "builder", "builder"]);
  assert.equal(p.facts().filter((one) => one.kind === "agent-stopped").length, 0);
});

// ---------- old Done (Spec values 5)

/** Three Done stories: 15 days old, 3 days old, and 15 days old by its resolution only (no doneAt) */
function oldDone(t, config = {}) {
  const p = storyProject(t, config);
  const store = storeOf(p, clockOf(Date.now()));
  const ago = (days) => new Date(Date.now() - days * DAY).toISOString();
  for (const title of ["Old shipped", "Fresh shipped", "Old closed", "Still open"]) add(store, { title });
  patch(store, 1, { stage: "done", doneAt: ago(15), closedBy: { by: "merge", pr: 5 }, resolution: { kind: "done", pr: 5, by: "watcher", at: ago(15) } });
  patch(store, 2, { stage: "done", doneAt: ago(3), closedBy: { by: "merge", pr: 6 }, resolution: { kind: "done", pr: 6, by: "watcher", at: ago(3) } });
  patch(store, 3, { stage: "done", doneAt: null, resolution: { kind: "wont-do", reason: "not needed", by: "you", at: ago(15) } });
  return p;
}

test("old Done: a Done story over 14 days old leaves story list (its resolution's time when it has no doneAt); --all and show still show it", { timeout: 180000 }, (t) => {
  const p = oldDone(t);
  const list = p.ok("list");
  assert.match(list, /Fresh shipped/);
  assert.match(list, /Still open/);
  assert.doesNotMatch(list, /Old shipped/);
  assert.doesNotMatch(list, /Old closed/, "resolution.at stands in for doneAt");
  const all = p.ok("list", "--all");
  for (const title of ["Old shipped", "Fresh shipped", "Old closed"]) assert.match(all, new RegExp(title));
  assert.match(p.ok("show", "1"), /Old shipped/);
  assert.equal(p.list().items.length, 4, "the store keeps it");
});

test("old Done: stories.doneDays sets the days", { timeout: 180000 }, (t) => {
  const p = oldDone(t, { stories: { doneDays: 2 } });
  assert.doesNotMatch(p.ok("list"), /Fresh shipped/, "3 days is over 2");
});

// ---------- the idle-slot alarm (Spec values 6)

/** Three stories ready for a builder (tests written, no agent) and one in To do */
function ready(t) {
  const dir = p0(t);
  const p = storyProject(t, { branches: { base: "main" } }, { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(dir, "gh.json") });
  fs.writeFileSync(path.join(dir, "gh.json.issues"), "[]");
  const store = storeOf(p, clockOf(Date.now() - 5 * MIN));
  for (const title of ["Cart", "Search", "Notes", "Later"]) add(store, { title });
  for (const id of [1, 2, 3]) stageMoves().legacyMove(store, id, "tests", { branch: `feature/a-${id}-x` }); // the branch is ahead in the view: in work
  for (const id of [1, 2, 3]) fact(store, id, "tests-written", { branch: `feature/a-${id}-x`, commit: "abc1234", failing: 1 }, "test-writer");
  return p;
}
const mode = (p, name) => {
  git(p.main, "config", "--local", "trickster.mode", name);
  if (name === "away") git(p.main, "config", "--local", "trickster.awayUntil", new Date(Date.now() + DAY).toISOString());
  else git(p.main, "config", "--local", "--unset", "trickster.awayUntil");
};
const idleLines = (p) => {
  const ran = p.run("orchestrate");
  assert.equal(ran.status, 0, ran.stderr);
  return ran.stdout.split("\n").filter((line) => /Idle slot: .*\(#\d+\) is ready/.test(line));
};

test("idle slot: story orchestrate prints one line per free builder slot with a ready story, by the builders number; in Away one", { timeout: 180000 }, (t) => {
  const p = ready(t);
  const builders = (n) => {
    const set = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "set", "work.profiles.normal.builders", String(n)], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, TRICKSTER_AGENT: "" } });
    assert.equal(set.status, 0, set.stderr);
  };
  mode(p, "normal");
  assert.match(idleLines(p)[0], /Idle slot: .*\(#1\) is ready/, "the first ready story on the path first");
  for (const n of [1, 2, 3]) {
    builders(n);
    assert.equal(idleLines(p).length, n, `builders ${n}`); // #1101 value 5
  }
  mode(p, "away");
  assert.equal(idleLines(p).length, 1, "Away");
});

test("idle slot: no ready story, no line", { timeout: 180000 }, (t) => {
  const dir = p0(t);
  const p = storyProject(t, { branches: { base: "main" } }, { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(dir, "gh.json") });
  fs.writeFileSync(path.join(dir, "gh.json.issues"), "[]");
  p.ok("add", "Cart");
  assert.deepEqual(idleLines(p), []);
});

test("idle slot: places count as at the start: a ci-fixer takes one, a silent or never-run builder takes none (#1078 value 10)", { timeout: 180000 }, (t) => {
  const p = ready(t);
  mode(p, "normal");
  const at = (min) => new Date(Date.now() - min * 60000).toISOString();
  const list = (...entries) => fs.writeFileSync(path.join(storeOf(p, clockOf(Date.now())).dir, "agents-active.json"), JSON.stringify(entries));
  list({ role: "ci-fixer", job: "#4 Later", since: at(1), agentId: "f1" });
  assert.equal(idleLines(p).length, 1, "a live ci-fixer");
  list({ role: "builder", job: "#4 Later", since: at(40), agentId: "b1" }, { role: "builder", job: "#4 Later", since: at(6) });
  assert.equal(idleLines(p).length, 2, "gone builders");
  list({ role: "builder", job: "#4 Later", since: at(11), agentId: "b1", stoppedAt: at(11) });
  assert.equal(idleLines(p).length, 2, "stopped without a report longer than quietMinutes ago");
});

// ---------- move rules (Spec values 4; rulings 30-11 on #376: the Done rule binds automatic moves only, a card-only Build is allowed)

test("rules: a fact's move to Done without a merge or a reasoned resolution is refused; a story following its sub-stories to Done is not", { timeout: 180000 }, (t) => {
  const p = storyProject(t);
  const store = storeOf(p, clockOf(NOON));
  add(store, { title: "Cart" });
  fact(store, 1, "hold", {});
  assert.equal(p.item(1).stage, "hold");
  fact(store, 1, "unhold", { stage: "done" }); // a fact names no stage any more (#438 Fix 7): the flag goes, the story is To do, never Done
  assert.equal(p.item(1).stage, "todo", "an unhold to Done with no merge is not Done");
  assert.equal(p.item(1).resolution, undefined);
  add(store, { title: "Search" });
  add(store, { title: "Search box", parent: 2, branch: "feature/a-3-box" });
  fact(store, 3, "shipped", { pr: 9, branch: "feature/a-3-box" });
  fact(store, 3, "merged", { pr: 9 }, "watcher");
  assert.deepEqual([p.item(3).stage, p.item(2).stage], ["done", "todo"], "a main story waits for its owner after its sub-story merged (story-readers.test.js); it no longer follows to Done");
});

test("rules: a builder's start with no branch moves no story (a saved job card no longer stands in for the branch: the stage follows the branch)", { timeout: 180000 }, (t) => {
  const p = storyProject(t);
  const store = storeOf(p, clockOf(NOON));
  add(store, { title: "Cart" });
  add(store, { title: "Search" });
  lib("cards").saveCard(store.dir, 1, "# #1: Cart\n");
  fact(store, 1, "agent-started", { role: "builder" });
  fact(store, 2, "agent-started", { role: "builder" });
  assert.equal(p.item(1).stage, "todo", "no branch ahead: still To do");
  assert.equal(p.item(2).stage, "todo");
  assert.ok(!p.item(2).needs, "nothing is refused: there is no stage move to refuse");
});
