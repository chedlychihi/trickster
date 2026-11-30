// Switch must part B, story list safety (docs/specs/switch-part-b.md, story #376, Test plan): copies of the list and
// their restore, the move log with from and before, undo by a forced fact, the stale agent cleared by the watcher, old
// Done stories leaving `story list`, and the idle-slot line of `story orchestrate`. The store runs in-process on a fixed
// clock; the CLI on a throwaway project in a folder with spaces and non-ASCII letters (helpers/project.js).
// The contract these tests hold the spec by: the copies are `<state>/backups/list/*.json` (one file per copy, the
// manifest is not a .json file), the daily copies `<state>/backups/list/daily/*.json`; `story restore` prints each
// copy's file name and `story restore <name>` takes one; `story log --refused` prints one line per open refused move
// with its `#<id>`; `story list --all` shows every Done story.
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./helpers/project");
const { storyProject } = require("./helpers/story-mgmt");

const lib = (name) => require(path.join(ROOT, "scripts", "story", `${name}.js`)); // inside each test: one missing module fails its tests only
const MIN = 60000;
const DAY = 24 * 60 * MIN;
const LIMIT = { timeout: 180000 };
const NOON = new Date(2026, 10, 10, 12, 0, 0).getTime(); // local noon: a day's writes never cross the local day boundary

const clockOf = (start) => ({ now: start });
const storeOf = (p, clock) => lib("store").openStore(p.main, { now: () => clock.now });
const ok = (result) => { assert.ok(result && !result.error, result?.error); return result; };
const add = (store, fields) => ok(store.change((list) => lib("stories").addStory(list, { doneWhen: ["it works"], ...fields }, { by: "you", now: store.now() }))).item.id;
const set = (store, id, fields) => ok(store.change((list) => lib("stories").setStory(list, String(id), fields, { by: "you", now: store.now() })));
const patch = (store, id, fields) => ok(store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === id ? { ...one, ...fields } : one)) }, item: list.items.find((one) => one.id === id) })));
const fact = (store, id, kind, data, by = "hook") => ok(store.record({ story: String(id), kind, by, data }));

const listDir = (p) => path.join(p.state, "backups", "list");
const jsonIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith(".json")).sort() : []);
const copies = (p) => jsonIn(listDir(p));
const dailies = (p) => jsonIn(path.join(listDir(p), "daily"));
const bytes = (file) => fs.readFileSync(file);
const sha = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex");
/** The copy whose story #1 has this title */
const copyTitled = (p, title) => copies(p).find((name) => JSON.parse(fs.readFileSync(path.join(listDir(p), name), "utf8")).items.find((one) => one.id === 1)?.title === title);
const git = (cwd, ...args) => spawnSync("git", args, { cwd, encoding: "utf8", windowsHide: true, timeout: 30000 });

// ---------- copies (Spec values 1)

test("copies: each changing write copies the list it replaces; 51 changes keep the newest 50; an unchanged reconcile takes none", LIMIT, (t) => {
  const p = storyProject(t);
  const clock = clockOf(NOON);
  const store = storeOf(p, clock);
  add(store, { title: "Cart" });
  clock.now += 1000;
  assert.equal(store.reconcile().error, undefined); // the added fact applied now, so the last reconcile below has nothing new
  let before = null;
  for (let n = 1; n <= 51; n += 1) {
    clock.now += 1000;
    before = bytes(store.file);
    set(store, 1, { title: `Cart ${n}` });
  }
  const kept = copies(p);
  assert.equal(kept.length, 50, "the last 50 copies kept");
  assert.ok(kept.some((name) => sha(bytes(path.join(listDir(p), name))) === sha(before)), "the newest copy is the list the last write replaced, byte for byte");
  assert.ok(!copyTitled(p, "Cart") && copyTitled(p, "Cart 1"), "the oldest copy (the list before the first change) went first");
  clock.now += 1000;
  const done = store.reconcile();
  assert.equal(done.error, undefined);
  assert.deepEqual(copies(p), kept, "an unchanged reconcile takes no copy");
});

test("copies: one daily copy a day, the last 14 days kept", LIMIT, (t) => {
  const p = storyProject(t);
  const clock = clockOf(NOON);
  const store = storeOf(p, clock);
  add(store, { title: "Cart" });
  for (let day = 0; day < 16; day += 1) {
    for (const hour of [0, 1]) {
      clock.now = NOON + day * DAY + hour * 3600000;
      set(store, 1, { title: `Cart ${day}.${hour}` });
    }
    if (day === 0) assert.equal(dailies(p).length, 1, "two writes on one day: one daily copy");
  }
  assert.equal(dailies(p).length, 14, "16 days of writes: the last 14 daily copies kept");
});

test("copies: two writers in the same second each take one whole copy", LIMIT, (t) => {
  const p = storyProject(t);
  const clock = clockOf(NOON);
  const one = storeOf(p, clock);
  const two = storeOf(p, clock);
  add(one, { title: "Cart" });
  set(one, 1, { title: "First writer" });
  set(two, 1, { title: "Second writer" });
  const kept = copies(p);
  assert.equal(kept.length, 2, "one copy per write, none written over");
  for (const name of kept) assert.doesNotThrow(() => JSON.parse(fs.readFileSync(path.join(listDir(p), name), "utf8")), `${name} is a whole list`);
  assert.ok(copyTitled(p, "Cart") && copyTitled(p, "First writer"), "each copy is the list its write replaced");
});

test("journey: story restore lists the copies, refuses a broken or changed one, keeps the current list first, never touches the facts and reconciles", LIMIT, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart");
  for (const title of ["One", "Two", "Three"]) p.ok("set", "1", "--title", title);
  p.ok("fact", "1", "built", "--force", "test setup: no tool wrote it");
  assert.equal(p.item(1).stage, "checks");
  const listed = p.run("restore");
  assert.equal(listed.status, 0, listed.stderr);
  for (const name of copies(p)) assert.ok(listed.stdout.includes(name), `story restore lists ${name}`);

  const [broken, changed, good] = ["Cart", "One", "Two"].map((title) => copyTitled(p, title));
  fs.writeFileSync(path.join(listDir(p), broken), "{ not a list");
  const tampered = JSON.parse(fs.readFileSync(path.join(listDir(p), changed), "utf8"));
  tampered.items[0].details = "changed by hand";
  fs.writeFileSync(path.join(listDir(p), changed), JSON.stringify(tampered));
  const current = bytes(path.join(p.state, "stories.json"));
  for (const name of [broken, changed]) {
    const refused = p.run("restore", name);
    assert.notEqual(refused.status, 0, `${name} is refused`);
    assert.ok(bytes(path.join(p.state, "stories.json")).equals(current), "a refused restore leaves the list as it was");
  }

  const facts = bytes(path.join(p.state, "facts.jsonl"));
  const restored = p.run("restore", good);
  assert.equal(restored.status, 0, restored.stderr);
  assert.equal(p.item(1).title, "Two", "the copy's list is back");
  assert.equal(p.item(1).stage, "checks", "reconciled: the built fact after the copy is applied again");
  assert.ok(bytes(path.join(p.state, "facts.jsonl")).equals(facts), "facts.jsonl is never replaced");
  assert.ok(copies(p).some((name) => bytes(path.join(listDir(p), name)).equals(current)), "the list before the restore is kept as a copy");
  p.ok("add", "After the restore");
  assert.equal(p.id("After the restore"), 2, "no id handed out again");
});

// ---------- the move log (Spec values 2)

test("move log: a move records from and before (stage, needs, link); story log shows it as from → to", LIMIT, (t) => {
  const p = storyProject(t);
  const store = storeOf(p, clockOf(NOON));
  add(store, { title: "Cart", needs: "Pick a colour", branch: "feature/a-1-cart" });
  set(store, 1, { stage: "spec" });
  const move = p.item(1).stageLog.at(-1);
  assert.equal(move.stage, "spec");
  assert.equal(move.from, "todo");
  assert.equal(move.before?.stage, "todo");
  assert.equal(move.before?.needs, "Pick a colour");
  assert.equal(move.before?.link?.branch, "feature/a-1-cart");
  fact(store, 1, "tests-written", { branch: "feature/a-1-cart", commit: "abc1234", failing: 2 });
  assert.equal(p.item(1).stageLog.at(-1).from, "spec", "a fact's move records its from too");
  const log = p.ok("log", "1");
  assert.match(log, /To do → Spec/);
  assert.match(log, /Spec → Tests/);
});

test("move log: a refused fact stays in the log as refused and in story log --refused until the story's next move clears it and its needs line", LIMIT, (t) => {
  const p = storyProject(t);
  const store = storeOf(p, clockOf(NOON));
  add(store, { title: "Cart" });
  add(store, { title: "Search" });
  fact(store, 1, "agent-started", { role: "builder" }); // no branch: Building refuses it
  assert.equal(p.item(1).stage, "todo");
  assert.match(p.item(1).needs, /Move refused/);
  assert.match(p.ok("log", "1"), /refused.*Building needs a branch|Building needs a branch.*refused/i);
  const open = p.run("log", "--refused");
  assert.equal(open.status, 0, open.stderr);
  assert.match(open.stdout, /#1\b.*Building needs a branch/);
  assert.doesNotMatch(open.stdout, /#2\b/, "a story with no refused move is not listed");
  p.ok("set", "1", "--stage", "spec");
  assert.equal(p.item(1).needs, null, "the next move clears the refused move's needs line");
  assert.doesNotMatch(p.ok("log", "--refused"), /#1\b/, "and its open refusal");
});

// ---------- undo (Spec values 3)

/** #1 moved by facts: agent-started (To do → Building), built (Building → Checks); the clock an hour back */
function moved(t, env) {
  const p = storyProject(t, {}, env);
  const clock = clockOf(Date.now() - 60 * MIN);
  const store = storeOf(p, clock);
  add(store, { title: "Cart" });
  fact(store, 1, "agent-started", { role: "builder", branch: "feature/a-1-cart" });
  clock.now += MIN;
  fact(store, 1, "built", { branch: "feature/a-1-cart", commit: "abc1234" });
  assert.equal(p.item(1).stage, "checks");
  return { p, store, clock };
}
const forcedOf = (p) => p.facts().filter((one) => one.kind === "forced");

test("undo: story undo puts the last move back by a forced fact (stage and PR from before, never the agent), its move logged as undo", LIMIT, (t) => {
  const { p } = moved(t);
  const done = p.run("undo", "1");
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.item(1).stage, "building", "back to the move's before");
  const forced = forcedOf(p).at(-1);
  assert.ok(forced, "a forced fact");
  assert.equal(forced.data.fields.stage, "building");
  assert.ok(!("agent" in forced.data.fields), "undo never sets the agent");
  assert.match(forced.data.reason, /undo/);
  assert.equal(p.item(1).stageLog.at(-1).why, "undo");
});

test("undo: a Done story reopens through the same path, back to its stage before Done with its PR, its agent not restored", LIMIT, (t) => {
  const { p, store, clock } = moved(t);
  clock.now += MIN;
  fact(store, 1, "shipped", { pr: 7, branch: "feature/a-1-cart" });
  clock.now += MIN;
  fact(store, 1, "merged", { pr: 7 }, "watcher");
  assert.deepEqual([p.item(1).stage, p.item(1).agent], ["done", null]);
  p.ok("undo", "1");
  assert.equal(p.item(1).stage, "merge", "back to Waiting merge, not To do");
  assert.equal(p.item(1).link?.pr, 7);
  assert.equal(p.item(1).agent, null, "the builder named before the merge is not put back");
  assert.equal(forcedOf(p).at(-1)?.data.fields.stage, "merge");
});

test("undo: refused when the story changed after its last move, naming the change", LIMIT, (t) => {
  const { p } = moved(t);
  p.ok("set", "1", "--title", "Cart page");
  const before = forcedOf(p).length;
  const refused = p.run("undo", "1");
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /#1/);
  assert.match(refused.stderr, /chang/i);
  assert.equal(p.item(1).stage, "checks");
  assert.equal(forcedOf(p).length, before, "no forced fact");
});

test("undo: refused for a subagent", LIMIT, (t) => {
  const { p } = moved(t, { TRICKSTER_AGENT: "builder" });
  const refused = p.run("undo", "1");
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /subagent|agent/i);
  assert.equal(p.item(1).stage, "checks");
  assert.equal(forcedOf(p).length, 0);
});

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

test("stale agent: the watcher's pass clears a builder and a test-writer absent from the running agents for over 10 minutes; a read never does; Codex, a running and a fresh agent stay", LIMIT, (t) => {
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

test("stale agent: a missing agents file clears nothing", LIMIT, (t) => {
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

test("old Done: a Done story over 14 days old leaves story list (its resolution's time when it has no doneAt); --all and show still show it", LIMIT, (t) => {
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

test("old Done: stories.doneDays sets the days", LIMIT, (t) => {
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
  return ran.stdout.split("\n").filter((line) => /Idle slot: #\d+ is ready/.test(line));
};

test("idle slot: story orchestrate prints one line per free builder slot with a ready story, by mode (Light 0, Normal 2, Turbo 3, Away 1)", LIMIT, (t) => {
  const p = ready(t);
  for (const [name, n] of [["light", 0], ["normal", 2], ["turbo", 3], ["away", 1]]) {
    mode(p, name);
    assert.equal(idleLines(p).length, n, `${name}: ${n} lines`);
  }
  mode(p, "normal");
  assert.match(idleLines(p)[0], /Idle slot: #1 is ready/, "the first ready story on the path first");
});

test("idle slot: no ready story, no line", LIMIT, (t) => {
  const dir = p0(t);
  const p = storyProject(t, { branches: { base: "main" } }, { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(dir, "gh.json") });
  fs.writeFileSync(path.join(dir, "gh.json.issues"), "[]");
  p.ok("add", "Cart");
  mode(p, "turbo");
  assert.deepEqual(idleLines(p), []);
});

// ---------- move rules (Spec values 4; rulings 30-11 on #376: the Done rule binds automatic moves only, a card-only Build is allowed)

test("rules: a fact's move to Done without a merge or a reasoned resolution is refused; a story following its sub-stories to Done is not", LIMIT, (t) => {
  const p = storyProject(t);
  const store = storeOf(p, clockOf(NOON));
  add(store, { title: "Cart" });
  fact(store, 1, "hold", {});
  assert.equal(p.item(1).stage, "hold");
  fact(store, 1, "unhold", { stage: "done" });
  assert.equal(p.item(1).stage, "hold", "an unhold to Done with no merge is refused");
  assert.match(p.item(1).needs, /Move refused: Done needs a merge/);
  add(store, { title: "Search" });
  add(store, { title: "Search box", parent: 2, branch: "feature/a-3-box" });
  fact(store, 3, "shipped", { pr: 9, branch: "feature/a-3-box" });
  fact(store, 3, "merged", { pr: 9 }, "watcher");
  assert.deepEqual([p.item(3).stage, p.item(2).stage], ["done", "done"], "the main story follows its sub-story to Done");
});

test("rules: a builder's start with no branch moves a story with a saved job card to Building; without the card it is refused", LIMIT, (t) => {
  const p = storyProject(t);
  const store = storeOf(p, clockOf(NOON));
  add(store, { title: "Cart" });
  add(store, { title: "Search" });
  lib("cards").saveCard(store.dir, 1, "# #1: Cart\n");
  fact(store, 1, "agent-started", { role: "builder" });
  fact(store, 2, "agent-started", { role: "builder" });
  assert.equal(p.item(1).stage, "building", "a saved card stands in for the branch");
  assert.equal(p.item(2).stage, "todo");
  assert.match(p.item(2).needs, /Building needs a branch/);
});
