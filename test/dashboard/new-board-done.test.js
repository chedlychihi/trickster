// Journey new-board (third file), part 3 of docs/specs/new-dashboard.md (#939, value 5): Done under the Board, by day in plain words, "since
// you left" as the first choice, and the line of numbers; the head's link "n finished since you left" leads there. The hooks are listed in
// test/helpers/new-board-sample.js; the numbers are the server's (`numbers` of /api/state, data spec value 1).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { sample, board, words, patch, serve, ago, fixture, legacyMove, EVIL, keyed } = require("../helpers/new-board-sample");
const { seeDone } = require("../helpers/light"); // finished rows are asked for when Done is seen (#1175)

const items = (page) => page.$$("[data-done-item]").map((one) => Number(one.getAttribute("data-done-item")));
const finish = (where, id, doneAt) => { legacyMove(where.store, id, "done"); patch(where, id, { doneAt }); };

test("Done lists what was finished since the last visit, by day, in plain words; the head's link leads to it", { timeout: 120000 }, async (t) => {
  const { where } = sample(t); // 4 is finished before anyone looked
  patch(where, 4, { doneAt: ago(3 * 3600000) });
  const storage = keyed(); // one browser, two visits
  const dashboard = await serve(t, where.main);
  const one = await board(t, dashboard, { storage });
  one.close();
  finish(where, 1, new Date(one.clock.t + 1000).toISOString()); // finished while the owner was away
  const page = await board(t, dashboard, { storage });
  assert.equal(words(page.$("[data-jump]")), "1 finished since you left", "the head's link");
  assert.equal(page.$('[data-done-range="since"]').getAttribute("aria-pressed"), "true", "'since you left' is the first choice");
  await seeDone(page);
  assert.deepEqual(items(page), [1], "only what came after the last visit");
  assert.match(words(page.$("[data-done] [data-day]")), /^Today\b/, "a day in plain words");
  assert.equal(words(page.$("[data-done-item=\"1\"] [data-done-title]")), "Cart", "the short title");
  page.$("[data-jump]").click();
  assert.equal(page.doc.scrolledTo, page.$("[data-done]"), "the page goes to Done");
  page.$('[data-done-range="7d"]').click();
  await page.until(() => items(page).length === 2, 6000, "the last 7 days");
  assert.deepEqual(items(page), [1, 4], "the last 7 days, newest first");
  assert.equal(page.$('[data-done-range="7d"]').getAttribute("aria-pressed"), "true");
  assert.equal(page.$('[data-done-range="since"]').getAttribute("aria-pressed"), "false");
});

test("when nothing was finished since the last visit Done says so and offers the last 7 days; the head has no link", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  patch(where, 4, { doneAt: ago(3 * 3600000) });
  const storage = keyed();
  const dashboard = await serve(t, where.main);
  (await board(t, dashboard, { storage })).close();
  const page = await board(t, dashboard, { storage });
  assert.equal(page.$("[data-jump]"), null, "no link for nothing");
  page.see(page.$("[data-done]"));
  await page.until(() => /Nothing finished since you left/.test(words(page.$("[data-done]"))), 6000, "the empty Done, after the answer");
  page.$('[data-done] [data-done-range="7d"]').click();
  await page.until(() => items(page).length === 1, 6000, "the last 7 days");
  assert.deepEqual(items(page), [4]);
});

test("the line of numbers: finished, agent runs and the problems the reviewers caught, from the server's numbers", { timeout: 120000 }, async (t) => {
  const where = fixture(t);
  finish(where, 1, ago(10 * 60000));
  finish(where, 2, ago(3 * 86400000));
  finish(where, 3, ago(20 * 86400000));
  const row = (role, outcome, age, n) => JSON.stringify({ kind: "agent", role, story: 3, agentId: `n${n}`, at: ago(age), seconds: 5, tokens: null, outcome });
  const rows = [...Array.from({ length: 5 }, (_, n) => row("builder", "DONE", 3600000, n)), row("builder", "BLOCKED", 3600000, 5), row("card-reviewer", "CHANGES", 7200000, 6), row("security-reviewer", "BLOCKED", 7200000, 7), row("builder", "DONE", 10 * 86400000, 8)];
  fs.writeFileSync(path.join(where.dir, "runs.jsonl"), `${rows.join("\n")}\n`);
  const page = await board(t, await serve(t, where.main));
  page.$('[data-done-range="7d"]').click();
  await seeDone(page);
  assert.deepEqual(items(page), [1, 2], "the two of the last 7 days, newest first");
  const line = words(page.$("[data-done-sum]"));
  assert.match(line, /2 finished/);
  assert.match(line, /8 agent runs/, "every run of the week, a builder's blocked one too");
  assert.match(line, /2 problems caught/, "only the reviewers' CHANGES and BLOCKED");
  assert.equal(page.$$("[data-day]").length, 2, "two days: today and the one before");
  assert.equal(words(page.$("[data-done-item=\"2\"] [data-done-title]")), `${EVIL} title`, "a title with markup is text");
  assert.equal(page.$("img"), null);
});
