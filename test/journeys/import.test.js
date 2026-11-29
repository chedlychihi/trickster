const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, setup, config, read, put, snapshot, ok } = require("../helpers/import");
const { gitIn, copyTree } = require("../helpers/project");
const { openStore } = require("../../scripts/story/store");
const { readFacts } = require("../../scripts/story/facts");
const { linkedStory } = require("../../scripts/ship/story");

test("import 1: dry run counts every collection and writes nothing, including git common dir", (t) => {
  const p = fixture(t);
  const before = snapshot(p.dir);
  const out = ok(p.import("--dry-run"));
  for (const text of ["2 stories", "4 facts", "2 steps", "1 hand-offs", "1 ship-queue"]) assert.ok(out.includes(text), out);
  assert.deepEqual(snapshot(p.dir), before);
});

test("import 2, 7: counts and numeric ids kept, one added fact per story, rerun changes nothing", (t) => {
  const p = fixture(t);
  const before = snapshot(p.old);
  const out = ok(p.import());
  assert.match(out, /2 stories.*4 facts.*2 steps.*1 hand-offs.*1 ship-queue/);
  const store = openStore(p.main);
  assert.deepEqual(store.read().items.map((s) => s.id), [7, 42]);
  assert.deepEqual(readFacts(store.factsFile).facts, p.data.facts);
  assert.equal(store.read().items.reduce((n, s) => n + s.steps.length, 0), 2);
  assert.equal(fs.readdirSync(path.join(p.state, "handoffs")).length, 1);
  assert.equal(read(p.queue).items.length, 1);
  assert.match(read(path.join(p.state, "import.json")).sourceHash, /^[a-f0-9]{64}$/);
  store.reconcile();
  assert.equal(store.read().items.reduce((n, s) => n + s.steps.length, 0), 2);
  const imported = snapshot(p.dir);
  assert.match(ok(p.import()), /already imported/i);
  assert.deepEqual(snapshot(p.dir), imported);
  ok(p.run(["story", "add", "A later change", "--kind", "chore"]));
  assert.match(ok(p.run(["story", "pr-name", "43"])), /chore\/a-43-/);
  assert.equal(readFacts(store.factsFile).facts.at(-1).story, "a-43");
  assert.deepEqual(snapshot(p.old), before);
});

test("import 3: running pid, mid-merge queue in its order, old worktree and open PR remain usable", (t) => {
  const p = fixture(t);
  // A second entry whose id sorts first: the queue order is the source's, never re-sorted.
  p.data.shipQueue.push({ id: "next-ship", pid: process.pid, branch: "feature/y", at: p.data.shipQueue[0].at });
  put(path.join(p.old, "state.json"), p.data);
  ok(p.import());
  assert.deepEqual(read(p.queue).items.map((item) => item.id), ["old-merge", "next-ship"]);
  assert.deepEqual(read(p.queue).items, p.data.shipQueue);
  const worktree = read(path.join(p.state, "worktrees.json"))[0];
  assert.equal(fs.realpathSync.native(worktree.path), fs.realpathSync.native(p.wt));
  assert.equal(read(path.join(p.state, "agents-active.json"))[0].pid, process.pid);
  const handoff = read(path.join(p.state, "handoffs/7.json"));
  assert.equal(fs.realpathSync.native(handoff.worktree), fs.realpathSync.native(p.wt));
  assert.deepEqual(read(path.join(p.state, "prs.json")), p.data.prs);
  const { story, store } = linkedStory(p.main, openStore(p.main).config, { number: 19, branch: "feature/old-change" });
  assert.equal(story.id, 7);
  assert.equal(story.link.statusContext, "earlier checks");
  assert.equal(story.link.url, p.data.prs[0].url);
  assert.ok(require("../../scripts/story/cards").testsWrittenOf(store, 7));
});

test("import 3: actual merge gate finds the imported PR and its existing status", (t) => {
  const p = fixture(t);
  const remote = path.join(p.dir, "remote.git");
  gitIn(p.dir, "init", "--bare", "-q", remote);
  p.git("remote", "add", "origin", remote);
  p.git("push", "-q", "origin", "main");
  p.git("config", `url.${remote}.insteadOf`, "https://github.com/example/project.git");
  p.git("remote", "set-url", "origin", "https://github.com/example/project.git");
  const gh = path.join(p.dir, "github.json");
  const head = p.git("rev-parse", "HEAD").trim(); // a real commit: the merge gate fetches the PR's head (refs/pull/19/head) from origin
  p.git("push", "-q", "origin", `${head}:refs/pull/19/head`);
  put(gh, [{ number: 19, state: "OPEN", title: "Earlier change", body: "## Changes\nKeep it.\n", headRefName: "feature/old-change", headRefOid: head, baseRefName: "main" }]);
  put(`${gh}.statuses`, { [head]: [{ context: "earlier checks", state: "success" }] });
  const env = { ...process.env, TRICKSTER_GH: path.join(__dirname, "../helpers/fake-gh.js"), FAKE_GH_FILE: gh };
  ok(p.import());
  ok(p.run(["merge", "19"], p.main, env));
  assert.equal(read(gh)[0].state, "MERGED");
  const facts = path.join(p.state, "facts.jsonl");
  fs.writeFileSync(facts, p.data.facts.filter((f) => f.kind !== "tests-written").map(JSON.stringify).join("\n") + "\n");
  const prs = read(gh); prs[0].state = "OPEN"; put(gh, prs);
  const refused = p.run(["merge", "19"], p.main, env);
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /#7 has no tests-written/);
  assert.ok(fs.readFileSync(`${gh}.calls`, "utf8").trim().split("\n").map(JSON.parse).every((args) => ["pr", "api"].includes(args[0])));
});

test("import 4: an unimported clone is directed to import without creating state", (t) => {
  const p = fixture(t);
  const before = snapshot(p.dir);
  for (const args of [["story", "list"], ["story", "add", "Do not lose the old list"]]) {
    const ran = p.run(args);
    assert.notEqual(ran.status, 0);
    assert.match(ran.stderr, /run trickster import --from old-workflow/i);
  }
  assert.deepEqual(snapshot(p.dir), before);
  put(path.join(p.state, "pkg/keep.json"), { keep: true });
  const initialized = snapshot(p.dir);
  const ran = p.run(["story", "list"]);
  assert.notEqual(ran.status, 0); assert.match(ran.stderr, /run trickster import/i);
  assert.deepEqual(snapshot(p.dir), initialized);
});

test("import 4, 7: a second clone imports its own state and uses its own prefix", (t) => {
  const p = fixture(t);
  const second = path.join(p.dir, "second clone");
  gitIn(p.dir, "clone", "-q", p.main, second);
  const own = setup(p, second, "b");
  own.data.stories[1].title = "Second clone's decision";
  put(path.join(own.old, "state.json"), own.data);
  ok(p.import());
  ok(p.run(["import", "--from", "old-workflow"], second));
  assert.equal(openStore(second).read().items[1].title, "Second clone's decision");
  ok(p.run(["story", "add", "Second clone's new change", "--kind", "chore"], second));
  assert.match(ok(p.run(["story", "pr-name", "43"], second)), /chore\/b-43-/);
  assert.equal(openStore(p.main).read().items.length, 2);
});

test("import 5: unknown, missing and throwing adapters are named and write nothing", (t) => {
  const p = fixture(t);
  const before = snapshot(p.dir);
  const unknown = p.run(["import", "--from", "unknown"]);
  assert.notEqual(unknown.status, 0); assert.match(unknown.stderr, /unknown/);
  assert.deepEqual(snapshot(p.dir), before);
  for (const source of [null, "module.exports = ;", "exports.name = 'no reader';", "throw new Error('broken adapter');", "exports.read = () => { throw new Error('broken read'); };"]) {
    if (source === null) fs.rmSync(p.module); else fs.writeFileSync(p.module, source);
    const snapshotBefore = snapshot(p.dir);
    const ran = p.import();
    assert.notEqual(ran.status, 0); assert.match(ran.stderr, /old-workflow/);
    assert.deepEqual(snapshot(p.dir), snapshotBefore);
  }
});

test("import 5: adapter traversal and a junction escaping the project are refused before loading", (t) => {
  const p = fixture(t);
  const outside = path.join(p.dir, "outside"); fs.mkdirSync(outside);
  const sentinel = path.join(p.dir, "executed");
  fs.writeFileSync(path.join(outside, "adapter.js"), `require('node:fs').writeFileSync(${JSON.stringify(sentinel)}, 'bad');`);
  fs.symlinkSync(outside, path.join(p.main, "linked"), process.platform === "win32" ? "junction" : "dir");
  for (const module of ["../outside/adapter.js", "linked/adapter.js", path.join(outside, "adapter.js")]) {
    fs.writeFileSync(path.join(p.main, "trickster.config.json"), config({ extensions: [{ kind: "importer", name: "escape", module }] }));
    const ran = p.run(["import", "--from", "escape"]);
    assert.notEqual(ran.status, 0); assert.match(ran.stderr, /escape.*inside|inside.*escape/s);
    assert.equal(fs.existsSync(sentinel), false);
    assert.equal(fs.existsSync(p.state), false);
  }
});

test("import 6: reverting uses the untouched backup and drops post-import stories and facts; no --back", (t) => {
  const p = fixture(t, { extensions: [] });
  fs.writeFileSync(path.join(p.old, "reader.js"), "exports.read = () => JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, 'state.json'), 'utf8'));");
  p.git("add", "old-workflow"); p.git("commit", "-qm", "Earlier workflow");
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), config());
  p.git("add", "trickster.config.json", "tools"); p.git("commit", "-qm", "Adopt trickster importer");
  const adoption = p.git("rev-parse", "HEAD").trim();
  const before = snapshot(p.old);
  ok(p.import());
  ok(p.run(["story", "add", "After import", "--kind", "chore"]));
  ok(p.run(["story", "fact", "43", "built", "--force", "test setup: no tool wrote it"]));
  const ran = p.import("--back");
  assert.equal(ran.status, 2); assert.match(ran.stderr, /unknown flag.*--back/i);
  p.git("revert", "--no-edit", adoption);
  assert.deepEqual(read(path.join(p.main, "trickster.config.json")).extensions, []);
  assert.equal(fs.existsSync(p.module), false);
  const oldReader = require(path.join(p.old, "reader.js"));
  assert.deepEqual(oldReader.read(), p.data);
  assert.equal(oldReader.read().stories.some((s) => s.id === 43), false);
  assert.equal(oldReader.read().facts.some((f) => f.story === "a-43"), false);
  assert.deepEqual(snapshot(p.old), before);
});

test("import: changed source and existing state or queue are refused without overwriting", (t) => {
  const p = fixture(t);
  ok(p.import());
  p.data.stories[0].title = "Changed source"; put(path.join(p.old, "state.json"), p.data);
  const before = snapshot(p.dir);
  const ran = p.import(); assert.notEqual(ran.status, 0); assert.match(ran.stderr, /source|already/i);
  assert.deepEqual(snapshot(p.dir), before);
});

test("import: malformed neutral data is rejected before any write", (t) => {
  const p = fixture(t);
  for (const change of [
    (d) => { d.stories.push(d.stories[0]); },
    (d) => { d.steps[0].story = 999; },
    (d) => { d.facts.pop(); },
    (d) => { d.facts[0].kind = "unknown"; },
    (d) => { d.prs[0].statusContext = "wrong context"; },
    (d) => { delete d.cloneId; },
    (d) => { delete d.handoffs; },
  ]) {
    const data = structuredClone(p.data); change(data); put(path.join(p.old, "state.json"), data);
    const before = snapshot(p.dir);
    const ran = p.import(); assert.notEqual(ran.status, 0); assert.match(ran.stderr, /old-workflow/);
    assert.deepEqual(snapshot(p.dir), before);
  }
});

test("import: existing stories or queue are never replaced; package-only state is allowed", (t) => {
  for (const target of ["stories.json", "facts.jsonl", "clone.json", "handoffs/7.json", "worktrees.json", "prs.json", "agents-active.json", "queue"]) {
    const p = fixture(t);
    const file = target === "queue" ? p.queue : path.join(p.state, target);
    put(file, target === "queue" ? { items: [{ id: "earlier", pid: process.pid }] } : { keep: true });
    const before = snapshot(p.dir);
    assert.notEqual(p.import().status, 0);
    assert.deepEqual(snapshot(p.dir), before);
  }
  const p = fixture(t);
  put(path.join(p.state, "pkg/keep.json"), { keep: true });
  ok(p.import());
  assert.deepEqual(read(path.join(p.state, "pkg/keep.json")), { keep: true });
});

test("import: custom state directory and invocation from an old worktree share main-checkout state", (t) => {
  const p = fixture(t, { state: { dir: "workflow-state" } });
  copyTree(path.join(p.main, "tools"), path.join(p.wt, "tools"));
  copyTree(p.old, path.join(p.wt, "old-workflow"));
  ok(p.run(["import", "--from", "old-workflow"], p.wt));
  assert.equal(fs.realpathSync.native(openStore(p.wt).dir), fs.realpathSync.native(p.state));
  assert.equal(fs.existsSync(path.join(p.wt, "workflow-state")), false);
  assert.equal(read(p.queue).items[0].phase, "merging");
});

test("import 5: an async ES module loads beside other project extensions; core and lane selection still run", (t) => {
  const p = fixture(t);
  const extensions = [
    { kind: "importer", name: "async-reader", module: "tools/import/reader.mjs" },
    { kind: "page", name: "Extra page", module: "tools/missing-page.js" },
    { kind: "fact", name: "published" },
    { kind: "stage", name: "Waiting for publish", after: "merged", endsWith: "published" },
    { kind: "lane", name: "extra", command: "node --version", files: ["extra/**"] },
  ];
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), config({ extensions }));
  fs.writeFileSync(path.join(p.main, "tools/import/reader.mjs"), "import fs from 'node:fs'; import path from 'node:path'; export async function read(root) { return JSON.parse(fs.readFileSync(path.join(root, 'old-workflow/state.json'), 'utf8')); }");
  ok(p.run(["import", "--from", "async-reader"]));
  assert.match(ok(p.run(["story", "list"])), /Keep the open change/);
  const loaded = openStore(p.main).config;
  assert.deepEqual(loaded.extensions, extensions);
  const plan = require("../../scripts/lanes/plan").makePlan(loaded, ["extra/input.js"]);
  assert.deepEqual(plan.lanes.map((lane) => lane.name), ["extra"]);
});

test("import 7: removed stories' history stays in the facts and floors the next id too", (t) => {
  const p = fixture(t);
  p.data.facts.push(
    { ...p.data.facts[0], story: "100", data: { title: "An earlier removed story", kind: "chore" } },
    { ...p.data.facts[0], story: "100", kind: "removed", data: {} },
  );
  put(path.join(p.old, "state.json"), p.data);
  ok(p.import());
  assert.deepEqual(openStore(p.main).read().items.map((s) => s.id), [7, 42]);
  assert.equal(readFacts(openStore(p.main).factsFile).facts.length, 6);
  ok(p.run(["story", "add", "Past the old ids", "--kind", "chore"]));
  assert.match(ok(p.run(["story", "pr-name", "101"])), /chore\/a-101-/);
});

test("import 7: done stories the adapter left in the source still floor the next id through maxId", (t) => {
  const p = fixture(t);
  // The adapter returns only open stories (7, 42); done story 120 stays in the source, no facts or steps of it come in.
  p.data.maxId = 120;
  put(path.join(p.old, "state.json"), p.data);
  ok(p.import());
  const store = openStore(p.main);
  assert.deepEqual(store.read().items.map((s) => s.id), [7, 42]);
  assert.equal(readFacts(store.factsFile).facts.some((fact) => fact.story === "120"), false);
  ok(p.run(["story", "add", "Past the done ids", "--kind", "chore"]));
  assert.deepEqual(openStore(p.main).read().items.map((s) => s.id), [7, 42, 121]);
});
