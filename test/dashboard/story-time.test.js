// Journey window of docs/features/screens.md (#1312): the story window's "Time it took" line, its steps, the History rows and
// the token words. Hooks and data names: test/helpers/story-time.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../helpers/story-time");

const { MIN, TOKENS, run, github, codex, working, merged, served, block, sentence, steps, history, words, part, win } = H;
const QUIET = "Without the main conversation, which works on many stories at once.";
const NO_TOKEN_WORDS = /token|written|wrote|\bread \d|\d+k\b/i;
const plain = (text) => text.replace(/\u00a0/g, " ");
/** The merge line of PR 77, linked to story 4 */
function mergeLine(t, where) {
  H.patch(where, 4, { link: { pr: 77, branch: "docs/a-4-notes" } });
  const said = [], mock = t.mock.method(console, "log", (line) => said.push(String(line)));
  const store = H.lib("story", "store.js").openStore(where.main);
  H.lib("lib", "cost.js").afterMerge({ root: where.main, state: store.dir, config: store.config }, [{ number: 77 }]);
  mock.mock.restore();
  return plain(said.join("\n"));
}
const since = (where, story, kind, min, data) => H.fact(where, story, kind, { ago: min * 60000, data });

test("the waits: a merged and an open story name them, longer first, and the merge line says the window's words", { timeout: 120000 }, async (t) => {
  const { where, open } = await served(t);
  const add = (title) => H.add(where, { title, kind: "feature" }, undefined, true).id;
  const waiting = add("Waiting"), agreed = add("Test written");
  // start 231, spec read 201 to 81, shipped 61, merged 1
  run(where, "spec-writer", 30 * MIN, 231, { story: 4 });
  since(where, 4, "critiqued", 201);
  since(where, 4, "spec-agreed", 81);
  run(where, "builder", 15 * MIN, 81, { story: 4 });
  since(where, 4, "shipped", 61, { pr: 77 });
  since(where, 4, "merged", 1, { pr: 77 });
  run(where, "ci-fixer", 20, 0.5, { story: 4 }); // after the merge: outside the window
  run(where, "spec-writer", 45 * MIN, 125, { story: waiting });
  since(where, waiting, "critiqued", 80);
  run(where, "spec-writer", 10 * MIN, 100, { story: agreed });
  since(where, agreed, "critiqued", 90);
  since(where, agreed, "tests-written", 60);
  const waits = "worked 45 min, waited 3 h: 2 h for a yes on its spec, 1 h for its merge; 5 min no agent at work";
  assert.equal(await sentence(await open(4)), `3 h 50 min from start to merge: ${waits}.`);
  assert.equal(await sentence(await open(waiting)), "2 h 5 min since the start: worked 45 min, waited 1 h 20 min for a yes on its spec.");
  assert.equal(await sentence(await open(agreed)), "1 h 40 min since the start: worked 10 min, waited 30 min for a yes on its spec; 1 h no agent at work.");
  const line = mergeLine(t, where);
  assert.ok(line.includes(`#4: merged, 3 h 50 min after the start: ${waits}`), line);
});

test("a second merge whose line is printed before its merged fact ends now, not at the first merge", { timeout: 120000 }, async (t) => {
  const { where } = await served(t);
  run(where, "builder", 20 * MIN, 200, { story: 4 });
  since(where, 4, "shipped", 180, { pr: 70 });
  since(where, 4, "merged", 150, { pr: 70 });
  run(where, "builder", 20 * MIN, 120, { story: 4 });
  since(where, 4, "shipped", 100, { pr: 77 });
  const line = mergeLine(t, where);
  assert.ok(line.includes("#4: merged, 3 h 20 min after the start: worked 40 min, waited 2 h 10 min for its merge; 30 min no agent at work"), line);
});

test("a merged story: the sentence with no-break spaces, its steps, one History row an agent, a Codex job once, one total", { timeout: 120000 }, async (t) => {
  const { where, open, time } = await served(t);
  const story = 4;
  run(where, "spec-writer", 29 * MIN, 155, { story });
  run(where, "test-writer", 8 * MIN, 120, { story });
  run(where, "builder", 7 * MIN, 100, { story, id: "b1" });
  run(where, "builder", 5 * MIN, 80, { story, id: "b1", line: "Built the total" });
  run(where, "card-reviewer", 8 * MIN, 70, { story });
  run(where, "security-reviewer", 8 * MIN, 70, { story }); // side by side with the card reviewer
  codex(where, { id: story, seconds: 15 * MIN, from: 60 });
  github(where, 14 * MIN, 30, story);
  run(where, "pr-shipper", 8 * MIN, 12, { story });
  merged(where, 1);
  const page = await open(story);
  assert.match((await block(page)).textContent, /2\u00a0h\u00a034\u00a0min/);
  assert.equal(await sentence(page), "2 h 34 min from start to merge: worked 1 h 20 min; 1 h 14 min no agent at work.");
  assert.match(words(await block(page)), /^Time it took/);
  assert.deepEqual(await steps(page), { Spec: "29 min", Tests: "8 min", Building: "27 min", Review: "16 min", Checks: "14 min on GitHub", Merge: "8 min" });
  assert.ok(words(await block(page)).includes(`${QUIET} Side by side counts once.`));
  const got = await time(story);
  assert.equal(got.agentSeconds, 88 * MIN, "GitHub's checks are not agents");
  assert.equal(got.steps.reduce((sum, one) => sum + (one.step === "Checks" ? 0 : one.seconds), 0), got.agentSeconds);
  const rows = await history(page);
  const of = (role) => rows.filter((row) => row.getAttribute("data-run") === role);
  assert.equal(of("builder").length, 1);
  assert.match(words(of("builder")[0]), /Built the total.*12 min/);
  assert.equal(of("codex").length, 1, "the cost row and the job file are one run");
  run(where, "ci-fixer", 2 * MIN, 5, { story });
  assert.equal((await time(story)).agentSeconds, 90 * MIN, "a new row of the run log is read");
});

test("the line stands after the story's parts, in no folded list", { timeout: 120000 }, async (t) => {
  const { where, open } = await served(t);
  assert.equal(where.store.change((list) => H.lib("story", "stories.js").stepStory(list, "1", { add: "Keep the sum", type: "task", serves: 1 }, { by: "you" })).status, 200);
  run(where, "builder", 60, 30);
  const page = await open(1);
  const time = await block(page), line = await H.shown(page, '[data-step="1"]');
  assert.ok(part(page, "[data-checklist]").contains(time));
  assert.ok(line.compareDocumentPosition(time) & 4, "the line follows the parts");
  assert.equal(time.parentElement.closest("[data-opener]"), null);
});

test("an early main row and a check do not start the clock, and the merge line ends at the merged fact with the same minutes", { timeout: 120000 }, async (t) => {
  const { where, time } = await served(t);
  H.patch(where, 4, { link: { pr: 77, branch: "docs/a-4-notes" } });
  H.append(where, { kind: "main", story: 4, at: H.ago(400 * 60000), startedAt: H.ago(401 * 60000), seconds: 60, tokens: null, answers: 1, missingTokens: 1, missingSeconds: 0 });
  github(where, 60, 300, 4);
  run(where, "builder", 10 * MIN, 214, { story: 4 });
  H.fact(where, 4, "merged", { ago: 60 * 60000, data: { pr: 77 } });
  const said = [];
  t.mock.method(console, "log", (line) => said.push(String(line)));
  const store = H.lib("story", "store.js").openStore(where.main);
  H.lib("lib", "cost.js").afterMerge({ root: where.main, state: store.dir, config: store.config }, [{ number: 77 }]);
  assert.match(plain(said.join("\n")), /merged, 2 h 34 min after the start: worked 10 min; 2 h 24 min no agent at work/);
  assert.equal(Math.round((await time(4)).seconds / 60), 154);
});

test("each kind of story has its own words, a story not started none, and nothing to open without a measured run", { timeout: 120000 }, async (t) => {
  const { where, open } = await served(t);
  const add = (title) => H.add(where, { title, kind: "feature" }, undefined, true).id;
  const closed = add("Dropped"), older = add("Old one"), untimed = add("No times");
  H.patch(where, closed, { stage: "done", resolution: { kind: "wont-do", reason: "No need", by: "you", at: H.ago(1000) } });
  // done only with a resolution: the store puts a bare stage back to "todo"
  H.patch(where, older, { stage: "done", addedAt: H.ago(40 * 86400000), resolution: { kind: "wont-do", reason: "No need", by: "you", at: H.ago(1000) } });
  working(where, { story: 3, from: 11.7 });
  run(where, "builder", 41 * MIN, 90, { story: closed });
  run(where, "builder", null, 40, { story: untimed });
  run(where, "test-writer", null, 30, { story: untimed });
  const notOpening = async (id, want) => {
    const page = await open(id);
    assert.equal(await sentence(page), want, `#${id}`);
    assert.equal((await block(page)).querySelector("[data-chevron]"), null, `#${id} has nothing to open`);
    return page;
  };
  const first = await notOpening(3, "12 min since the start: worked 12 min.");
  assert.match(words(await block(first)), /^Time so far/);
  await notOpening(5, "Not measured.");
  await notOpening(older, "Not measured. Numbers go back 30 days.");
  await notOpening(untimed, "2 runs were not measured.");
  assert.equal(await sentence(await open(closed)), "worked 41 min.");
  const idle = await open(6);
  await H.shown(idle, "[data-checklist]");
  assert.equal(part(idle, "[data-time]"), null);
});

test("being built, side by side and long times: the words, rounded to the minute and never in days", { timeout: 120000 }, async (t) => {
  const { where, open } = await served(t);
  const add = (title) => H.add(where, { title, kind: "feature" }, undefined, true).id;
  const long = add("Long"), side = add("Side"), short = add("Short");
  run(where, "builder", 41 * MIN, 83.7);
  run(where, "test-writer", null, 30);
  run(where, "builder", 33 * 3600 + 56 * MIN, 2400, { story: long });
  merged(where, 2400 - 34 * 60, long);
  H.patch(where, long, { stage: "done" });
  run(where, "builder", 3 * 3600, 302, { story: side });
  run(where, "test-writer", 2 * 3600 + 9 * MIN, 250, { story: side });
  merged(where, 2, side);
  H.patch(where, side, { stage: "done" });
  run(where, "builder", 40, 1, { story: short });
  assert.equal(await sentence(await open(1)), "1 h 24 min since the start: worked 41 min; 43 min no agent at work. 1 run was not measured.");
  assert.equal(await sentence(await open(long)), "34 h from start to merge: worked 33 h 56 min; 4 min no agent at work.");
  assert.equal(await sentence(await open(side)), "5 h from start to merge: worked 3 h 1 min; 1 h 59 min no agent at work.");
  assert.match(await sentence(await open(short)), /since the start: worked (40 s|1 min)\b/);
});

test("with runTokens off the window has no token words anywhere", { timeout: 120000 }, async (t) => {
  const { where, open } = await served(t);
  run(where, "builder", 12 * MIN, 30, { written: 12345 });
  codex(where, { seconds: 100, from: 10 });
  const page = await open(1);
  assert.doesNotMatch(await sentence(page), NO_TOKEN_WORDS);
  for (const value of Object.values(await steps(page))) assert.doesNotMatch(value, NO_TOKEN_WORDS);
  const rows = (await history(page)).map(words).join("\n");
  assert.match(rows, /12 min/);
  assert.match(rows, /(?<!\d )\b2 min/, "100 s is rounded to the nearest minute");
  assert.doesNotMatch(rows, NO_TOKEN_WORDS);
});

test("with runTokens on: written tokens only, at the line's end and a step, saying what they lack", { timeout: 120000 }, async (t) => {
  const { where, open } = await served(t, { extra: TOKENS });
  const add = (title) => H.add(where, { title, kind: "feature" }, undefined, true).id;
  const lacking = add("Lacking"), both = add("Both"), only = add("Only Codex");
  run(where, "spec-writer", 29 * MIN, 100, { id: "s", written: 100000 });
  run(where, "spec-writer", 60, 60, { id: "s", written: 178000 });
  run(where, "builder", 27 * MIN, 50, { written: 193000 });
  for (const story of [lacking, both]) {
    run(where, "builder", 60, 50, { story, id: `b${story}`, written: 5000 });
    run(where, "test-writer", 60, 40, { story, id: `t${story}` });
    run(where, "test-writer", 60, 30, { story, id: `u${story}` });
  }
  codex(where, { id: both, seconds: 60, from: 20 });
  codex(where, { id: only, seconds: 60, from: 20 });
  const page = await open(1);
  assert.match(await sentence(page), /: worked 57 min; 43 min no agent at work\. 371k tokens written\.$/);
  const got = await steps(page);
  assert.match(got.Spec, /^30 min ·\s*178k$/);
  assert.match(got.Building, /^27 min ·\s*193k$/);
  assert.match(await sentence(await open(lacking)), /5000 tokens written, without 2 runs\.$/);
  assert.match(await sentence(await open(both)), /5000 tokens written, without Codex and 2 runs\.$/);
  const alone = await open(only);
  assert.match(await sentence(alone), /Tokens not measured\.$/);
  assert.equal((await steps(alone)).Building, "1 min");
});

test("History rows: a resumed agent is summed on the newest stretch's day, with runTokens its written words", { timeout: 120000 }, async (t) => {
  const { where, open } = await served(t, { extra: TOKENS });
  run(where, "builder", 7 * MIN, 3 * 1440, { id: "b1", written: 2000, line: "Old words" });
  run(where, "builder", 5 * MIN, 5.1, { id: "b1", written: 12345, line: "New words" });
  run(where, "builder", null, 0.1, { id: "b1", line: "Newest words" });
  codex(where, { seconds: 60, from: 2 });
  const page = await open(1);
  const rows = await history(page);
  const builder = rows.filter((row) => row.getAttribute("data-run") === "builder");
  assert.equal(builder.length, 1);
  assert.match(words(builder[0]), /Newest words.*12 min · wrote 12k tokens/);
  assert.doesNotMatch(words(builder[0]), /\bread\b|not recorded/);
  assert.match(words(builder[0].closest("[data-history-day]")), /^Today/);
  assert.doesNotMatch(words(rows.find((row) => row.getAttribute("data-run") === "codex")), /token/i);
});

test("a running agent, also a resumed one, is a second row and in no total until it stops", { timeout: 120000 }, async (t) => {
  const { where, open, time } = await served(t);
  run(where, "builder", 4 * MIN, 30, { story: 3, id: "b1" });
  working(where, { story: 3, from: 20, id: "b1" });
  H.fact(where, 3, "hold", { ago: 1000 }); // a main point, so History folds the day's runs into one line
  assert.equal((await time(3))?.agentSeconds, 4 * MIN);
  const page = await open(3);
  assert.match(await sentence(page), /: worked 24 min; 6 min no agent at work\.$/);
  await H.tab(page, "history");
  const day = await H.shown(page, "[data-day-runs]", "the day's line of runs");
  assert.match(words(day.querySelector("time")), /^4 min$/, "the day adds finished runs only");
  day.click();
  await H.shown(page, "[data-run]");
  const rows = [...win(page).querySelectorAll('[data-run="builder"]')];
  assert.deepEqual(rows.map((row) => row.getAttribute("data-outcome")).sort(), ["done", "running"]);
});
