// Journey window-lists (docs/specs/story-window-checks-tests.md, "window-lists"; values 6 and 7, #1186). Part C. Hooks:
// test/helpers/story-window-checks.js. The `line` an agent run keeps is in test/lib/switch-part-d-log.test.js too.
const H = require("../helpers/story-window-checks");
const { openPage } = require("../helpers/new-page");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { world, ago, words, windowOf, part, parts, text, shown, tab, clock, keyed, TOKEN } = H;
const task = (id, words_, extra = {}) => ({ id, type: "task", text: words_, done: false, at: ago(60), ...extra });
const ticked = (id, words_, extra = {}) => task(id, words_, { done: true, doneAt: ago(30), ...extra });
const order = (page) => parts(page, "[data-checklist] [data-step]").map((el) => Number(el.getAttribute("data-step")));

/** A story at the merge (or in Building) with one line of each kind and a question */
function lined(w, stage, extra = []) {
  const id = w.add(`Lines ${stage}`);
  w.move(id, stage, { branch: `feature/l${id}`, pr: 60 + id });
  w.patch(id, { steps: [task(1, "Open first"), ticked(2, "By commit", { commit: "abc1234def", doneBy: "builder" }), ticked(3, "By you", { doneBy: "you" }), task(5, "Moved away", { done: true, movedTo: 99, resolution: { kind: "moved", to: 99, by: "you", at: ago(5) } }),
    task(6, "Dropped line", { done: true, resolution: { kind: "dropped", reason: "no", by: "you", at: ago(5) } }), task(7, "Open from another", { from: 90 }),
    { id: 8, type: "question", text: "A question?", done: false, at: ago(5) }, ...extra] });
  return id;
}

test("part C: one checklist with the task lines: its own order, no dropped line or question, commit or 'by you', and 'the merge waits for n' only at the merge", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const merge = lined(w, "merge"), build = lined(w, "building");
  const dashboard = await w.server();
  const page = await windowOf(t, dashboard, merge);
  await shown(page, "[data-checklist] [data-step]", "the checklist [data-checklist]");
  assert.deepEqual(order(page), [1, 2, 3, 5, 7]);
  const line = (n) => words(part(page, `[data-checklist] [data-step="${n}"]`));
  assert.match(line(2), /abc1234/);
  assert.match(line(3), /ticked by you/i);
  assert.match(line(5), /#99/);
  assert.match(text(page, "[data-checklist]"), /2 of 4 done/);
  assert.match(text(page, "[data-checklist]"), /the merge waits for 2\b/);
  assert.ok(!part(page, "[data-done-when]"), "no 'Done when' list");
  page.close();
  const other = await windowOf(t, dashboard, build);
  await shown(other, "[data-checklist] [data-step]", "the checklist");
  assert.doesNotMatch(text(other, "[data-checklist]"), /merge waits/);
});

test("part C: once lines fold the open ones come first; a line ticked by hand stays with Undo", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Many lines");
  w.move(id, "building", { branch: "feature/many" });
  w.patch(id, { steps: [...[1, 2, 3, 4, 5].map((n) => ticked(n, `Done ${n}`, { doneBy: "you" })), ...[6, 7, 8].map((n) => task(n, `Open ${n}`))] });
  const page = await windowOf(t, await w.server(), id);
  await shown(page, "[data-checklist] [data-step]", "the checklist");
  assert.deepEqual(order(page).slice(0, 3), [6, 7, 8], "open first");
  assert.equal(order(page).length, 6, "3 open and 3 done, 2 folded: cut by number, a line may be four lines tall (#1346)");
  assert.match(text(page, "[data-checklist] [data-list-foot]"), /2 more/);
  part(page, '[data-checklist] [data-step="6"] [data-control="step-tick"]').click();
  await page.until(() => part(page, '[data-checklist] [data-step="6"] [data-undo]') || part(page, "[data-checklist] [data-undo]"), 9000, "Undo on the line just ticked");
  assert.ok(part(page, '[data-checklist] [data-step="6"]'), "it stays");
});

test("part C: two lines ticked one after the other both keep their Undo", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Quick ticks");
  w.move(id, "building", { branch: "feature/quick" });
  w.patch(id, { steps: [1, 2].map((n) => task(n, `Open ${n}`)) });
  // the second tick falls between the row read again and the first tick's end: the window's story is held back for that
  const hold = {}, story = `/api/state/story/${id}`;
  const page = await openPage(t, await w.server(), `/new?story=${id}`, { storage: keyed(), hold });
  await shown(page, "[data-checklist] [data-step]", "the checklist");
  const tick = (n) => part(page, `[data-checklist] [data-step="${n}"] [data-control="step-tick"]`).click();
  let release;
  hold[story] = new Promise((done) => { release = done; });
  const seen = page.requests.length;
  tick(1);
  await page.until(() => page.requests.slice(seen).some((one) => one.path === story), 9000, "the story read again");
  tick(2);
  await page.until(() => page.writes().length === 2, 9000, "the second tick sent");
  release();
  await page.until(() => parts(page, "[data-checklist] [data-step][data-done]").length === 2, 9000, "both done");
  await page.until(() => parts(page, "[data-checklist] [data-undo]").length === 2, 9000, "Undo on both");
});

test("part C: a job card for part B marks that line 'now', without the agent", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Two parts");
  w.move(id, "building", { branch: "feature/parts" });
  w.patch(id, { steps: [task(1, "Part A: the head"), task(2, "Part B: the text"), ticked(3, "Nobody says")] });
  H.lib("story", "cards.js").saveCard(w.store.dir, id, "# Job card: part B\n## Problem\nx", { for: "builder" });
  w.agents([{ role: "builder", job: `#${id} Two parts`, agentId: "a1", since: ago(5) }]);
  const page = await windowOf(t, await w.server(), id);
  await shown(page, "[data-checklist] [data-step]", "the checklist");
  const line = (n) => words(part(page, `[data-checklist] [data-step="${n}"]`));
  assert.match(line(2), /Part B, now/);
  assert.doesNotMatch(line(2), /builder/);
  assert.match(line(1), /Part A, next/);
  assert.doesNotMatch(line(3), /ticked|by you|builder/i, "neither a commit nor 'by you': nothing is said");
});

/** 60 entries over two days, five equal holds today, two decisions, and two agent runs */
function storied(w) {
  const id = w.add("Long history");
  const entry = (at, type, words_, extra = {}) => ({ at, by: "claude", type, kind: type, text: words_, ...extra });
  w.patch(id, { log: [
    ...Array.from({ length: 60 }, (_, n) => entry(clock(3, 9, n), "note", `Plain entry ${n}`)),
    ...Array.from({ length: 5 }, (_, n) => entry(clock(2, 10, n), "hold", "Held for the sale")),
    entry(clock(2, 11), "decision", "Keep three", { source: "Yes, keep three" }),
    entry(clock(2, 12), "decision", "Card is fine", { source: "orchestrator; card review" })] });
  const file = path.join(w.dir, "runs.jsonl");
  const row = (agentId, extra) => JSON.stringify({ kind: "agent", role: "builder", story: id, agentId, at: clock(2, 13), seconds: 60, tokens: { input: 10, output: 5 }, outcome: "DONE", ...extra });
  fs.writeFileSync(file, `${row("new", { line: "DONE: the panel is built" })}\n${row("old")}\n`);
  return id;
}

test("part C: History starts on main points, yours say 'You decided', repeats are one line; Everything adds all entries and the agent runs' words", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = storied(w);
  const page = await windowOf(t, await w.server(), id);
  assert.ok(!part(page, '[data-tab="runs"]'), "no Runs tab");
  await tab(page, "history");
  await shown(page, '[data-history-switch="main"]', "the switch");
  assert.equal(part(page, '[data-history-switch="main"]').getAttribute("aria-pressed"), "true");
  const history = () => text(page, "[data-win-history]");
  assert.match(history(), /You decided.*?Keep three|Keep three.*?You decided/);
  assert.match(history(), /5 times since \d\d:\d\d/);
  assert.equal((history().match(/You decided/g) ?? []).length, 1, "not the orchestrator's");
  assert.match(history(), /Card is fine/);
  assert.doesNotMatch(history(), /Plain entry/);
  assert.match(text(page), /\d+ main points of \d+/);
  part(page, '[data-history-switch="all"]').click();
  await page.until(() => /Plain entry/.test(history()), 6000, "everything");
  assert.equal((history().match(/Plain entry/g) ?? []).length, 8, "8 entries of a day, then more");
  assert.match(history(), /52 more/);
  assert.match(history(), /DONE: the panel is built/);
  assert.match(history(), /no words kept/);
  assert.ok(parts(page, "[data-history-day]").length >= 2, "grouped by day");
});

test("part C: the facts of the history are not cut at 50", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Many facts");
  for (let n = 0; n < 55; n += 1) w.fact(id, "built", {}, 600 - n * 5);
  const body = H.json(await H.ask(await w.server(), `/api/state/story/${id}`));
  assert.equal(body.facts.filter((one) => one.kind === "built").length, 55);
});
