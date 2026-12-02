// Existing regression cases, loaded by test/phase3-stories.test.js.
const { test, assert, fs, path, spawn, spawnSync, ROOT, project, lib, CLI, story, NOW, at, listOf, byId, ok, DAY, FAKE_GH, fakeGh, mergedPr, backlogPrs, ghCalls, watcherPrs } = require("./legacy-phase3-shared");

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
  // the stage is derived since #438 (the store adds it on every read): the items carry the derived stage the groups read
  const plain = listOf({ title: "a" }, { title: "b", needs: "pick one", agent: "builder" }, { title: "c", agent: "builder" },
    { title: "d", agent: "builder" }, { title: "e" }, { title: "f" });
  const derived = { 3: "hold", 5: "merge" };
  const list = { ...plain, items: plain.items.map((item) => ({ ...item, stage: derived[item.id] || "todo" })) };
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

test("add: ids count up, the kind is guessed, steps numbered; a title over 120 characters or a bad stage is refused", () => {
  const { addStory, emptyList } = lib("stories");
  const list = listOf({ title: "Fix the login", doneWhen: ["it works"], steps: ["one", "two"] }, { title: "Docs page", details: "long text" });
  assert.deepEqual(list.items.map((item) => [item.id, item.kind, item.stage]), [[1, "fix", "todo"], [2, "docs", "todo"]]);
  assert.equal(list.next, 3);
  assert.deepEqual(byId(list, 1).steps.map((step) => [step.id, step.text, step.done]), [[1, "one", false], [2, "two", false]]);
  assert.equal(byId(list, 2).stageLog, undefined, "no stage log: the history is derived from the facts");
  assert.match(addStory(emptyList(), { title: "x".repeat(121) }, { now: NOW }).error, /120 characters/);
  assert.match(addStory(emptyList(), { title: "x", stage: "done" }, { now: NOW }).error, /A new story is in the Inbox or To do/);
  assert.match(addStory(emptyList(), { title: "x", kind: "epic" }, { now: NOW }).error, /A kind is one of/);
});

test("set: Done clears its agent and needs; --next and the stage log are gone; a change since the page read it is refused", () => {
  const { setStory } = lib("stories");
  let list = listOf({ title: "Add the cart", agent: "builder", needs: "which color?", doneWhen: ["x"] });
  list = ok(setStory(list, 1, { stage: "done" }, { by: "you", now: at(2) }));
  const done = byId(list, 1);
  assert.deepEqual([done.stage, done.agent, done.needs, done.resolution.kind, done.resolution.by], ["done", null, null, "done", "you"]);
  assert.equal(done.stageLog, undefined, "no stage log: the history is derived from the facts");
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
  let list = listOf({ title: "a" }, { title: "b" }, { title: "c" }, { title: "d", agent: "builder" }); // d is in the working group (the stage is derived, #438)
  list = ok(moveStory(list, 3, 1, { now: at(1) }));
  const { statesOf } = lib("stages");
  assert.deepEqual(statesOf(list.items).find((state) => state.id === "next").items.map((item) => item.id), [3, 1, 2]);
  assert.equal(moveStory(list, 1, 4, { now: at(2) }).status, 400);
});

test("links: a sub-story one level only, planned stories uncapped (#313 part 5: the caps count work in flight); a plain main story follows its sub-stories", () => {
  const { checkParent, groupStage } = lib("links");
  const list = listOf({ title: "main" }, { title: "s1", parent: 1 }, { title: "s2", parent: 1 }, { title: "s3", parent: 1 }, { title: "s4", parent: 1 }, { title: "s5", parent: 1 }, { title: "s6" });
  assert.equal(checkParent(list.items, 7, 1).ok, true, "5 planned: a sixth fits, no cap on planned stories");
  assert.match(checkParent(list.items, 1, 2).error, /one level/);
  assert.match(checkParent(list.items, 7, 7).error, /own main story/);
  assert.equal(groupStage([{ stage: "done" }, { stage: "done" }]), "done");
  assert.equal(groupStage([{ stage: "building" }, { stage: "merge" }, { stage: "done" }]), "building");
  assert.equal(groupStage([]), null);
});

test("waits: a story waiting for another is ready once that one is Done; a story can't wait for itself", () => {
  const { setStory } = lib("stories");
  const { parseAfter } = lib("links");
  let list = listOf({ title: "first" }, { title: "second" });
  list = ok(setStory(list, 2, { after: ["1"] }, { now: at(1) }));
  const { readyAtOf } = lib("history"); // readyAt is derived since #438 (the store adds it on every read)
  assert.ok(!readyAtOf(byId(list, 2)), "not ready while #1 is open");
  list = ok(setStory(list, 1, { stage: "done" }, { by: "you", now: at(2) }));
  assert.equal(readyAtOf(byId(list, 2)), new Date(at(2)).toISOString());
  assert.match(parseAfter(list, 2, ["2"]).error, /itself/);
  assert.match(parseAfter(list, 2, ["9"]).error, /No story #9/);
  assert.deepEqual(parseAfter(list, 2, ["PR #12"]).after, [{ pr: 12 }]);
});

test("links: one story keeps one PR; only a closed unmerged PR releases the link", () => {
  const { samePr } = lib("links");
  const item = { id: 1, link: { pr: 5, branch: "feature/one" } };
  assert.equal(samePr(item, 5), null);
  assert.match(samePr(item, 6), /one story, one PR/);
  assert.match(samePr(item, { branch: "feature/two" }), /one story, one PR/);
  assert.equal(samePr(item, 6, { prs: { 5: { state: "CLOSED" } } }), null);
  assert.match(samePr(item, 6, { prs: { 5: { state: "MERGED" } } }), /one story, one PR/);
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
  assert.deepEqual([answered.steps.length, answered.log.at(-1).kind, answered.log.at(-1).text], [0, "note", "Your note → made it blue"], "the answer goes to the log (story management PR 2)");
  assert.equal(answered.changedByYou, undefined);
});

test("merge stories: every step, link and wait of <from> carried into <to>, <from> gone, the rest kept in mergedFrom", () => {
  const { mergeStories } = lib("extras");
  const { setStory } = lib("stories");
  let list = listOf({ title: "into", doneWhen: ["it works"], steps: ["a"] }, { title: "from", doneWhen: ["it works"], steps: ["b"], pr: 12, details: "more" }, { title: "waits" });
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

test("rules: Done with an open sub-story or task refused; a sub-story open under a Done main refused; a typed Building is gone", () => {
  const { setStory, addStory } = lib("stories");
  const { addTask } = lib("extras");
  let list = listOf({ title: "main" }, { title: "sub", parent: 1 });
  assert.match(setStory(list, 1, { stage: "done" }, { by: "you", now: NOW }).error, /sub-story still open/);
  list = ok(setStory(list, 2, { stage: "done" }, { by: "you", now: NOW }));
  list = ok(setStory(list, 1, { stage: "done" }, { by: "you", now: NOW }));
  assert.match(setStory(list, 2, { stage: "todo" }, { now: NOW }).error, /under Done/);
  assert.match(addStory(list, { title: "late", parent: 1 }, { now: NOW }).error, /under Done/);
  let tasks = listOf({ title: "t", doneWhen: ["x"] });
  tasks = { ...tasks, items: [addTask(byId(tasks, 1), "left", NOW).item] };
  assert.match(setStory(tasks, 1, { stage: "done" }, { by: "you", now: NOW }).error, /sub-task still open/);
  assert.match(setStory(tasks, 1, { stage: "building" }, { now: NOW }).error, /A stage is one of/, "Building follows the branch and the PR: it is never typed");
});

