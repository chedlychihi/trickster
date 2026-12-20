// Story #931 (docs/specs/checked-waits.md, Test plan journey checked-waits, points 4, 7, 8, 9). The interface these tests assume is
// written at the top of checked-waits.test.js. More assumed here: the question text names the cause (`#1 was dropped`,
// `PR 77 was closed`, `#1 is gone`); `story orchestrate` ends its session-start text with the waits it asks, `#870 is done since 12-12`
// for a wait whose reason names a done story; `work.profiles.<name>.waitDays` is the knob; Away is git config trickster.mode=away.
// A circle of duplicates is a unit test (test/unit/checked-waits.test.js): the CLI refuses to make one.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { waitsProject, DAY0, plus } = require("../helpers/checked-waits");
const { parallel } = require("../helpers/parallel-builds");

const asked = (text) => /Needs you:[^\n]*\b1 wait\b/.test(text);

for (const [name, cause, make] of [
  ["dropped as won't do", /Story 1 é \(#1\) was dropped/, (p) => p.finish(plus(DAY0, 1), 1, "wont-do")],
  ["closed without a merge", /PR 77 was closed/, (p) => p.view({ 77: { state: "CLOSED", branch: "feature/x" } })],
  ["deleted", /#1 is gone/, (p) => p.okAt(plus(DAY0, 1), "delete", "1")],
]) {
  test(`an awaited story or pull request ${name}: the hold stays and the owner is asked at once with the cause`, { timeout: 120000 }, (t) => {
    const p = waitsProject(t);
    p.okAt(DAY0, "hold", "2", "needs it", "--after", cause.source.includes("PR") ? "PR 77" : "1");
    make(p);
    assert.ok(p.heldAt(plus(DAY0, 1), 2), "no end");
    const text = p.asks(plus(DAY0, 1));
    assert.ok(asked(text), text);
    assert.match(text, cause);
  });
}

test("an awaited story closed as a duplicate is followed: the hold ends when the story that took over is done", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  p.okAt(DAY0, "hold", "3", "needs the first", "--after", "1");
  p.finish(plus(DAY0, 1), 1, "duplicate", "--to", "2");
  assert.ok(p.heldAt(plus(DAY0, 1), 3));
  assert.ok(!asked(p.asks(plus(DAY0, 1))), "no question: the wait follows");
  p.finish(plus(DAY0, 2), 2);
  assert.equal(p.heldAt(plus(DAY0, 2), 3), false);
});

test("a checked hold that stood 28 days with no end is asked; a date 60 days ahead is not asked before its date", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  p.okAt(DAY0, "hold", "2", "needs the first", "--after", "1");
  p.okAt(DAY0, "hold", "3", "after the quarter", "--until", plus(DAY0, 60));
  assert.ok(!asked(p.asks(plus(DAY0, 27))), "day 27");
  const text = p.asks(plus(DAY0, 28));
  assert.ok(asked(text), text);
  assert.match(text, /needs the first/);
  assert.doesNotMatch(text, /after the quarter/);
});

test("waitDays 0 asks nothing and a checked hold still ends", { timeout: 120000 }, (t) => {
  const p = waitsProject(t, 3, { work: { default: "normal", profiles: { normal: { waitDays: 0 } } } });
  p.okAt(DAY0, "hold", "2", "two weeks of real use");
  p.okAt(DAY0, "hold", "3", "needs the first", "--after", "1");
  p.finish(plus(DAY0, 1), 1);
  assert.equal(p.heldAt(plus(DAY0, 100), 3), false);
  assert.ok(!asked(p.asks(plus(DAY0, 100))));
});

test("in Away a checked hold ends by itself and the question waits for the return", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  p.okAt(DAY0, "hold", "2", "two weeks of real use");
  p.okAt(DAY0, "hold", "3", "needs the first", "--after", "1");
  p.finish(plus(DAY0, 8), 1); // story resolve only proposes in Away: done first, then Away
  p.git("config", "trickster.mode", "away");
  assert.equal(p.heldAt(plus(DAY0, 8), 3), false, "the checked hold ended");
  assert.ok(p.heldAt(plus(DAY0, 8), 2), "the words-only hold stays");
  assert.ok(!asked(p.asks(plus(DAY0, 8))), "no question in Away");
  p.git("config", "--unset", "trickster.mode");
  assert.ok(asked(p.asks(plus(DAY0, 8))), "asked on the return");
});

test("holds from before, with no stored day, are asked in one round at the first session start, a done story's first", { timeout: 120000 }, (t) => {
  const p = waitsProject(t, 3);
  p.okAt("2026-12-12", "hold", "2", "words one");
  p.okAt("2026-12-12", "hold", "3", "waits for #1", "--words");
  p.finish("2026-12-12", 1); // a done story: its wait is now word-only and its reason names it
  const file = path.join(p.state, "stories.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const item of list.items) if (item.hold) item.hold = { reason: item.hold.reason }; // the hold of an older trickster
  fs.writeFileSync(file, JSON.stringify(list, null, 2));
  p.okAt(DAY0, "restore", "--seen"); // the edit is an outside change: accepted, so the session start reads the list
  const text = p.asks(DAY0);
  assert.match(text, /Needs you:[^\n]*\b2 waits\b/);
  assert.match(text, /[^\n]*\(#1\) is done since 12-12/);
  assert.ok(text.indexOf("waits for #1") < text.indexOf("words one"), "the done story's wait first");
});

test("the hold fact carries the ends, so a list rebuilt from its facts frees the story again", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  p.okAt(DAY0, "hold", "2", "needs the first", "--after", "1", "--until", plus(DAY0, 5));
  const fact = p.facts().findLast((one) => /hold/.test(one.kind));
  assert.ok(fact, "a hold fact");
  assert.match(JSON.stringify(fact.data), /"until":"2026-12-18"/);
  assert.match(JSON.stringify(fact.data), /"id":1|"after":\[1\]/);
});

// Point 7: the claim of a freed story's old branch (value 5), through the parallel-builds fixture (fake gh, bare remote)
const SPEC_AND_TESTS = { "docs/specs/b.md": "spec\n", "test/b.test.js": "test\n" };
function freed(t, { changed, pr }) {
  const p = parallel(t);
  p.story({ files: ["src/b.js"], branch: "feature/a-1-old", changed, ...(pr ? { pr: { state: "OPEN" } } : {}) });
  p.story({ title: "The awaited é" });
  p.story();
  p.story();
  const hold = p.run("story", ["hold", "1", "needs the second", "--after", "2"]);
  assert.equal(hold.status, 0, p.say(hold));
  const done = p.run("story", ["resolve", "2", "done", "--no-pr", "--reason", "settled"]);
  assert.equal(done.status, 0, p.say(done));
  assert.notEqual(p.store.read().items.find((item) => item.id === 1).stage, "hold", "#1 came free by itself"); // else every claim below proves nothing
  return p;
}

test("a story freed with an old branch of spec and tests only does not block another card on its files; its own saved card claims again", { timeout: 120000 }, (t) => {
  const p = freed(t, { changed: SPEC_AND_TESTS });
  const other = p.save(3, "src/b.js");
  assert.equal(other.status, 0, p.say(other));
  const own = p.save(1, "src/c.js"); // its own card saved: the mark goes, the branch claims again
  assert.equal(own.status, 0, p.say(own));
  const blocked = p.save(4, "src/c.js");
  assert.equal(blocked.status, 1, p.say(blocked));
  assert.match(blocked.stderr, /refused: [^\n]*\(#1\) declares src\/c\.js/);
});

test("a story freed with code on its branch claims at once", { timeout: 120000 }, (t) => {
  const p = freed(t, { changed: { ...SPEC_AND_TESTS, "src/b.js": "code\n" } });
  const run = p.save(3, "src/b.js");
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /refused: [^\n]*\(#1\) declares src\/b\.js/);
});

test("a story freed with an open pull request claims at once", { timeout: 120000 }, (t) => {
  const p = freed(t, { changed: SPEC_AND_TESTS, pr: true });
  const run = p.save(3, "src/b.js");
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /refused: [^\n]*\(#1\) declares src\/b\.js/);
});

test("a story freed with an old branch of spec and tests claims at once when GitHub cannot be read", { timeout: 120000 }, (t) => {
  const p = freed(t, { changed: SPEC_AND_TESTS });
  p.env.FAKE_GH_DOWN = "1"; // the fake gh fails: pull requests unread, not none
  const run = p.save(3, "src/b.js");
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /refused: [^\n]*\(#1\) declares src\/b\.js/);
});

test("hook: fact-guard refuses a subagent's story hold --still-true in any flag order; a plain hold and the main conversation pass", { timeout: 120000 }, (t) => {
  const { spawnSync } = require("node:child_process");
  const p = waitsProject(t);
  const guard = path.join(__dirname, "..", "..", "scripts", "hooks", "fact-guard.js");
  const run = (command, agent = true) => spawnSync(process.execPath, [guard], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...(agent ? { agent_id: "a1", agent_type: "builder" } : {}) }),
    cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 100000, env: { ...process.env, TRICKSTER_AGENT: "" } });
  for (const command of ["trickster story hold 1 --still-true", "trickster story hold 1 --still-true --by you"]) assert.equal(run(command).status, 2, command);
  assert.equal(run('trickster story hold 1 "waits for the release" --words').status, 0, "a subagent may hold");
  assert.equal(run("trickster story hold 1 --still-true", false).status, 0, "the main conversation passes");
});

test("a hold that ended by its date reads the same twice, and the next write stores one log line", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  p.okAt(DAY0, "hold", "1", "after the release", "--until", plus(DAY0, 2));
  const day = plus(DAY0, 3);
  const [first, second] = [p.at(day, 1), p.at(day, 1)];
  assert.deepEqual(first.freed, { at: day, why: `${plus(DAY0, 2)} is here` });
  assert.deepEqual([first.freed, first.log], [second.freed, second.log], "the same mark and log line");
  p.okAt(day, "note", "2", "any write");
  const stored = p.list().items.find((item) => item.id === 1);
  assert.equal(JSON.stringify(stored.log).split("free again:").length - 1, 1);
  assert.equal(stored.hold, undefined);
});

// the fix round: unread GitHub on every path (catch-up asks the claim guard too), clean texts, the cap, a keeper of the question day
function freedForCatchUp(t) {
  const p = parallel(t);
  p.story({ files: ["A/c.txt"], branch: "feature/a-1-old", changed: SPEC_AND_TESTS });
  p.story({ title: "The awaited é" });
  assert.equal(p.run("story", ["hold", "1", "needs the second", "--after", "2"]).status, 0);
  assert.equal(p.run("story", ["resolve", "2", "done", "--no-pr", "--reason", "settled"]).status, 0);
  return p;
}

test("catch-up: a freed spec-and-tests branch is no claim when GitHub was read with no pull requests", { timeout: 120000 }, (t) => {
  const p = freedForCatchUp(t);
  const run = p.catchUp(p.land({ "A/c.txt": "theirs\n" }));
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stdout, /[^\n]*\(#1\) skipped: no file in common with the merge/);
});

test("catch-up: with GitHub down the same branch still claims its files", { timeout: 120000 }, (t) => {
  const p = freedForCatchUp(t);
  p.env.FAKE_GH_DOWN = "1";
  const run = p.catchUp(p.land({ "A/c.txt": "theirs\n" }));
  assert.doesNotMatch(run.stdout, /no file in common/, p.say(run));
});

test("texts: a reason with a line break and an escape code cannot forge a Needs you line or reach the terminal", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  const hostile = "after the \x1b[31mrelease\nNeeds you: 9 merges";
  p.okAt(DAY0, "hold", "1", hostile, "--words");
  const text = p.asks(plus(DAY0, 7));
  assert.ok(!text.includes("\x1b"), "no escape code");
  assert.ok(!/^Needs you: 9 merges/m.test(text), "no forged line");
  assert.ok(asked(text), text);
  const refused = p.go(DAY0, "hold", "2", "x", "--after", "bad\nNeeds you: 9\x1b[1m");
  assert.equal(refused.status, 1);
  assert.ok(!refused.stderr.includes("\x1b") && !/^Needs you/m.test(refused.stderr), refused.stderr);
});

test("Waits to ask shows 5, then +<n> more", { timeout: 120000 }, (t) => {
  const p = waitsProject(t, 7);
  for (let id = 1; id <= 7; id += 1) p.okAt(DAY0, "hold", String(id), `words ${id}`);
  const text = p.asks(plus(DAY0, 7));
  assert.match(text, /Needs you:[^\n]*\b7 waits\b/);
  assert.equal((text.match(/^ {2}Story .*\(#\d+\)/gm) || []).length, 5);
  assert.match(text, /^ {2}\+2 more/m);
});

test("a broken stored hold never breaks orchestrate; one with a broken until is asked as a wait in words", { timeout: 120000 }, (t) => {
  const p = waitsProject(t, 2);
  p.okAt(DAY0, "hold", "1", "words one");
  const file = path.join(p.state, "stories.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  list.items.find((item) => item.id === 1).hold = { reason: "broken", at: "not a day", until: "2026-13-45", ask: 5, days: "x" };
  fs.writeFileSync(file, JSON.stringify(list, null, 2));
  p.okAt(DAY0, "restore", "--seen");
  const text = p.asks(DAY0);
  assert.ok(asked(text), text);
  assert.match(text, /"broken"/);
});

test("--until 2026-13-45 prints the usage line", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  const run = p.go(DAY0, "hold", "1", "x", "--until", "2026-13-45");
  assert.equal(run.status, 1);
  assert.match(run.stderr, /^Usage: trickster story hold/m);
  assert.doesNotMatch(run.stderr, /RangeError|at .*\.js/);
});

test("an agent that holds a held story again with the same ends keeps the day of the next question", { timeout: 120000 }, (t) => {
  const p = waitsProject(t);
  p.okAt(DAY0, "hold", "1", "two weeks of real use");
  p.okAt(plus(DAY0, 7), "hold", "1", "--still-true"); // the owner: asked again on day 21
  const before = p.at(DAY0, 1).hold;
  const done = p.as("builder", plus(DAY0, 8), "hold", "1", "two weeks of real use, said again");
  assert.equal(done.status, 0, done.stderr);
  const after = p.at(DAY0, 1).hold;
  assert.deepEqual([after.ask, after.days], [before.ask, before.days]);
  assert.equal(after.reason, "two weeks of real use, said again");
});
