// Journey new-board, part 3 of docs/specs/new-dashboard.md (#939, values 3, 10, 11, 12): what waits for the owner. Two things wait, one is
// answered: the row folds to one line, the count goes down on every page, Undo stands for 8 s and only then one write goes out (at once when
// the page closes); a refused answer names its reason and the row stays; a connection gone and back; a page without the key reads all.
// The sample, the page and the hooks (`data-` names) are in test/helpers/new-board-sample.js; the clock is the fake page's (`advance`).
// The file new-board.test.js is the data journey of #911 and stays; the rest of the Board is in new-board-view.test.js and done-section*.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { sample, board, row, count, words, stateOf, openRow, answerQuestion, patch, serve, keyed, type } = require("../helpers/new-board-sample");

const settled = (page) => page.until(() => page.pending() === 0, 6000, "the page's requests to end");
const states = (page) => Object.fromEntries(page.$$("[data-need]").map((one) => [one.getAttribute("data-need"), one.getAttribute("data-state")]));

test("two things wait: the head, the menu and the tab's title say two, each row starts closed", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const dashboard = await serve(t, where.main);
  assert.equal((await stateOf(dashboard)).status.needsList.length, 2, "the sample: a question and a look");
  const page = await board(t, dashboard);
  assert.deepEqual(states(page), { 2: "open", 5: "open" }, "one row for each thing, in the order of the list: the question, then the look");
  for (const id of [2, 5]) assert.equal(row(page, id).hasAttribute("open"), false, `row ${id} starts closed`);
  assert.equal(count(page), 2, "the menu's number");
  assert.match(words(page.$("[data-sub]")), /2 things need you/);
  assert.match(page.doc.title, /\b2\b/, "the tab's title carries the number");
  assert.equal(page.$$("[data-needs] [data-count=\"needs\"]").every((one) => words(one) === "2"), true, "the same number in the section's head");
});

test("a click in the middle of a row opens its answer; title and number are its only links, and the row takes the keyboard", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const page = await board(t, await serve(t, where.main));
  const head = row(page, 2).querySelector("summary");
  assert.deepEqual(head.querySelectorAll("a").map((a) => a.getAttribute("href")), ["/story/2", "/story/2"]);
  assert.equal(words(head.querySelectorAll("a")[1]), "#2");
  assert.notEqual(head.getAttribute("tabindex"), "-1", "Tab reaches the row");
  head.querySelector(".need-what").click();
  assert.equal(row(page, 2).hasAttribute("open"), true);
});

test("an answer folds the row, the count goes down on every page, nothing is sent for 8 seconds, then one write goes out", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const dashboard = await serve(t, where.main);
  const page = await board(t, dashboard);
  const expect = (await stateOf(dashboard)).stories.find((one) => one.id === 2).updatedAt;
  answerQuestion(page, 2, "Use the red one");
  assert.equal(row(page, 2).getAttribute("data-state"), "answered", "the row folds to one line");
  assert.match(words(row(page, 2)), /Undo/, "the line has Undo");
  assert.equal(row(page, 2).querySelector("[data-answer-text]"), null, "the form is gone from the line");
  assert.equal(count(page), 1, "the menu's number went down at once");
  assert.match(words(page.$("[data-sub]")), /1 thing needs you/);
  assert.match(page.doc.title, /\b1\b/);
  assert.doesNotMatch(page.doc.title, /\b2\b/);
  await page.advance(7000);
  assert.deepEqual(page.writes(), [], "7 s: nothing has gone to the server, so nothing has to be taken back");
  assert.equal(row(page, 2).getAttribute("data-state"), "answered", "the line is still there");
  await page.advance(1500);
  await page.until(() => page.writes().length === 1, 6000, "the one write after 8 s");
  const [write] = page.writes();
  assert.deepEqual([write.method, write.path], ["POST", "/api/stories/2/answer"]);
  assert.deepEqual(write.body, { text: "Use the red one", expect }, "the answer and the story's updatedAt of its row");
  await settled(page);
  await page.until(() => !row(page, 2), 6000, "the line to leave the list once the server has the answer");
  assert.equal(count(page), 1);
  assert.equal(where.store.read().items.find((one) => one.id === 2).needs ?? null, null, "the server holds the answer: the story no longer asks");
  assert.deepEqual((await stateOf(dashboard)).status.needsList.map((one) => one.id), [5]);
});

test("Undo within 8 seconds brings the row back as it was and nothing is ever sent", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const dashboard = await serve(t, where.main);
  const page = await board(t, dashboard);
  answerQuestion(page, 2, "Use the red one");
  await page.advance(3000);
  row(page, 2).querySelector("[data-undo]").click();
  assert.equal(row(page, 2).getAttribute("data-state"), "open", "the row is back");
  assert.equal(count(page), 2, "and the number with it");
  await page.advance(12000);
  assert.deepEqual(page.writes(), [], "no write, now or later");
  assert.match(where.store.read().items.find((one) => one.id === 2).needs, /Answer me/, "the story still asks");
});

test("a page that closes sends what waits at once, and only once", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const dashboard = await serve(t, where.main);
  const page = await board(t, dashboard);
  answerQuestion(page, 2, "Use the red one");
  await page.advance(1000);
  assert.deepEqual(page.writes(), []);
  page.fire("pagehide");
  await page.until(() => page.writes().length === 1, 6000, "the write when the page closes");
  assert.equal(page.writes()[0].path, "/api/stories/2/answer");
  assert.equal(page.writes()[0].keepalive, true, "sent so that closing the page does not cancel it");
  await page.advance(12000);
  assert.equal(page.writes().length, 1, "the timer of 8 s does not send it again");
});

test("a look answered with Yes sends the look after 8 seconds; the story's card is then where the server says", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const dashboard = await serve(t, where.main);
  const page = await board(t, dashboard);
  openRow(page, 5).querySelector('[data-control="look-ok"]').click();
  assert.equal(count(page), 1);
  await page.advance(8500);
  await page.until(() => page.writes().length === 1, 6000, "the look");
  assert.deepEqual([page.writes()[0].path, page.writes()[0].body], ["/api/story/5/look", { verdict: "ok" }]);
  await settled(page);
  const stage = (await stateOf(dashboard)).stories.find((one) => one.id === 5).stage;
  await page.until(() => page.$("[data-card=\"5\"]")?.closest("[data-column]")?.getAttribute("data-column") === stage, 6000, `card 5 in the ${stage} column`);
});

test("a refused answer says why and the row stays as it was", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const dashboard = await serve(t, where.main);
  const page = await board(t, dashboard);
  answerQuestion(page, 2, "Use the red one");
  page.drop(20); // the page does not hear that the story changes meanwhile: it will send the old updatedAt
  patch(where, 2, { updatedAt: new Date(Date.now() + 5000).toISOString() });
  await page.advance(8500);
  await page.until(() => page.writes().length === 1 && row(page, 2)?.getAttribute("data-state") === "failed", 6000, "the refusal to show on its row");
  assert.match(words(row(page, 2).querySelector("[data-reason]")), /changed since/, "the server's own reason, in words");
  assert.equal(row(page, 2).querySelector("[data-answer-text]") !== null, true, "the form is back, so the answer can be sent again");
  assert.equal(count(page), 2, "the count did not go down for an answer that was not taken");
  assert.deepEqual(Object.keys(states(page)), ["2", "5"], "no other row moved");
  assert.equal(page.writes().length, 1, "and the page does not send it again by itself");
});

test("the connection gone: the red line, the rows stay readable, answers are off and say so; back again: they work", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const first = await serve(t, where.main);
  const port = first.address().port;
  const page = await board(t, first);
  const [needs, columns] = [page.$("[data-needs]"), page.$("[data-columns]")];
  assert.ok(columns, "the columns are drawn");
  assert.equal(page.$("[data-why]"), null, "live with a key: nothing to explain");
  await first.close();
  await page.until(() => page.es[0].readyState === 0, 6000, "the connection gone");
  page.doc.log.length = 0;
  await page.advance(16000);
  assert.ok(page.$("[data-lost]"), "the red line");
  assert.equal(page.touched(columns), false, "nothing under it shifted");
  assert.deepEqual(Object.keys(states(page)), ["2", "5"], "the rows stay");
  openRow(page, 2);
  assert.equal(page.$('[data-need="2"] [data-control="answer"]').hasAttribute("disabled"), true, "answers are off");
  assert.match(words(page.$("[data-why]")), /connection/i, "and they say why");
  page.$('[data-need="2"] [data-control="answer"]').click();
  await page.advance(9000);
  assert.deepEqual(page.writes(), [], "an answer pressed with no connection sends nothing");
  await serve(t, where.main, { port });
  await page.untilAdvancing(() => !page.$("[data-lost]") && page.$("[data-need=\"2\"] [data-control=\"answer\"]")?.hasAttribute("disabled") === false, 40, "answers on again");
  assert.equal(page.$("[data-why]"), null, "the line of the reason is gone");
  assert.ok(page.$("[data-needs]") === needs, "the section kept its node");
});

test("a page without the key reads everything; its controls are off with one line that says why, and a click sends nothing", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  const dashboard = await serve(t, where.main);
  const page = await board(t, dashboard, { key: false });
  assert.equal(count(page), 2, "it reads the count");
  assert.ok(page.$("[data-card=\"3\"]") && page.$("[data-strip]"), "the cards and the strips are drawn");
  openRow(page, 2);
  const send = page.$('[data-need="2"] [data-control="answer"]');
  assert.equal(send.hasAttribute("disabled"), true, "the control is off");
  assert.match(words(page.$("[data-why]")), /only look/i, "one line says why: this browser can only look");
  type(page, page.$('[data-need="2"] [data-answer-text]'), "x");
  send.click();
  await page.advance(9000);
  assert.deepEqual(page.writes(), [], "nothing was sent");
  assert.equal(row(page, 2).getAttribute("data-state"), "open", "and the row did not fold");
  assert.equal(page.$("[data-lost]"), null);
  const withKey = await board(t, dashboard, { storage: keyed() });
  assert.equal(withKey.$("[data-why]"), null, "the same page with the key has no such line");
});
