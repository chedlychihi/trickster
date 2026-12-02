// Existing regression cases, loaded by test/phase3-stories.test.js.
const { test, assert, fs, path, spawn, spawnSync, ROOT, project, lib, CLI, story, NOW, at, listOf, byId, ok, DAY, FAKE_GH, fakeGh, mergedPr, backlogPrs, ghCalls, watcherPrs } = require("./legacy-phase3-shared");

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
  // the stage is derived since #438 (the branch ahead, the PR open in the view); the word the story shows follows the facts
  const view = { prs: { 9: { state: "OPEN" } }, branches: { "feature/a-1-cart": { ahead: 1 } } };
  const shown = (item) => lib("history").displayOf(lib("stages").stageOf(item, view), facts);
  for (const [one, stage, agent] of steps) {
    facts.push(one);
    list = applyFacts(list, facts, { now: NOW, clone: "a", view }).list;
    assert.deepEqual([shown(byId(list, 1)), byId(list, 1).agent], [stage, agent], one.kind);
  }
  assert.equal(byId(list, 1).link.pr, 9);
  assert.equal(byId(list, 1).link.branch, "feature/a-1-cart");
  assert.equal(byId(list, 1).resolution.merged, true);
  const again = applyFacts(list, facts, { now: at(5), clone: "a" });
  assert.equal(again.changes.length, 0);
  assert.equal(again.list, list, "facts already seen: the same list");
});

test("facts: hold and unhold, a forced field, another clone's fact left alone", () => {
  const { applyFacts } = lib("sync");
  const fact = (kind, data = {}, story = "a-1") => ({ ts: new Date(NOW).toISOString(), story, kind, by: "t", data });
  let list = listOf({ title: "cart" });
  list = applyFacts(list, [fact("hold"), fact("built")], { now: NOW, clone: "a" }).list;
  const { stageOf } = lib("stages");
  assert.equal(stageOf(byId(list, 1)), "hold", "a working fact never takes a story off hold");
  list = applyFacts(list, [fact("hold"), fact("built"), fact("unhold"), fact("forced", { fields: { agent: "builder" }, reason: "it is at work" })], { now: NOW, clone: "a" }).list;
  assert.deepEqual([stageOf(byId(list, 1)), byId(list, 1).agent], ["todo", "builder"], "off hold; a forced field is set (the stage is never forced since #438)");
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
  assert.deepEqual([item.stage, item.agent], ["todo", "builder"], "the stage is derived: no branch ahead in the view yet");
});

test("a typed stage is gone; an agent typed with --force is set and a forced fact recorded", (t) => {
  const p = project(t);
  assert.equal(story(p.wt, ["clone", "a"]).status, 0);
  assert.equal(story(p.wt, ["add", "Add the cart"]).status, 0);
  assert.equal(story(p.wt, ["fact", "1", "agent-started", "--force", "test setup: no tool wrote it", "--data", '{"role":"builder","branch":"feature/a-1-add-the-cart"}']).status, 0);
  const gone = story(p.wt, ["set", "1", "--stage", "checks"]);
  assert.equal(gone.status, 1);
  assert.match(gone.stderr, /--stage is removed: a stage follows the branch and the PR/, "a typed stage is gone since #438");
  const forced = story(p.wt, ["set", "1", "--agent", "tester", "--force", "it is at work"]);
  assert.equal(forced.status, 0, forced.stderr);
  const facts = fs.readFileSync(path.join(p.main, ".trickster", "facts.jsonl"), "utf8");
  assert.match(facts, /"kind":"forced".+"reason":"it is at work"/);
  assert.match(story(p.wt, ["show", "1"]).stdout, /tester/);
});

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
  assert.match(run("add", "Fix the login", "--details", "It fails on Safari", "--step", "find it", "--done-when", "it works", "--tag", "auth"), /Added #1: Fix the login/);
  run("add", "Write the README", "--needs", "which sections?");
  run("step", "add", "1", "task", "found it in the session code", "--serves", "1");
  run("step-done", "1", "1");
  run("step", "add", "1", "task", "add the regression test", "--serves", "1");
  run("tick", "1", "3", "--by", "builder"); // task is an alias of step now: the to-do is step 3 (story management, spec "Steps")
  run("note", "1", "Keep the old cookie");
  const list = run("list");
  assert.match(list, /Needs you \(1\):[\s\S]*#2 .*Write the README.*needs you: which sections\?/);
  assert.match(list, /Next \(1\):[\s\S]*#1 .*\[Fix\] Fix the login.*2\/3.*tag: auth/);
  const shown = run("show", "1");
  assert.match(shown, /\[x\] 1\. find it/);
  assert.match(shown, /^ +\[x\] 3\. add the regression test \(builder\)/m);
  assert.match(shown, /your note: Keep the old cookie/);
  run("step-done", "1", "2");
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
  run("add", "First", "--done-when", "x");
  run("add", "Second", "--step", "b", "--done-when", "it works");
  const picture = path.join(p.dir, "shot é.png");
  fs.writeFileSync(picture, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(8)]));
  run("picture", "1", picture);
  assert.match(run("show", "1"), /pictures: .+\.png/);
  assert.match(run("log", "1"), /To do/); // no stage log since #438: the log shows the stages the facts took the story through
  assert.match(run("merge", "2", "1"), /Merged #2 into #1/);
  assert.doesNotMatch(run("list"), /#2 /);
});

test("race: two processes adding a story at the same time both keep theirs, with unique ids", async (t) => {
  const p = project(t);
  const add = (title) => new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, "story", "add", title], { cwd: p.wt, windowsHide: true });
    t.after(() => child.kill());
    child.on("close", resolve);
  });
  assert.deepEqual(await Promise.all([add("one"), add("two"), add("three")]), [0, 0, 0]);
  const list = JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", "stories.json"), "utf8"));
  assert.deepEqual(list.items.map((item) => item.id).sort(), [1, 2, 3]);
  assert.deepEqual(list.items.map((item) => item.title).sort(), ["one", "three", "two"]);
});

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

test("decisions: one per source; a file changed twice in 30 days is a flip-flop; a PR body gets its earlier decisions once, rule files only", () => {
  const { addDecision, history, prBody } = lib("memory");
  let decisions = [];
  const add = (fields, now = NOW) => { const done = addDecision(decisions, fields, { now, by: "you" }); assert.ok(done.decision, done.error); decisions = done.decisions; return done.decision; };
  const first = add({ what: "Stories never expire", why: "the retro reads them", paths: ["docs/rules/team-playbook.md"], source: "pick:1" });
  add({ what: "Stories never expire", paths: ["docs/rules/team-playbook.md"], source: "pick:1" });
  assert.equal(decisions.length, 1, "the same source is recorded once");
  const second = add({ what: "Stories expire after a year", paths: ["docs/rules/team-playbook.md"], pr: 12 }, at(60));
  assert.equal(second.replaces, first.id);
  assert.match(addDecision(decisions, { what: " " }, { now: NOW }).error, /what changed/);
  const found = history(decisions, ["docs/rules/team-playbook.md"], at(90));
  assert.equal(found.flipFlop, true);
  assert.match(found.warning, /changed 2 times since 2026-11-24: docs\/rules\/team-playbook\.md/);
  assert.equal(history(decisions, ["docs/rules/team-playbook.md"], NOW + 40 * DAY).flipFlop, false, "older than 30 days: no flip-flop");
  const body = prBody("## What\nA change\n", decisions, ["docs/rules/team-playbook.md"], at(90));
  assert.match(body, /## Earlier decisions on this\n[\s\S]*- 2026-11-24: Stories never expire \(user pick\); why: the retro reads them/);
  assert.equal(prBody(body, decisions, ["docs/rules/team-playbook.md"], at(90)), body, "added once");
  assert.equal(prBody("## What\n", decisions, ["src/cart.js"], at(90)), "## What\n", "not a rule file");
});

test("rounds: a review's findings with P0-P3 and evidence; outcomes fixed (its PR) or dropped (why); the last round of an area comes back; picks become decisions", () => {
  const { addRound, previousRound, setOutcome } = lib("memory");
  const memory = { rounds: [], decisions: [] };
  assert.match(addRound(memory, { area: "cart", kind: "review", findings: [{ priority: "P5", evidence: "x" }] }, { now: NOW }).error, /P0-P3 and evidence/);
  assert.match(addRound(memory, { area: "cart", kind: "party", findings: [] }, { now: NOW }).error, /area and kind/);
  const done = addRound(memory, { area: "cart", kind: "review", picks: ["Keep the totals on the server"],
    findings: [{ priority: "P1", evidence: "src/cart.js:12 rounds twice", location: "src/cart.js:12" }, { priority: "P3", evidence: "slow", outcome: { status: "dropped", why: "fast enough" } }] }, { now: NOW });
  assert.ok(done.round, done.error);
  assert.deepEqual(done.round.counts, { fixed: 0, open: 1, dropped: 1 });
  assert.deepEqual(done.memory.decisions.map((one) => [one.what, one.paths]), [["Keep the totals on the server", ["src/cart.js"]]]);
  assert.match(setOutcome(done.memory, done.round.id, "F1", { status: "fixed" }).error, /needs its PR/);
  const fixed = setOutcome(done.memory, done.round.id, "F1", { status: "fixed", pr: 14 });
  assert.deepEqual(fixed.round.counts, { fixed: 1, open: 0, dropped: 1 });
  const last = previousRound(fixed.memory, "cart");
  assert.deepEqual([last.round.id, last.fixed.length, last.dropped.length, last.open.length], [done.round.id, 1, 1, 0]);
  assert.equal(previousRound(fixed.memory, "docs").round, null);
});

test("estimates: the defaults by size and kind until 5 stories of a kind have the phase's facts; a plan takes what fits, the rest next time", () => {
  const { storyEstimate, plan, phaseSamples } = lib("estimates");
  const item = { id: 1, title: "Cart", kind: "fix", size: "S", stage: "todo" };
  const base = storyEstimate(item, { facts: [], now: NOW });
  assert.deepEqual(base.phases.map((phase) => [phase.phase, phase.minutes]), [["tests", 5], ["build", 10], ["review", 5], ["fixes", 2], ["checks", 10], ["ship wait", 5], ["merge", 1]]);
  assert.equal(base.total, 38);
  assert.equal(base.few, true);
  assert.equal(storyEstimate({ ...item, kind: "feature" }, { facts: [], now: NOW }).phases[1].minutes, 15, "a feature's build x1.5");
  const facts = [];
  for (let id = 2; id <= 6; id += 1) facts.push({ ts: new Date(at(0)).toISOString(), story: `a-${id}`, kind: "agent-started", data: { role: "builder" } }, { ts: new Date(at(40)).toISOString(), story: `a-${id}`, kind: "built", data: {} });
  const kinds = (id) => (id >= 2 ? "fix" : null);
  assert.equal(phaseSamples(facts, { clone: "a" }).filter((one) => one.phase === "build").length, 5);
  const measured = storyEstimate(item, { facts, now: NOW, clone: "a", kindOf: kinds });
  assert.equal(measured.phases.find((phase) => phase.phase === "build").minutes, 40);
  const planned = plan([item, { ...item, id: 7, title: "Big", size: "L", kind: "feature" }], 45, { facts: [], now: NOW });
  assert.deepEqual(planned.entries.map((entry) => entry.id), [1]);
  assert.match(planned.text, /#1 Cart: tests 5, build 10, .+= 38 min \(38-38, n=0\) \(few runs\), ends \d\d:\d\d/);
  assert.match(planned.text, /Next time: #7/);
});

test("the story check: a running check's story by its branch, its PR, or the ref in its branch; a Done story is none", () => {
  const { storyFor } = lib("check-story");
  const list = listOf({ title: "a", branch: "feature/a-1-a" }, { title: "b", pr: 22 }, { title: "c", branch: "fix/a-3-c" });
  assert.equal(storyFor(list.items, { branch: "feature/a-1-a" }).id, 1);
  assert.equal(storyFor(list.items, { pr: 22 }).id, 2);
  assert.equal(storyFor(list.items, { branch: "fix/a-3-c-second-try" }, "a").id, 3, "the ref in the branch name");
  assert.equal(storyFor(list.items, { branch: "main" }), null);
  const done = { ...list, items: list.items.map((item) => ({ ...item, stage: "done" })) };
  assert.equal(storyFor(done.items, { branch: "feature/a-1-a" }), null);
});

