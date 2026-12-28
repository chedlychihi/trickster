// Journey window-waits (docs/specs/story-window-checks-tests.md, "window-waits"; values 1 and 2, #1186). Part A. Hooks:
// test/helpers/story-window-checks.js. A fake gh, never the network.
const H = require("../helpers/story-window-checks");
const test = require("node:test");
const assert = require("node:assert/strict");

const { world, github, pr, poll, ago, stateOf, windowOf, waits, shown, part, parts, text } = H;
const { type } = require("../helpers/new-board-sample");
const day = (ahead) => new Date(Date.now() + ahead * 86400000).toISOString().slice(0, 10);
const dayWords = (iso) => new RegExp(`${iso}|${iso.slice(8)}-${iso.slice(5, 7)}`);
const boardKind = async (dashboard, id) => (await stateOf(dashboard)).status.needsList.find((one) => one.id === id)?.kind;
const proposal = (words, extra = {}) => ({ at: ago(60), by: "claude", type: "proposal", kind: "later", text: words, ...extra });
/** A story in Building on feature/<name> */
function building(w, title, branch) { const id = w.add(title); w.move(id, "building", { branch }); return id; }
const redCheck = (w, id, branch) => w.check(`red-${id}`, { branch, story: id, sha: w.branch(branch), lanes: [{ name: "story", status: "red", seconds: 3 }, { name: "unit", status: "green", seconds: 3 }] });

test("part A: a waiting merge and a question each show one block with the board's controls and the command with Copy, and the board names the same wait", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const merge = w.add("Ready to merge"), asks = w.add("Has a question");
  w.move(merge, "merge", { branch: "feature/merge", pr: 61 });
  w.move(asks, "building", { branch: "feature/asks" });
  w.patch(asks, { needs: "Which colour?", steps: [{ id: 1, type: "question", text: "Which colour?", done: false, at: ago(5) }] });
  github(t, w, [pr(61, "feature/merge", [["unit", "SUCCESS"]])]);
  const dashboard = await w.server();
  await poll(async () => (await boardKind(dashboard, merge)) === "merge", "the board's merge row");
  assert.equal(await boardKind(dashboard, asks), "question");
  const page = await windowOf(t, dashboard, merge);
  const block = await waits(page);
  assert.equal(block.kind, "merge");
  assert.match(block.words, /passed/i);
  assert.match(block.el.querySelector("[data-command]").textContent, /trickster merge 61/);
  assert.doesNotMatch(text(page), /Nothing to do|merges by itself/i);
  page.close();
  const other = await windowOf(t, dashboard, asks);
  const question = await waits(other);
  assert.equal(question.kind, "question");
  assert.match(question.words, /Which colour\?/);
  assert.ok(question.el.querySelector("[data-answer-text]") && question.el.querySelector('[data-control="answer"]'), "the board's answer controls");
});

test("part A: the waiting block asks the question without 'Answer step N:', and the answer goes to that step", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = building(w, "Two questions", "feature/two-asks");
  const step = (n, words) => ({ id: n, type: "question", text: words, done: false, at: ago(5) });
  w.patch(id, { steps: [step(1, "Part 3: Which colour?"), step(2, "Which size?")], needs: "Answer step 1: Part 3: Which colour?\nAnswer step 2: Which size?" });
  const dashboard = await w.server();
  for (const key of [false, true]) {
    const page = await windowOf(t, dashboard, id, { key });
    const block = await waits(page);
    await page.until(() => /Which colour\?/.test(block.el.textContent), 6000, "the question");
    assert.doesNotMatch(block.el.textContent, /Answer step|Part 3:/, key ? "a browser that may answer" : "a browser that can only look");
    if (!key) { page.close(); continue; }
    type(page, await shown(page, "[data-answer-text]"), "Use the red one");
    part(page, '[data-control="answer"]').click();
    const done = () => w.store.read().items.find((one) => one.id === id).steps.filter((one) => one.done).map((one) => one.id);
    await page.advance(12000); // past the Undo time
    await page.until(() => done().length, 6000, "the answer sent");
    assert.deepEqual(done(), [1]);
  }
});

test("part A: a hold says what ends it and since which day, for --until, --after and --ask", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const first = w.add("Comes first");
  const since = day(-3);
  const held = (title, hold, more = {}) => { const id = w.add(title); w.patch(id, { hold: { at: since, ...hold }, ...more }); return id; };
  const cases = [
    [held("Until", { reason: "wait for the sale", until: day(9) }), ["wait for the sale", dayWords(day(9))]],
    [held("After", { reason: "needs the cart" }, { after: [{ id: first }] }), ["needs the cart", new RegExp(`#${first}\\b`)]],
    [held("Ask", { reason: "unsure", ask: day(5), days: 7 }), ["unsure", dayWords(day(5))]],
  ];
  const dashboard = await w.server();
  for (const [id, [reason, end]] of cases) {
    const page = await windowOf(t, dashboard, id);
    const block = await waits(page);
    assert.equal(block.kind, "hold", reason);
    assert.ok(block.words.includes(reason), block.words);
    assert.match(block.words, end);
    assert.match(block.words, dayWords(since));
    page.close();
  }
});

test("part A: every open proposal is shown whole, without a button, and a decision with source 'answer 1' leaves one", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const two = building(w, "Two proposals", "feature/two"), one = building(w, "One left", "feature/one");
  const long = `Split the cart. ${"More words of the proposal. ".repeat(14)}The end.`;
  w.patch(two, { log: [proposal(long), proposal("Drop the old banner")] });
  w.patch(one, { log: [proposal("Answered already"), proposal("Still open"), { at: ago(1), by: "claude", type: "decision", kind: "decision", text: "No", source: "answer 1" }] });
  const dashboard = await w.server();
  const page = await windowOf(t, dashboard, two);
  const block = await waits(page);
  assert.equal(block.kind, "proposal");
  assert.equal(block.el.querySelectorAll("[data-proposal]").length, 2);
  assert.ok(block.words.includes("The end.") && block.words.includes("Drop the old banner"), "whole");
  assert.match(block.words, /Answer in the chat: \/questions/);
  assert.equal(block.el.querySelectorAll("button").length, 0, "no button");
  page.close();
  const other = await windowOf(t, dashboard, one);
  const left = await waits(other);
  assert.equal(left.el.querySelectorAll("[data-proposal]").length, 1);
  assert.ok(left.words.includes("Still open") && !left.words.includes("Answered already"), left.words);
});

test("part A: a red check shows the record's words and 'Open the check', also while an agent works; a question comes first", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const red = building(w, "Red", "feature/red"), both = building(w, "Red and asks", "feature/both");
  redCheck(w, red, "feature/red");
  redCheck(w, both, "feature/both");
  w.patch(both, { needs: "Which way?" });
  w.agents([{ role: "builder", job: `#${red} Red`, agentId: "a1", since: ago(5) }]);
  const dashboard = await w.server();
  const page = await windowOf(t, dashboard, red);
  const block = await waits(page);
  assert.equal(block.kind, "check");
  assert.match(block.words, /1 of 2 failed: story/);
  assert.ok(block.el.querySelector('a[href^="/checks?run="], a[href^="/runs/"]'), "Open the check");
  assert.ok(!block.el.querySelector("[data-command]"), "no command");
  page.close();
  assert.equal((await waits(await windowOf(t, dashboard, both))).kind, "question");
});

test("part A: a check that is red on GitHub only, with an agent at work, is the red block and opens on GitHub", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = building(w, "Red there", "feature/there");
  w.patch(id, { link: { branch: "feature/there", pr: 61 } });
  github(t, w, [pr(61, "feature/there", [["story", "FAILURE"]])]);
  w.agents([{ role: "builder", job: `#${id} x`, agentId: "a1", since: ago(5) }]);
  const dashboard = await w.server();
  await poll(async () => (await stateOf(dashboard)).views[id]?.check?.failed, "the red check of GitHub");
  const block = await waits(await windowOf(t, dashboard, id));
  assert.equal(block.kind, "check");
  assert.match(block.words, /story/);
  assert.ok(block.el.querySelector('a[href^="https://github.com/"], a[href^="/checks?run="]'), "Open the check");
});

test("part A: at the merge, open lines give 'Checks passed, 2 lines still open', an unread check no 'passed', and a queued merge no command", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const at = (title, branch, number) => { const id = w.add(title); w.move(id, "merge", { branch, pr: number }); return id; };
  const open = at("Lines open", "feature/open", 61), unread = at("Unread", "feature/unread", 62), queued = at("Queued", "feature/queued", 63);
  w.patch(open, { steps: [1, 2].map((id) => ({ id, type: "task", text: `Line ${id}`, done: false })) });
  github(t, w, [pr(61, "feature/open", [["unit", "SUCCESS"]]), pr(63, "feature/queued", [["unit", "SUCCESS"]])]);
  require("node:fs").mkdirSync(require("node:path").join(w.main, ".git", "trickster"), { recursive: true });
  require("node:fs").writeFileSync(require("node:path").join(w.main, ".git", "trickster", "merge"), JSON.stringify({ pid: process.pid, prs: "63" }));
  const dashboard = await w.server();
  await poll(async () => (await stateOf(dashboard)).views[open]?.check, "GitHub read");
  const first = await windowOf(t, dashboard, open);
  const lines = await waits(first);
  assert.equal(lines.kind, "lines");
  assert.match(lines.words, /Checks passed/i);
  assert.match(lines.words, /2 lines still open/);
  assert.ok(!lines.el.querySelector("[data-command]"));
  first.close();
  const second = await windowOf(t, dashboard, unread);
  const bare = await waits(second);
  assert.equal(bare.kind, "merge");
  assert.match(bare.el.querySelector("[data-command]").textContent, /trickster merge 62/);
  assert.doesNotMatch(bare.words, /passed/i);
  second.close();
  const last = await waits(await windowOf(t, dashboard, queued));
  assert.equal(last.kind, "queued");
  assert.match(last.words, /Merge is queued/);
  assert.ok(!last.el.querySelector("[data-command]"));
});

test("part A: an ended story says its pull request, or how it ended: answered, dropped with its reason, put into another", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const host = w.add("Bigger one");
  const ended = (title, resolution) => { const id = w.add(title); w.patch(id, { doneAt: ago(30), resolution: { by: "you", at: ago(30), ...resolution } }); return id; };
  const cases = [
    [ended("Merged", { kind: "done", merged: true, pr: 71 }), /#71/],
    [ended("Answered", { kind: "answered" }), /answered/i],
    [ended("Dropped", { kind: "dropped", reason: "no longer wanted" }), /dropped.*no longer wanted|no longer wanted.*dropped/i],
    [ended("Put", { kind: "put into", to: host }), new RegExp(`put into #${host}\\b`, "i")],
  ];
  const dashboard = await w.server();
  for (const [id, words] of cases) {
    const page = await windowOf(t, dashboard, id);
    const block = await waits(page);
    assert.equal(block.kind, "ended", String(words));
    assert.match(block.words, words);
    page.close();
  }
});

test("part A: a story not started shows the start text; a look-only browser reads what waits with one sentence and no button that changes", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const fresh = w.add("Not started"), asks = w.add("Has a question");
  w.move(asks, "building", { branch: "feature/asks" });
  w.patch(asks, { needs: "Which colour?" });
  const dashboard = await w.server();
  const start = await windowOf(t, dashboard, fresh);
  const block = await waits(start);
  assert.equal(block.kind, "start");
  assert.ok(block.el.querySelector("[data-command], [data-prompt-text]").textContent.includes(`#${fresh}`));
  start.close();
  const page = await windowOf(t, dashboard, asks, { key: false });
  const look = await waits(page);
  assert.match(look.words, /Which colour\?/);
  assert.equal(text(page).split("trickster dashboard --link").length - 1, 1, "one sentence");
  assert.equal(parts(page, '[data-control="answer"], [data-control="add"], [data-control="edit"], [data-control="move"], [data-control="step-tick"]').length, 0);
});

test("part A: the head keeps the whole title and names the stages, a project's own one too; 'Not doing' with an open line names today's command", { timeout: 120000 }, async (t) => {
  const w = world(t, { config: { extensions: [{ kind: "fact", name: "signed-off" }, { kind: "stage", name: "Sign-off", after: "merge", endsWith: "signed-off" }] } });
  const title = "A very long technical name for a story that goes on and on and on past sixty characters";
  const id = w.add(title);
  w.move(id, "building", { branch: "feature/long" });
  w.patch(id, { short: "Short one", steps: [{ id: 1, type: "task", text: "Open line", done: false }] });
  const dashboard = await w.server();
  const state = await stateOf(dashboard);
  const own = state.columns;
  const page = await windowOf(t, dashboard, id);
  assert.equal(text(page, "[data-win-title]"), title);
  const stages = await shown(page, "[data-win-stages]", "named stages [data-win-stages]");
  const names = [...stages.querySelectorAll("[data-stage-step]")].map((el) => el.getAttribute("data-stage-step"));
  assert.deepEqual(names, own.map((one) => one.id).filter((one) => !["inbox", "ideas", "todo", "done"].includes(one)));
  assert.ok(names.some((one) => /sign/i.test(one)), "the project's own stage");
  assert.equal(stages.querySelector('[aria-current="step"]').getAttribute("data-stage-step"), "building");
  (await shown(page, '[data-control="move"]')).click();
  (await shown(page, '[data-control="not-doing"]')).click();
  const confirm = await shown(page, "[data-confirm-dialog]");
  assert.ok(confirm.textContent.includes(`trickster story end ${id} dropped --why "<text>"`), confirm.textContent);
  assert.ok(!part(page, '[data-form="edit"] [data-field="parent"]'));
});

test("a GitHub check names the lane without its job's words, and a passed pull request says how many passed", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const red = building(w, "Red lane", "feature/there"), green = w.add("Passed");
  w.patch(red, { link: { branch: "feature/there", pr: 61 } });
  w.move(green, "merge", { branch: "feature/fine", pr: 62 });
  github(t, w, [pr(61, "feature/there", [["lane story (ubuntu-latest)", "FAILURE"]]), pr(62, "feature/fine", [["lane unit (ubuntu-latest)", "SUCCESS"], ["lane docs (ubuntu-latest)", "SUCCESS"]])]);
  const dashboard = await w.server();
  await poll(async () => (await stateOf(dashboard)).views[green]?.check, "GitHub read");
  const first = await windowOf(t, dashboard, red);
  assert.match((await waits(first)).words, /1 of 1 failed: story/);
  first.close();
  const page = await windowOf(t, dashboard, green);
  assert.match(text(page, "[data-win-last-check]"), /2 of 2 passed/);
});
