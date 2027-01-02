// #1493 value 7 (docs/specs/screens-get-simpler.md, journey stop): stopping a story at the round cap is one step, by
// `story end <id> dropped` or the story window's close, which closes the question with no ruling. The pull request is
// closed by hand: GitHub (the fake gh) is never asked. The answers themselves: guardrails-answers.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, gitIn } = require("../helpers/project");
const { asking: asked, rounding } = require("../helpers/guardrails");
const live = require("../helpers/dashboard-live");
const { windowOf, shown, click } = require("../helpers/new-story-window");
const { stageOf } = require("../../scripts/story/stages");
const { startRefusal } = require("../../scripts/story/round-cap");

const T = { timeout: 180000 };
const say = (run) => `${run.stdout}\n${run.stderr}`;
const stepOf = (p) => p.item().steps.find((one) => one.id === p.step.id);
const closes = (p) => p.calls().filter((args) => args[0] === "pr" && args[1] === "close");
const forced = (p) => p.factsOf("approved").filter((one) => one.via === "forced");

/** the story ended as dropped, its question closed as no ruling, GitHub not asked to close anything, the branch kept */
function stopped(p) {
  assert.deepEqual([stageOf(p.item()), p.item().resolution?.kind], ["done", "dropped"]);
  const step = stepOf(p);
  assert.deepEqual([step.done, step.answer], [true, "closed: the story was dropped"]);
  assert.equal((p.item().log || []).filter((one) => one.type === "decision").length, 0, "no ruling");
  assert.deepEqual([forced(p).length, closes(p).length], [0, 0]);
  assert.equal(gitIn(p.main, "rev-parse", "--verify", "--quiet", "refs/heads/feature/x").trim(), p.head(), "the branch is kept");
}
const notDoing = (p) => {
  const { openStore } = require(path.join(ROOT, "scripts", "story", "store.js"));
  const { panelAction } = require(path.join(ROOT, "scripts", "dashboard", "actions-panel.js"));
  const store = openStore(p.main);
  return panelAction(store, ["api", "stories", "1", "not-doing"], { expect: store.read().items.find((one) => one.id === 1).updatedAt }, Date.now());
};
const addStep = (p) => assert.equal(p.story(["step", "add", "1", "question", "Which colour é?"]).status, 0);

test("with the round-cap question open, story end dropped ends the story and closes the question with no ruling", T, (t) => {
  const p = asked(t);
  const done = p.run("story", ["end", "1", "dropped", "--why", "not worth it é"], { cwd: p.main });
  assert.equal(done.status, 0, say(done));
  stopped(p);
  assert.equal(p.item().resolution.reason, "not worth it é");
});

test("with the round-cap question open, the window's close ends the story the same way", T, (t) => {
  const p = asked(t);
  const done = notDoing(p);
  assert.equal(done.status, 200, JSON.stringify(done));
  stopped(p);
});

test("another open step still refuses the window's close, and the question stays open", T, (t) => {
  const p = asked(t);
  addStep(p);
  const done = notDoing(p);
  assert.notEqual(done.status, 200, JSON.stringify(done));
  assert.equal(p.open().length, 1);
  assert.equal(p.item().resolution, undefined);
});

/** the confirm dialog of "Close as not doing" in story #1's window */
async function confirmOf(t, p) {
  const page = await windowOf(t, await live.serve(t, p.main), 1);
  await click(page, '[data-control="move"]');
  await click(page, '[data-control="not-doing"]');
  const button = await shown(page, "[data-confirm]");
  return { button, dialog: await shown(page, "[data-confirm-dialog]") };
}

test("the window's close button works while only the round-cap question is open, and names no open step", T, async (t) => {
  const { button, dialog } = await confirmOf(t, asked(t));
  assert.equal(button.hasAttribute("disabled"), false, "enabled");
  assert.doesNotMatch(dialog.textContent, /open steps?\b/);
});

test("the window's close button stays disabled with another open step, and counts that one only", T, async (t) => {
  const p = asked(t);
  addStep(p);
  const { button, dialog } = await confirmOf(t, p);
  assert.equal(button.hasAttribute("disabled"), true);
  assert.match(dialog.textContent, /has 1 open step\b/);
});

const LEFT_OPEN = /Pull request 7 stays open: close it on GitHub\./;
const factOf = (p, kind, data) => require("../../scripts/story/facts").appendFact(path.join(p.state, "facts.jsonl"), { story: p.verdicts()[0].story, kind, by: "ship", via: "tool", data });

test("the window's close question says that the story's open pull request stays open", T, async (t) => {
  const { dialog } = await confirmOf(t, asked(t)); // PR #7 is linked, no state of it was ever read
  assert.match(dialog.textContent, LEFT_OPEN);
});

test("the window's close question names no pull request when the story has none", T, async (t) => {
  const { dialog } = await confirmOf(t, rounding(t));
  assert.doesNotMatch(dialog.textContent, /pull request/i);
});

for (const [how, kind, data] of [["merged", "merged", { pr: 7, files: "specs" }], ["closed", "closed", { pr: 7 }]]) {
  test(`the window's close question names no pull request that was ${how} meanwhile`, T, async (t) => {
    const p = asked(t);
    factOf(p, kind, data);
    const { dialog } = await confirmOf(t, p);
    assert.doesNotMatch(dialog.textContent, /stays open/);
  });
}

/** what the clone last saw of PR #7 on GitHub */
const viewOf = (p, state) => fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at: new Date().toISOString(), prs: { 7: { number: 7, state } }, branches: {} }));

for (const state of ["MERGED", "CLOSED"]) {
  test(`the window's close question names no pull request that the view shows as ${state}`, T, async (t) => {
    const p = asked(t);
    // a merged PR ends its story; only a reopened one still has a close button then
    if (state === "MERGED") { drop(p); reopen(p); }
    viewOf(p, state);
    const { dialog } = await confirmOf(t, p);
    assert.doesNotMatch(dialog.textContent, /stays open/);
  });
}

test("a pull request the view shows as open is named although a closed fact is there", T, async (t) => {
  const p = asked(t);
  factOf(p, "closed", { pr: 7 });
  viewOf(p, "OPEN");
  const { dialog } = await confirmOf(t, p);
  assert.match(dialog.textContent, LEFT_OPEN);
});

const reopen = (p) => {
  const done = p.run("story", ["reopen", "1", "wanted after all é"], { cwd: p.main });
  assert.equal(done.status, 0, say(done));
};
const drop = (p) => {
  const done = p.run("story", ["end", "1", "dropped", "--why", "not now é"], { cwd: p.main });
  assert.equal(done.status, 0, say(done));
};
/** exactly one round-cap question: open, no answer left on it, its needs-you line back, builders held */
function asksAgain(p) {
  assert.deepEqual([p.questions().length, p.open().length], [1, 1]);
  const step = stepOf(p);
  assert.deepEqual([step.answer, step.doneBy, step.doneAt, step.resolution], [null, undefined, undefined, undefined]);
  assert.ok(String(p.item().needs).includes(`Answer step ${step.id}: Round cap: #1`), String(p.item().needs));
  assert.match(String(startRefusal(p.item())), /open round-cap question/);
}

for (const [how, end] of [["story end dropped", drop], ["the window's close", (p) => assert.equal(notDoing(p).status, 200)]]) {
  test(`a story reopened after ${how} asks its round-cap question again, each time`, T, (t) => {
    const p = asked(t);
    for (let times = 0; times < 2; times += 1) {
      end(p);
      stopped(p);
      reopen(p);
      asksAgain(p);
    }
  });
}

test("a question a person answered before the stop stays answered after reopening", T, (t) => {
  const p = asked(t);
  assert.equal(p.answer("more").status, 0);
  drop(p);
  reopen(p);
  assert.deepEqual([p.questions().length, p.open().length], [1, 0]);
  assert.match(stepOf(p).answer, /^more/);
});
