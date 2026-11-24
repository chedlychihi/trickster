// Phase 3a (docs/specs/trickster.md, Order 3): the story list and its CLI (states, store, text, print, links, merge,
// parts, pictures, stage log, waits, tasks, brief, kinds, release), the facts log and its stage rules, the story rules,
// the story-state hook and the work tag. Pure rules are tested on lists; the store and the CLI on a throwaway git
// project in a folder with spaces and non-ASCII letters (the state lives in the main checkout, read from a worktree).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, project } = require("./helpers/project");

const lib = (name) => require(path.join(ROOT, "scripts", "story", `${name}.js`)); // inside each test: one missing module fails its tests only
const CLI = path.join(ROOT, "bin", "trickster.js");
const story = (cwd, args, env = {}) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd, encoding: "utf8", windowsHide: true, env: { ...process.env, ...env } });
const NOW = Date.parse("2026-11-24T10:00:00.000Z");
const at = (minutes) => NOW + minutes * 60000;

/** A list with the stories added in order ({ title, ...fields } each) */
function listOf(...stories) {
  const { emptyList, addStory } = lib("stories");
  let list = emptyList();
  for (const fields of stories) {
    const done = addStory(list, fields, { by: "claude", now: NOW });
    assert.ok(done.list, done.error);
    list = done.list;
  }
  return list;
}
const byId = (list, id) => list.items.find((item) => item.id === id);
const ok = (result) => { assert.ok(result.list, result.error); return result.list; };

// ---------- stages, states, kinds, text

test("stages: --next walks the workflow; a fix skips Spec, docs and chore skip Spec and Tests; On hold goes back to To do", () => {
  const { nextStage, STAGE_IDS } = lib("stages");
  assert.deepEqual(STAGE_IDS, ["inbox", "todo", "spec", "tests", "building", "checks", "look", "merge", "done", "hold"]);
  assert.equal(nextStage("todo", "feature"), "spec");
  assert.equal(nextStage("todo", "fix"), "tests");
  assert.equal(nextStage("todo", "docs"), "building");
  assert.equal(nextStage("todo", "chore"), "building");
  assert.equal(nextStage("merge", "feature"), "done");
  assert.equal(nextStage("hold", "feature"), "todo");
});

test("kinds: a valid kind wins, else one is guessed from the title; other when nothing matches", () => {
  const { kindOf, KINDS } = lib("stages");
  assert.deepEqual(KINDS, ["feature", "fix", "docs", "chore", "other"]);
  assert.equal(kindOf({ title: "Fix the broken login" }), "fix");
  assert.equal(kindOf({ title: "Update the README" }), "docs");
  assert.equal(kindOf({ title: "Remove old worktrees" }), "chore");
  assert.equal(kindOf({ title: "Add a cart page feature" }), "feature");
  assert.equal(kindOf({ title: "Look at this", kind: "fix" }), "fix");
  assert.equal(kindOf({ title: "Look at this" }), "other");
});

test("states: Needs you wins, then On hold, then an agent on it, then Waiting merge; the rest is Next, ranked", () => {
  const { statesOf, groupOf } = lib("stages");
  const list = listOf({ title: "a" }, { title: "b", needs: "pick one", agent: "builder" }, { title: "c", stage: "hold", agent: "builder" },
    { title: "d", agent: "builder" }, { title: "e", stage: "merge" }, { title: "f" });
  assert.deepEqual(list.items.map(groupOf), ["next", "needs", "hold", "working", "waiting", "next"]);
  const states = statesOf(list.items);
  assert.deepEqual(states.map((state) => state.id), ["needs", "working", "next", "waiting", "hold"]);
  assert.deepEqual(states.find((state) => state.id === "next").items.map((item) => [item.id, item.rank]), [[1, 1], [6, 2]]);
});

test("text: a title from a text's first line, cut at a word past 120 characters; clip keeps one printed line", () => {
  const { titleFromText, clip, MAX_TITLE } = lib("text");
  assert.equal(MAX_TITLE, 120);
  assert.deepEqual(titleFromText("\n  First line  \nsecond"), { title: "First line" });
  const long = titleFromText(`${"word ".repeat(40)}end`).title;
  assert.ok(long.length <= 120 && long.endsWith("…"), long);
  assert.ok(titleFromText(" \n ").error);
  assert.equal(clip(`a\n${"b".repeat(300)}`).length, 200);
});

// ---------- the clone prefix (spec Flow 5)

test("clone refs: <n> locally, <clone>-<n> outside; read from a branch or a PR title, never from a bare #n", () => {
  const { refOf, parseRef, refIn, branchName, prTitle } = lib("clone");
  assert.equal(refOf(7, "a"), "a-7");
  assert.equal(refOf(7, null), "7");
  assert.deepEqual(parseRef("a-7"), { clone: "a", id: 7 });
  assert.deepEqual(parseRef("7"), { clone: null, id: 7 });
  assert.equal(parseRef("A-7"), null);
  assert.equal(parseRef("ab-7"), null);
  assert.deepEqual(refIn({ branch: "feature/a-7-cart-page" }), { clone: "a", id: 7 });
  assert.deepEqual(refIn({ title: "b-12: Fix the login" }), { clone: "b", id: 12 });
  assert.deepEqual(refIn({ title: "[a-3] Docs" }), { clone: "a", id: 3 });
  assert.equal(refIn({ title: "Fix #12 again", branch: "main" }), null);
  const item = { id: 7, title: "Add the cart page", kind: "feature" };
  assert.equal(branchName(item, "a"), "feature/a-7-add-the-cart-page");
  assert.equal(branchName({ ...item, kind: "other" }, "a", ["feature", "fix"]), "feature/a-7-add-the-cart-page", "a kind with no prefix: the first prefix");
  assert.equal(prTitle(item, "a"), "a-7: Add the cart page");
});

// ---------- the story list

test("add: ids count up, the kind is guessed, steps numbered; a title over 120 characters or a bad stage is refused", () => {
  const { addStory, emptyList } = lib("stories");
  const list = listOf({ title: "Fix the login", steps: ["one", "two"] }, { title: "Docs page", details: "long text", stage: "spec" });
  assert.deepEqual(list.items.map((item) => [item.id, item.kind, item.stage]), [[1, "fix", "todo"], [2, "docs", "spec"]]);
  assert.equal(list.next, 3);
  assert.deepEqual(byId(list, 1).steps.map((step) => [step.id, step.text, step.done]), [[1, "one", false], [2, "two", false]]);
  assert.deepEqual(byId(list, 2).stageLog.map((entry) => entry.stage), ["spec"], "the first stage is logged");
  assert.match(addStory(emptyList(), { title: "x".repeat(121) }, { now: NOW }).error, /120 characters/);
  assert.match(addStory(emptyList(), { title: "x", stage: "done" }, { now: NOW }).error, /A stage is one of/);
  assert.match(addStory(emptyList(), { title: "x", kind: "epic" }, { now: NOW }).error, /A kind is one of/);
});

test("set: --next moves along and logs the stage; Done clears its agent and needs; a change since the page read it is refused", () => {
  const { setStory } = lib("stories");
  let list = listOf({ title: "Add the cart", agent: "builder", needs: "which color?" });
  list = ok(setStory(list, 1, { next: true }, { now: at(1) }));
  assert.equal(byId(list, 1).stage, "spec");
  list = ok(setStory(list, 1, { stage: "done" }, { by: "you", now: at(2) }));
  const done = byId(list, 1);
  assert.deepEqual([done.stage, done.agent, done.needs, done.closedBy.by], ["done", null, null, "you"]);
  assert.deepEqual(done.stageLog.map((entry) => entry.stage), ["todo", "spec", "done"]);
  assert.equal(setStory(list, 1, { title: "New" }, { expect: "2026-01-01T00:00:00.000Z", now: at(3) }).status, 409);
  assert.equal(setStory(list, 9, { title: "New" }, { now: at(3) }).status, 404);
});

test("normalize: a field this version does not know is kept; a step, a link and the next id come back checked", () => {
  const { normalize } = lib("stories");
  const list = normalize({ version: 1, next: 1, items: [{ id: 4, title: "x", stage: "todo", steps: [{ id: 2, text: "s" }], later: { keep: true } }], newTop: 1 });
  assert.equal(list.next, 5);
  assert.deepEqual(byId(list, 4).later, { keep: true });
  assert.equal(list.newTop, 1);
  assert.equal(byId(list, 4).nextStep, 3);
});

test("undo reopens a Done story to To do and counts it; delete leaves its sub-stories without a main story", () => {
  const { setStory, undoStory, removeStory } = lib("stories");
  let list = listOf({ title: "main" }, { title: "sub", parent: 1 });
  list = ok(setStory(list, 2, { stage: "done" }, { by: "you", now: at(1) }));
  list = ok(undoStory(list, 2, { now: at(2) }));
  assert.deepEqual([byId(list, 2).stage, byId(list, 2).reopened], ["todo", 1]);
  list = ok(removeStory(list, 1));
  assert.equal(byId(list, 2).parent, undefined);
});

test("move: a story placed before another of its group; across groups refused", () => {
  const { moveStory } = lib("stories");
  let list = listOf({ title: "a" }, { title: "b" }, { title: "c" }, { title: "d", stage: "merge" });
  list = ok(moveStory(list, 3, 1, { now: at(1) }));
  const { statesOf } = lib("stages");
  assert.deepEqual(statesOf(list.items).find((state) => state.id === "next").items.map((item) => item.id), [3, 1, 2]);
  assert.equal(moveStory(list, 1, 4, { now: at(2) }).status, 400);
});

// ---------- links, waits, parts, tasks, brief, merge, release, pictures, the work tag

test("links: a sub-story one level only, at most 3 open per main story unless the user's OK; a plain main story follows its sub-stories", () => {
  const { checkParent, groupStage } = lib("links");
  const list = listOf({ title: "main" }, { title: "s1", parent: 1 }, { title: "s2", parent: 1 }, { title: "s3", parent: 1 }, { title: "s4" });
  assert.match(checkParent(list.items, 5, 1).error, /3 open sub-stories/);
  assert.equal(checkParent(list.items, 5, 1, { force: true }).ok, true);
  assert.match(checkParent(list.items, 1, 2).error, /one level/);
  assert.match(checkParent(list.items, 5, 5).error, /own main story/);
  assert.equal(groupStage([{ stage: "done" }, { stage: "done" }]), "done");
  assert.equal(groupStage([{ stage: "building" }, { stage: "merge" }, { stage: "done" }]), "building");
  assert.equal(groupStage([]), null);
});

test("waits: a story waiting for another is ready once that one is Done; a story can't wait for itself", () => {
  const { setStory } = lib("stories");
  const { parseAfter } = lib("links");
  let list = listOf({ title: "first" }, { title: "second" });
  list = ok(setStory(list, 2, { after: ["1"] }, { now: at(1) }));
  assert.equal(byId(list, 2).readyAt, null);
  list = ok(setStory(list, 1, { stage: "done" }, { by: "you", now: at(2) }));
  assert.equal(byId(list, 2).readyAt, new Date(at(2)).toISOString());
  assert.match(parseAfter(list, 2, ["2"]).error, /itself/);
  assert.match(parseAfter(list, 2, ["9"]).error, /No story #9/);
  assert.deepEqual(parseAfter(list, 2, ["PR #12"]).after, [{ pr: 12 }]);
});

test("parts: a merged PR closes its story only when it is the last part (a --parts count, a part link, an open 'Part 2' step)", () => {
  const { stillOpen, notePartial } = lib("extras");
  assert.match(stillOpen({ parts: 2, steps: [] }, { number: 5 }), /part 1 of 2/);
  assert.equal(stillOpen({ parts: 2, mergedPrs: [4], steps: [] }, { number: 5 }), null);
  assert.match(stillOpen({ link: { pr: 5, part: true }, steps: [] }, { number: 5 }), /linked as a part/);
  assert.match(stillOpen({ steps: [{ id: 1, text: "Part 2: the page", done: false }] }, { number: 5 }), /step is still open/);
  const noted = notePartial({ id: 1, stage: "merge", steps: [], nextStep: 1 }, { number: 5, title: "First half" }, NOW);
  assert.deepEqual([noted.stage, noted.mergedPrs, noted.steps[0].text], ["merge", [5], "PR #5 merged: First half"]);
});

test("tasks: added and ticked by who; over 200 characters refused, never cut", () => {
  const { addTask, setTask } = lib("extras");
  let item = { id: 1, steps: [], nextStep: 1 };
  item = addTask(item, "write the page", NOW).item;
  item = setTask(item, 1, true, "builder", NOW).item;
  assert.deepEqual(item.tasks, [{ id: 1, text: "write the page", done: true, doneBy: "builder", doneAt: new Date(NOW).toISOString() }]);
  assert.match(addTask(item, "x".repeat(201), NOW).error, /200 characters/);
  assert.equal(setTask(item, 9, true, "x", NOW).status, 404);
});

test("brief: about and next-up are one line of 140 characters at most; the user's note is answered by a step", () => {
  const { applyBrief, saveNote, answerNote } = lib("extras");
  const item = { id: 1, stage: "building", steps: [], nextStep: 1 };
  assert.equal(applyBrief(item, { about: "A cart page", nextUp: "the tests" }), null);
  assert.deepEqual([item.about, item.nextUp], ["A cart page", "the tests"]);
  assert.match(applyBrief(item, { about: "x".repeat(141) }).error, /140/);
  const noted = saveNote(item, "Use blue", { by: "you", now: NOW }).item;
  assert.equal(noted.changedByYou, true);
  const answered = answerNote(noted, "made it blue", NOW).item;
  assert.equal(answered.steps.at(-1).text, "Your note → made it blue");
  assert.equal(answered.changedByYou, undefined);
});

test("merge stories: every step, link and wait of <from> carried into <to>, <from> gone, the rest kept in mergedFrom", () => {
  const { mergeStories } = lib("extras");
  const { setStory } = lib("stories");
  let list = listOf({ title: "into", steps: ["a"] }, { title: "from", steps: ["b"], pr: 12, details: "more" }, { title: "waits" });
  list = ok(setStory(list, 3, { after: ["2"] }, { now: at(1) }));
  const done = mergeStories(list, { from: byId(list, 2), into: byId(list, 1) }, at(2));
  const into = byId(done.list, 1);
  assert.equal(byId(done.list, 2), undefined);
  assert.deepEqual(into.steps.map((step) => step.text), ["a", "b"]);
  assert.equal(into.link.pr, 12);
  assert.match(into.details, /Merged from #2: from\nmore/);
  assert.equal(into.mergedFrom[0].title, "from");
  assert.deepEqual(byId(done.list, 3).after.map((entry) => entry.id), [1]);
  assert.match(mergeStories(list, { from: byId(list, 1), into: byId(list, 1) }, NOW).error, /itself/);
});

test("release: gaps become stories once (a second import changes nothing); a covered gap marks its story", () => {
  const { importRelease } = lib("extras");
  const list = listOf({ title: "already" });
  const gaps = [{ id: 1, title: "Login page broken", priority: "blocker", status: "open" }, { id: 2, title: "Covered", priority: "should", status: "open", story: 1 }, { id: 3, title: "Closed", priority: "later", status: "done" }];
  const first = importRelease(list, gaps, { now: NOW });
  assert.deepEqual(first.moved.map((one) => one.gap), [1]);
  assert.deepEqual(first.linked, [{ gap: 2, id: 1 }]);
  assert.equal(byId(first.list, 1).release, "should");
  assert.equal(byId(first.list, 2).release, "blocker");
  const second = importRelease(first.list, gaps, { now: NOW });
  assert.deepEqual([second.moved.length, second.linked.length, second.list.items.length], [0, 0, 2]);
});

test("pictures: a png with its signature is stored in the state folder; a text named .png or one over 10 MB is refused", (t) => {
  const { savePicture, checkPicture } = lib("pictures");
  const p = project(t);
  const dir = path.join(p.main, ".trickster");
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(20)]);
  const saved = savePicture(dir, { type: "image/png", data: png });
  assert.ok(saved.path.startsWith(path.join(dir, "pictures")), saved.path);
  assert.deepEqual(fs.readFileSync(saved.path), png);
  assert.match(savePicture(dir, { type: "image/png", data: Buffer.from("hello") }).error, /not a png/);
  assert.equal(checkPicture({ type: "image/png", size: 11 * 1024 * 1024 }).status, 413);
  assert.match(checkPicture({ type: "text/plain", size: 3 }).error, /png, jpg, gif or webp/);
});

test("the work tag: one short word set by the tracker, counted per tag over the stories and the other clone's", () => {
  const { setStory } = lib("stories");
  const { tagCounts, isTag } = lib("stages");
  let list = listOf({ title: "a", tag: "research" }, { title: "b", tag: "research" }, { title: "c" });
  assert.match(setStory(list, 3, { tag: "Two Words" }, { now: NOW }).error, /A work tag is one word/);
  list = ok(setStory(list, 3, { tag: "writing" }, { now: NOW }));
  list = { ...list, foreign: [{ ref: "b-4", title: "x", tag: "research" }] };
  assert.deepEqual(tagCounts(list), { research: 3, writing: 1 });
  assert.equal(isTag("ui-tests"), true);
  list = ok(setStory(list, 3, { tag: "none" }, { now: NOW }));
  assert.equal(byId(list, 3).tag, undefined);
});

// ---------- the story rules (every writer)

test("rules: Done with an open sub-story or task refused; a sub-story open under a Done main refused; Building needs a branch", () => {
  const { setStory, addStory } = lib("stories");
  const { addTask } = lib("extras");
  let list = listOf({ title: "main" }, { title: "sub", parent: 1 });
  assert.match(setStory(list, 1, { stage: "done" }, { by: "you", now: NOW }).error, /sub-story still open/);
  list = ok(setStory(list, 2, { stage: "done" }, { by: "you", now: NOW }));
  list = ok(setStory(list, 1, { stage: "done" }, { by: "you", now: NOW }));
  assert.match(setStory(list, 2, { stage: "todo" }, { now: NOW }).error, /under Done/);
  assert.match(addStory(list, { title: "late", parent: 1 }, { now: NOW }).error, /under Done/);
  let tasks = listOf({ title: "t" });
  tasks = { ...tasks, items: [addTask(byId(tasks, 1), "left", NOW).item] };
  assert.match(setStory(tasks, 1, { stage: "done" }, { by: "you", now: NOW }).error, /sub-task still open/);
  assert.match(setStory(tasks, 1, { stage: "building" }, { now: NOW }).error, /Building needs a branch/);
  assert.ok(setStory(tasks, 1, { stage: "building", branch: "feature/a-1-t" }, { now: NOW }).list);
});

// ---------- facts (the facts log and its stage rules)

test("facts: each kind moves its story; manual stages stay; merged beats Your look; the last fact wins; replay changes nothing", () => {
  const { applyFacts } = lib("sync");
  const fact = (kind, data = {}, story = "a-1") => ({ ts: new Date(NOW).toISOString(), story, kind, by: "t", data });
  let list = listOf({ title: "cart", kind: "feature" });
  const steps = [
    [fact("agent-started", { role: "test-writer", branch: "feature/a-1-cart" }), "tests", "test-writer"],
    [fact("tests-written", { branch: "feature/a-1-cart", commit: "abc", failing: 3 }), "tests", "test-writer"],
    [fact("agent-stopped", { role: "test-writer" }), "tests", null],
    [fact("agent-started", { role: "builder" }), "building", "builder"],
    [fact("built"), "checks", "builder"],
    [fact("fixes"), "building", "builder"],
    [fact("approved"), "checks", "builder"],
    [fact("look-asked", { pr: 9 }), "look", "builder"],
    [fact("built"), "look", "builder"], // a working fact never moves a manual stage
    [fact("merged", { pr: 9, base: "dev" }), "done", null],
  ];
  const facts = [];
  for (const [one, stage, agent] of steps) {
    facts.push(one);
    list = applyFacts(list, facts, { now: NOW, clone: "a" }).list;
    assert.deepEqual([byId(list, 1).stage, byId(list, 1).agent], [stage, agent], one.kind);
  }
  assert.equal(byId(list, 1).link.pr, 9);
  assert.equal(byId(list, 1).link.branch, "feature/a-1-cart");
  assert.equal(byId(list, 1).closedBy.by, "merge");
  const again = applyFacts(list, facts, { now: at(5), clone: "a" });
  assert.equal(again.changes.length, 0);
  assert.equal(again.list, list, "facts already seen: the same list");
});

test("facts: hold and unhold, a forced field, another clone's fact left alone", () => {
  const { applyFacts } = lib("sync");
  const fact = (kind, data = {}, story = "a-1") => ({ ts: new Date(NOW).toISOString(), story, kind, by: "t", data });
  let list = listOf({ title: "cart" });
  list = applyFacts(list, [fact("hold"), fact("built")], { now: NOW, clone: "a" }).list;
  assert.equal(byId(list, 1).stage, "hold", "a working fact never takes a story off hold");
  list = applyFacts(list, [fact("hold"), fact("built"), fact("unhold"), fact("forced", { fields: { stage: "merge" }, reason: "PR open" })], { now: NOW, clone: "a" }).list;
  assert.equal(byId(list, 1).stage, "merge");
  const other = applyFacts(list, [fact("built", {}, "b-1")], { now: NOW, clone: "a" });
  assert.equal(other.changes.length, 0);
});

test("record: one line per fact with the clone prefix, then the story reconciled; a tests-written fact without its data or an unknown kind is refused", (t) => {
  const { openStore } = lib("store");
  const p = project(t);
  const store = openStore(p.wt, { now: () => NOW });
  store.setClone("a");
  store.change((list) => lib("stories").addStory(list, { title: "cart" }, { now: NOW }));
  assert.equal(store.record({ story: "1", kind: "agent-started", by: "builder", data: { role: "builder", branch: "feature/a-1-cart" } }).status, 200);
  assert.match(store.record({ story: "1", kind: "tests-written", data: { branch: "x" } }).error, /needs data branch, commit, failing/);
  assert.match(store.record({ story: "1", kind: "danced" }).error, /unknown fact kind/);
  assert.match(store.record({ story: "b-1", kind: "built" }).error, /clone b's story/);
  assert.match(store.record({ story: "9", kind: "built" }).error, /No story #9/);
  const lines = fs.readFileSync(path.join(p.main, ".trickster", "facts.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  assert.deepEqual(lines.map((line) => [line.story, line.kind]), [["a-1", "added"], ["a-1", "agent-started"]]);
  const item = byId(store.read(), 1);
  assert.deepEqual([item.stage, item.agent], ["building", "builder"]);
});

test("a stage or agent a fact decided is not typed: refused without --force; with --force it is set and a forced fact recorded", (t) => {
  const p = project(t);
  assert.equal(story(p.wt, ["clone", "a"]).status, 0);
  assert.equal(story(p.wt, ["add", "Add the cart"]).status, 0);
  assert.equal(story(p.wt, ["fact", "1", "agent-started", "--data", '{"role":"builder","branch":"feature/a-1-add-the-cart"}']).status, 0);
  const refused = story(p.wt, ["set", "1", "--stage", "checks"]);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /#1 stage follows from agent-started .+--force "<reason>"/);
  const forced = story(p.wt, ["set", "1", "--stage", "checks", "--force", "the PR is open"]);
  assert.equal(forced.status, 0, forced.stderr);
  const facts = fs.readFileSync(path.join(p.main, ".trickster", "facts.jsonl"), "utf8");
  assert.match(facts, /"kind":"forced".+"reason":"the PR is open"/);
  assert.match(story(p.wt, ["show", "1"]).stdout, /Checks/);
});

// ---------- the store and the CLI

test("store: the list lives in the main checkout's state folder from any worktree; a list written by a newer trickster is never written over", (t) => {
  const { openStore } = lib("store");
  const p = project(t);
  const fromWorktree = openStore(p.wt, { now: () => NOW });
  // git answers the long path (runneradmin) where the temp folder is an 8.3 short one (RUNNER~1): compare real paths
  const root = path.dirname(path.dirname(fromWorktree.file));
  assert.equal(fs.realpathSync.native(root), fs.realpathSync.native(p.main));
  assert.equal(path.relative(root, fromWorktree.file), path.join(".trickster", "stories.json"));
  fromWorktree.change((list) => lib("stories").addStory(list, { title: "one" }, { now: NOW }));
  assert.equal(openStore(p.main).read().items.length, 1);
  fs.writeFileSync(fromWorktree.file, JSON.stringify({ version: 99, next: 2, items: [] }));
  const refused = fromWorktree.change((list) => lib("stories").addStory(list, { title: "two" }, { now: NOW }));
  assert.match(refused.error, /newer trickster/);
  assert.equal(JSON.parse(fs.readFileSync(fromWorktree.file, "utf8")).version, 99);
});

test("CLI: add, list, show, step, task, tick, note, done; stories.json in the main checkout", (t) => {
  const p = project(t);
  const run = (...args) => { const done = story(p.wt, args); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stderr}`); return done.stdout; };
  run("clone", "a");
  assert.match(run("add", "Fix the login", "--details", "It fails on Safari", "--step", "find it", "--tag", "auth"), /Added #1: Fix the login/);
  run("add", "Write the README", "--needs", "which sections?");
  run("step", "1", "found it in the session code");
  run("step-done", "1", "1");
  run("task", "1", "add the regression test");
  run("tick", "1", "1", "--by", "builder");
  run("note", "1", "Keep the old cookie");
  const list = run("list");
  assert.match(list, /Needs you \(1\):[\s\S]*#2 .*Write the README.*needs you: which sections\?/);
  assert.match(list, /Next \(1\):[\s\S]*#1 .*\[Fix\] Fix the login.*1\/2.*tag: auth/);
  const shown = run("show", "1");
  assert.match(shown, /\[x\] 1\. find it/);
  assert.match(shown, /task \[x\] 1\. add the regression test \(builder\)/);
  assert.match(shown, /your note: Keep the old cookie/);
  assert.match(run("done", "1"), /Done #1/);
  assert.match(run("list"), /Done \(1\):[\s\S]*#1/);
  assert.match(run("pr-name", "2"), /^docs\/a-2-write-the-readme\na-2: Write the README$/m);
  assert.ok(fs.existsSync(path.join(p.main, ".trickster", "stories.json")));
  assert.equal(fs.existsSync(path.join(p.wt, ".trickster")), false, "nothing in the worktree");
  const bad = story(p.wt, ["set", "9", "--title", "x"]);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /No story #9/);
  assert.equal(story(p.wt, ["nope"]).status, 1);
});

test("CLI: a picture added from a file; the stage log printed; a merge of two stories", (t) => {
  const p = project(t);
  const run = (...args) => { const done = story(p.wt, args); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stderr}`); return done.stdout; };
  run("add", "First");
  run("add", "Second", "--step", "b");
  const picture = path.join(p.dir, "shot é.png");
  fs.writeFileSync(picture, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(8)]));
  run("picture", "1", picture);
  assert.match(run("show", "1"), /pictures: .+\.png/);
  run("set", "1", "--next");
  assert.match(run("log", "1"), /To do[\s\S]*Spec/);
  assert.match(run("merge", "2", "1"), /Merged #2 into #1/);
  assert.doesNotMatch(run("list"), /#2 /);
});

test("race: two processes adding a story at the same time both keep theirs, with unique ids", async (t) => {
  const p = project(t);
  const add = (title) => new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, "story", "add", title], { cwd: p.wt, windowsHide: true });
    child.on("close", resolve);
  });
  assert.deepEqual(await Promise.all([add("one"), add("two"), add("three")]), [0, 0, 0]);
  const list = JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", "stories.json"), "utf8"));
  assert.deepEqual(list.items.map((item) => item.id).sort(), [1, 2, 3]);
  assert.deepEqual(list.items.map((item) => item.title).sort(), ["one", "three", "two"]);
});

// ---------- the story-state hook

test("story-state hook: a branch made, a PR opened or merged reminds that the facts move the story; reads and quoted text say nothing", () => {
  const { stateChange } = require(path.join(ROOT, "scripts", "hooks", "story-state.js"));
  assert.equal(stateChange("git worktree add ../wt -b feature/a-1-x"), "a branch made");
  assert.equal(stateChange("gh pr create --title 'a-1: x'"), "a PR opened");
  assert.equal(stateChange("gh pr merge 12 --squash"), "a PR merged");
  assert.equal(stateChange("git status"), null);
  assert.equal(stateChange('echo "gh pr merge 12"'), null);
  assert.equal(stateChange('git commit -m "gh pr create later"'), null);
  assert.equal(stateChange("trickster story fact 1 shipped && gh pr create"), null, "a command that records the fact itself");
  const run = spawnSync(process.execPath, [CLI, "hook", "story-state"], { input: JSON.stringify({ tool_input: { command: "gh pr create" } }), encoding: "utf8", windowsHide: true });
  assert.equal(run.status, 0);
  assert.match(JSON.parse(run.stdout).hookSpecificOutput.additionalContext, /a PR opened.+trickster story fact/);
  const { hooks } = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8"));
  const post = hooks.PostToolUse.find((entry) => entry.matcher === "Bash|PowerShell").hooks.map((hook) => hook.command);
  assert.deepEqual(post, ['node "${CLAUDE_PLUGIN_ROOT}/hooks/pinned.js" story-state']);
});

// ---------- review fixes (phase 3 review, 24-11)

const FAKE_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
/** GitHub faked with these PRs: the env a CLI run or a tick takes */
function fakeGh(dir, prs) {
  const file = path.join(dir, "prs.json");
  fs.writeFileSync(file, JSON.stringify(prs));
  return { ...process.env, TRICKSTER_GH: FAKE_GH, FAKE_GH_FILE: file };
}
const mergedPr = (number, title, branch) => ({ number, state: "MERGED", title, headRefName: branch, baseRefName: "main", mergedAt: new Date().toISOString(), mergeCommit: { oid: "e".repeat(40) } });

test("review 1: the list deleted or set aside, a new story never reuses an id its facts already name", (t) => {
  const p = project(t);
  const run = (...args) => { const done = story(p.wt, args); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stderr}`); return done.stdout; };
  run("clone", "a");
  run("add", "First");
  run("add", "Second");
  fs.rmSync(path.join(p.main, ".trickster", "stories.json"));
  assert.match(run("add", "Third"), /Added #3: Third/);
  fs.writeFileSync(path.join(p.main, ".trickster", "stories.json"), "{ torn");
  const again = story(p.wt, ["add", "Fourth"]);
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /Added #4: Fourth/);
});

test("review 2: a torn last line of the facts log never swallows the next fact", (t) => {
  const { appendFact, readFacts } = lib("facts");
  const p = project(t);
  const file = path.join(p.main, ".trickster", "facts.jsonl");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '{"ts":"2026-11-24T10:00:00.000Z","story":"a-1","kind":"built","by":"t","data":{}}\n{"ts":"2026-11-24T10:00:01.000Z","sto');
  appendFact(file, { story: "a-1", kind: "approved", by: "t" }, NOW);
  const { facts, warnings } = readFacts(file);
  assert.deepEqual(facts.map((fact) => fact.kind), ["built", "approved"]);
  assert.equal(warnings.length, 1, "only the torn line is skipped");
});

test("review 3: a deleted or merged-away story leaves a fact; doctor --restore does not bring it back", (t) => {
  const p = project(t);
  const env = fakeGh(p.dir, []);
  const run = (...args) => { const done = spawnSync(process.execPath, [CLI, ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, env }); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stderr}`); return done.stdout; };
  run("story", "clone", "a");
  run("story", "add", "Keep");
  run("story", "add", "Delete me");
  run("story", "add", "Merge me");
  run("story", "delete", "2");
  run("story", "merge", "3", "1");
  const facts = fs.readFileSync(path.join(p.main, ".trickster", "facts.jsonl"), "utf8");
  assert.match(facts, /"story":"a-2","kind":"removed"/);
  assert.match(facts, /"story":"a-3","kind":"merged-into".+"into":"a-1"/);
  fs.rmSync(path.join(p.main, ".trickster", "stories.json"));
  run("doctor", "--restore");
  const list = JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", "stories.json"), "utf8"));
  assert.deepEqual(list.items.map((item) => item.id), [1]);
  assert.equal(list.next, 4);
});

test("review 4: a clone without its letter never takes another clone's PR (b-1) for its own story #1", (t) => {
  const { openStore } = lib("store");
  const { tick } = lib("watcher");
  const p = project(t);
  const store = openStore(p.wt, { now: () => NOW });
  store.change((list) => lib("stories").addStory(list, { title: "mine" }, { now: NOW }));
  const done = tick(store, { env: fakeGh(p.dir, [mergedPr(9, "b-1: Theirs", "fix/b-1-theirs")]) });
  assert.equal(done.status, 200, done.error);
  const list = store.read();
  assert.equal(byId(list, 1).stage, "todo");
  assert.deepEqual(list.foreign.map((one) => one.ref), ["b-1"]);
});

test("review 5: a tick whose save is refused keeps its last sync, so the next one tries again", (t) => {
  const { openStore } = lib("store");
  const { tick } = lib("watcher");
  const p = project(t);
  const real = openStore(p.wt, { now: () => NOW });
  real.setClone("b");
  const store = { ...real, change: () => ({ status: 423, error: "stories.json is locked by pid 1" }) };
  const done = tick(store, { env: fakeGh(p.dir, [mergedPr(9, "a-1: Theirs", "feature/a-1-theirs")]) });
  assert.equal(done.status, 423);
  assert.match(done.error, /locked/);
  assert.equal(fs.existsSync(path.join(real.dir, "sync.json")), false);
});

test("review 6, 7: an unreadable last sync bootstraps the newest page and writes a valid last sync", (t) => {
  const { openStore } = lib("store");
  const { tick } = lib("watcher");
  const p = project(t);
  const store = openStore(p.wt, { now: () => NOW });
  store.setClone("a");
  const sync = path.join(store.dir, "sync.json");
  fs.mkdirSync(store.dir, { recursive: true });
  fs.writeFileSync(sync, JSON.stringify({ lastSync: "not a date" }));
  const many = Array.from({ length: 200 }, (_, at) => ({ number: at + 1, state: "CLOSED", title: "x", headRefName: `chore/x${at}`, closedAt: new Date().toISOString() }));
  const done = tick(store, { env: fakeGh(p.dir, many) });
  assert.equal(done.status, 200, done.error);
  assert.equal(done.warning, undefined);
  assert.equal(JSON.parse(fs.readFileSync(sync, "utf8")).lastSync, new Date(NOW).toISOString());
  const calls = fs.readFileSync(path.join(p.dir, "prs.json.calls"), "utf8");
  assert.doesNotMatch(calls, /--search/, "an unreadable last sync asks for everything");
  const ok = tick(store, { env: fakeGh(p.dir, []) });
  assert.equal(ok.status, 200);
  assert.equal(JSON.parse(fs.readFileSync(sync, "utf8")).lastSync, new Date(NOW).toISOString());
});

// Unique closure times make the page boundaries independent of the fixture's input order.
const backlogPrs = (count) => Array.from({ length: count }, (_, i) => {
  const closedAt = new Date(NOW - (count - i) * 60000).toISOString();
  return { ...mergedPr(i + 1, "a-1: Backlog", "feature/a-1-backlog"), mergedAt: closedAt, closedAt };
});
const ghCalls = (env) => fs.readFileSync(`${env.FAKE_GH_FILE}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line));
const watcherPrs = (store) => lib("facts").readFacts(store.factsFile).facts.filter((fact) => fact.by === "watcher").map((fact) => fact.data.pr).sort((a, b) => a - b);

test("watcher backlog: first run with 450 closed PRs records only the newest 200 and writes lastSync", (t) => {
  const p = project(t);
  const store = lib("store").openStore(p.wt, { now: () => NOW });
  store.setClone("b");
  const env = fakeGh(p.dir, backlogPrs(450));
  const done = lib("watcher").tick(store, { env });
  assert.equal(done.status, 200, done.error);
  assert.equal(done.recorded, 200);
  assert.deepEqual(watcherPrs(store), Array.from({ length: 200 }, (_, i) => i + 251));
  assert.equal(done.warning, undefined);
  assert.equal(JSON.parse(fs.readFileSync(path.join(store.dir, "sync.json"), "utf8")).lastSync, new Date(NOW).toISOString());
  assert.equal(ghCalls(env).length, 1, "bootstrap intentionally reads one page");
});

test("watcher backlog: 450 PRs since lastSync are all recorded once, then lastSync advances", (t) => {
  const p = project(t);
  const store = lib("store").openStore(p.wt, { now: () => NOW });
  store.setClone("b");
  const sync = path.join(store.dir, "sync.json");
  fs.writeFileSync(sync, JSON.stringify({ lastSync: new Date(NOW - 8 * 86400000).toISOString(), keep: "metadata" }));
  const prs = backlogPrs(450);
  const tooOld = { ...prs[0], number: 999, closedAt: "2026-10-01T00:00:00.000Z" };
  const env = fakeGh(p.dir, [...prs, tooOld]);
  const done = lib("watcher").tick(store, { env });
  assert.equal(done.status, 200, done.error);
  assert.equal(done.warning, undefined);
  assert.equal(done.recorded, 450);
  assert.deepEqual(watcherPrs(store), prs.map((pr) => pr.number));
  assert.deepEqual(JSON.parse(fs.readFileSync(sync, "utf8")), { lastSync: new Date(NOW).toISOString(), keep: "metadata" });
  assert.ok(ghCalls(env).length >= 3, "reads beyond the newest 200");
  assert.ok(ghCalls(env).every((args) => args[args.indexOf("--json") + 1].split(",").includes("closedAt")), "closure times are requested from GitHub");
  const again = lib("watcher").tick(store, { env });
  assert.equal(again.status, 200, again.error);
  assert.equal(again.recorded, 0);
  assert.deepEqual(watcherPrs(store), prs.map((pr) => pr.number));
});

test("watcher backlog: a capped walk resumes older pages next tick and does not skip new arrivals", (t) => {
  const p = project(t);
  let now = NOW;
  const store = lib("store").openStore(p.wt, { now: () => now });
  store.setClone("b");
  const sync = path.join(store.dir, "sync.json");
  const lastSync = new Date(NOW - 8 * 86400000).toISOString();
  fs.writeFileSync(sync, JSON.stringify({ lastSync }));
  const prs = backlogPrs(4050);
  const env = fakeGh(p.dir, prs);
  const first = lib("watcher").tick(store, { env });
  assert.equal(first.status, 200, first.error);
  assert.ok(first.warning, "the walk is bounded");
  assert.ok(ghCalls(env).length <= 20, "at most 20 pages in a tick");
  assert.ok(first.recorded > 0 && first.recorded < prs.length);
  assert.equal(JSON.parse(fs.readFileSync(sync, "utf8")).lastSync, lastSync, "the oldest gap is still unread");
  now += 2 * 86400000;
  const arrival = { ...backlogPrs(1)[0], number: 4051, closedAt: new Date(NOW + 60000).toISOString(), mergedAt: new Date(NOW + 60000).toISOString() };
  fs.writeFileSync(env.FAKE_GH_FILE, JSON.stringify([...prs, arrival]));
  const second = lib("watcher").tick(store, { env });
  assert.equal(second.status, 200, second.error);
  assert.equal(second.warning, undefined, "the next tick reaches the oldest gap");
  assert.deepEqual(watcherPrs(store).filter((pr) => pr !== arrival.number), prs.map((pr) => pr.number));
  const third = lib("watcher").tick(store, { env });
  assert.equal(third.status, 200, third.error);
  assert.deepEqual(watcherPrs(store), [...prs.map((pr) => pr.number), arrival.number]);
  assert.equal(JSON.parse(fs.readFileSync(sync, "utf8")).lastSync, new Date(now).toISOString());
});

test("watcher backlog: 450 PRs sharing a closure timestamp are recorded once across overlapping pages", (t) => {
  const p = project(t);
  const store = lib("store").openStore(p.wt, { now: () => NOW });
  store.setClone("b");
  const sync = path.join(store.dir, "sync.json");
  fs.writeFileSync(sync, JSON.stringify({ lastSync: new Date(NOW - 8 * 86400000).toISOString() }));
  const closedAt = new Date(NOW - 60000).toISOString();
  const prs = backlogPrs(450).map((pr) => ({ ...pr, closedAt }));
  const env = fakeGh(p.dir, prs);
  const done = lib("watcher").tick(store, { env });
  assert.equal(done.status, 200, done.error);
  assert.equal(done.warning, undefined);
  assert.equal(done.recorded, 450);
  assert.deepEqual(watcherPrs(store), prs.map((pr) => pr.number));
  assert.equal(JSON.parse(fs.readFileSync(sync, "utf8")).lastSync, new Date(NOW).toISOString());
});

for (const method of ["record", "change", "reconcile"]) {
  test(`watcher backlog: a refused ${method} leaves lastSync untouched and retries without duplicate facts`, (t) => {
    const p = project(t);
    const store = lib("store").openStore(p.wt, { now: () => NOW });
    store.setClone("b");
    const sync = path.join(store.dir, "sync.json");
    const before = JSON.stringify({ lastSync: new Date(NOW - 8 * 86400000).toISOString() });
    fs.writeFileSync(sync, before);
    const prs = backlogPrs(450);
    const env = fakeGh(p.dir, prs);
    let calls = 0;
    const refused = { ...store, [method]: (...args) => ++calls === (method === "record" ? 201 : 1) ? { status: 423, error: "refused test write" } : store[method](...args) };
    const done = lib("watcher").tick(refused, { env });
    assert.equal(done.status, 423);
    assert.match(done.error, /refused test write/);
    assert.equal(fs.readFileSync(sync, "utf8"), before);
    const retry = lib("watcher").tick(store, { env });
    assert.equal(retry.status, 200, retry.error);
    assert.deepEqual(watcherPrs(store), prs.map((pr) => pr.number));
    assert.equal(JSON.parse(fs.readFileSync(sync, "utf8")).lastSync, new Date(NOW).toISOString());
  });
}

test("review 8: a forced fact names a real stage, a PR number and an agent", (t) => {
  const { openStore } = lib("store");
  const p = project(t);
  const store = openStore(p.wt, { now: () => NOW });
  store.change((list) => lib("stories").addStory(list, { title: "x" }, { now: NOW }));
  const forced = (fields) => store.record({ story: "1", kind: "forced", data: { fields, reason: "test" } });
  assert.match(forced({ stage: "shipping" }).error, /stage is one of/);
  assert.match(forced({ pr: "abc" }).error, /PR is its number/);
  assert.match(forced({ color: "red" }).error, /stage, agent or pr/);
  assert.equal(forced({ stage: "merge", pr: 12, agent: "builder" }).status, 200);
  assert.equal(byId(store.read(), 1).stage, "merge");
});

test("review 10: a bad config is one line and exit 1, never a stack", (t) => {
  const p = project(t, { config: JSON.stringify({ version: 1, trickster: "0.1.0", nope: 1 }) });
  const run = story(p.main, ["list"]);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /nope: unknown key/);
  assert.doesNotMatch(run.stderr, /\n\s+at /);
});

test("review 11: an echo in front never hides a chained PR merge", () => {
  const { stateChange } = require(path.join(ROOT, "scripts", "hooks", "story-state.js"));
  assert.equal(stateChange("echo merging && gh pr merge 12"), "a PR merged");
  assert.equal(stateChange("echo hi; git worktree add ../w"), "a branch made");
  assert.equal(stateChange("echo gh pr merge 12"), null);
});
