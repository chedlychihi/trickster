// Journey new-titles, Part A of docs/specs/dashboard-complete.md (#965, value 1; owner 15-12): every title on every screen is the story's short
// title; a story with none shows its title cut at a word (cutTitle of scripts/story/short.js, 60 characters) and the full title on hover (the
// element's `title` attribute); the second line of a card is the first sentence of the details and never the title again. A real server over
// the sample project of test/helpers/new-board-sample.js (a folder with spaces and non-ASCII letters); the built file in a page without a browser.
// The fill itself (`story short --list`, `--set-file`) is in test/unit/story-short-batch.test.js.
//
// THE HOOKS the tests read (the builder gives the page these `data-` names; the existing ones stay):
//   Board card   [data-card="<id>"] [data-card-title] (existing), [data-card-about] the second line (none when the details only repeat the title)
//   needs row    [data-need="<id>"] [data-title]               (new)
//   Done list    [data-done-item="<id>"] [data-done-title] (existing), its second line is the <p> after it
//   idea line    [data-idea="<id>"] [data-title]             (a line in the Idea column, #965)
//   story window [data-story-window="<id>"] [data-title]       (new: the heading shows the short title; the window's old `data-win-title`
//                test in new-story-window.test.js ("the full title, not the card's short one") is rewritten by the builder, the full title
//                stays on hover)
//   Checks list  [data-run="<run id>"] [data-title]            (new: the run's name)
// Every one of them carries the cut title's full text in its `title` attribute when it shows a cut or a short title instead of the full one.
const test = require("node:test");
const { seeDone } = require("../helpers/light");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { sample, keyed, patch, add, legacyMove, words, serve, lib, openPage, ago, board } = require("../helpers/new-board-sample");
const { windowOf } = require("../helpers/new-story-window");
const { cutTitle } = require("../../scripts/story/short.js");

const LONG = "A very long technical name for a story that goes on and on and on past sixty characters";
const LONG_DONE = "Another long technical name for a finished story that also goes past sixty characters";
const LONG_IDEA = "An idea with a very long technical name that goes on and on past the sixty characters";
const SHORT = { 6: "Long name", 7: "Finished long", 8: "Idea short" };

/** The sample (1 Cart with a short, 2 markup title with a question, 3 Search page, 4 Release notes done, 5 Look thing, 6 a long title) plus:
 *  6 waits with a question, 7 a long title that is done, 8 a long idea in the Inbox, a check run of story 6; none of 6, 7, 8 has a short */
async function project(t, { short = false } = {}) {
  const { where, ids } = sample(t);
  patch(where, 6, { needs: "Answer me", details: "The long one is first described here. And then more." });
  const done = add(where, { title: LONG_DONE, kind: "fix", details: LONG_DONE });
  legacyMove(where.store, done.id, "done");
  const idea = where.store.change((list) => lib("story", "inbox.js").idea(list, LONG_IDEA, { config: where.store.config, now: Date.now() })).item;
  fs.mkdirSync(path.join(where.dir, "checks"), { recursive: true });
  fs.writeFileSync(path.join(where.dir, "checks", "6000-long.json"), JSON.stringify({ at: ago(60000), story: 6, branch: "feature/a-6-long", lanes: [{ name: "unit", status: "green", seconds: 4, batch: 0 }] }));
  assert.deepEqual([done.id, idea.id], [7, 8], "the sample's numbering");
  if (short) for (const [id, text] of Object.entries(SHORT)) patch(where, Number(id), { short: text });
  return { where, ids, dashboard: await serve(t, where.main) };
}

/** What each screen shows for each of the three stories: [screen, element] */
async function screens(t, dashboard) {
  const found = {};
  const home = await board(t, dashboard);
  found.card = home.$('[data-card="6"] [data-card-title]');
  found.need = home.$('[data-need="6"] [data-title]');
  home.$('[data-done] [data-done-range="all"]')?.click();
  await seeDone(home); // the finished rows come when Done is seen (#1175)
  await home.until(() => home.$('[data-done-item="7"]'), 6000, "the finished story in the Done list");
  found.done = home.$('[data-done-item="7"] [data-done-title]');
  found.idea = home.$('[data-idea="8"] [data-title]');
  const win = await windowOf(t, dashboard, 6);
  found.window = win.$("[data-story-window] [data-title]");
  const checks = await openPage(t, dashboard, "/checks", { storage: keyed() });
  await checks.until(() => checks.$("[data-checks]") && checks.$('[data-run="6000-long"]'), 6000, "the Checks page with the run");
  found.run = checks.$('[data-run="6000-long"] [data-title]');
  return found;
}
const FULL = { card: LONG, need: LONG, done: LONG_DONE, idea: LONG_IDEA, window: LONG, run: LONG };

test("a story with a short title shows it on the card, the needs row, the Done list, an idea's card, the story window and the Checks list", { timeout: 120000 }, async (t) => {
  const { dashboard } = await project(t, { short: true });
  const found = await screens(t, dashboard);
  const expected = { card: SHORT[6], need: SHORT[6], done: SHORT[7], idea: SHORT[8], window: SHORT[6], run: SHORT[6] };
  for (const [screen, el] of Object.entries(found)) {
    assert.ok(el, `${screen}: the title element is there (hook not built yet)`);
    assert.equal(words(el), expected[screen], `${screen}: the short title, never the technical sentence`);
    assert.equal(el.getAttribute("title"), FULL[screen], `${screen}: the full title on hover with a short too`);
  }
});

test("a list with no short titles still reads cleanly, including repeated long details", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await project(t);
  for (const row of where.store.read().items) patch(where, row.id, { short: undefined });
  patch(where, 6, { details: LONG });
  const home = await board(t, dashboard);
  for (const card of home.$$("[data-card]")) {
    const row = where.store.read().items.find((one) => one.id === Number(card.getAttribute("data-card")));
    const title = card.querySelector("[data-card-title]");
    assert.equal(words(title), cutTitle(row.title));
    assert.equal(title.getAttribute("title"), row.title);
  }
  assert.ok(!home.$('[data-card="6"] [data-card-about]'), "a long title repeated in clipped details has no second line");
});

test("a story with no short title shows its title cut at a word, and the full title on hover", { timeout: 120000 }, async (t) => {
  const { dashboard } = await project(t);
  const found = await screens(t, dashboard);
  for (const [screen, el] of Object.entries(found)) {
    assert.ok(el, `${screen}: the title element is there (hook not built yet)`);
    const want = cutTitle(FULL[screen]);
    assert.equal(words(el), want, `${screen}: the title as this screen shows it`);
    assert.equal(el.getAttribute("title"), FULL[screen], `${screen}: the full title on hover`);
  }
});

test("the second line of a card is the first sentence of the details, and is never the title again", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await project(t);
  patch(where, 3, { details: "Search page" }); // details that only say the title again
  patch(where, 5, { details: "A look is waiting. And then more." });
  const home = await board(t, dashboard);
  assert.ok(!home.$('[data-card="1"] [data-card-about]'), "a To do card has no second line (tracks-tidy R6)");
  assert.ok(!home.$('[data-card="6"] [data-card-about]'));
  assert.equal(words(home.$('[data-card="5"] [data-card-about]')), "A look is waiting.", "a card past To do: the first sentence only");
  assert.ok(!home.$('[data-card="3"] [data-card-about]'), "details equal to the title: no second line");
  for (const card of home.$$("[data-card]")) {
    const about = card.querySelector("[data-card-about]");
    if (!about) continue;
    const title = card.querySelector("[data-card-title]");
    assert.notEqual(words(about), words(title), `card ${card.getAttribute("data-card")}: the second line is not the title`);
    assert.notEqual(words(about), title.getAttribute("title") ?? "", `card ${card.getAttribute("data-card")}: nor the full title`);
  }
  home.$('[data-done] [data-done-range="all"]')?.click();
  await seeDone(home); // the finished rows come when Done is seen (#1175)
  await home.until(() => home.$('[data-done-item="7"]'), 6000, "the finished story");
  assert.ok(!home.$('[data-done-item="7"] p'), "a done story whose details only repeat its title has no second line either");
});

test("after the short title is set, the same screens show it instead of the cut", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await project(t);
  const before = await screens(t, dashboard);
  assert.equal(words(before.card), cutTitle(LONG), "before: the cut title");
  for (const [id, text] of Object.entries(SHORT)) patch(where, Number(id), { short: text });
  const after = await screens(t, dashboard);
  for (const [screen, el] of Object.entries(after)) {
    const want = { card: SHORT[6], need: SHORT[6], done: SHORT[7], idea: SHORT[8], window: SHORT[6], run: SHORT[6] }[screen];
    assert.equal(words(el), want, `${screen}: the short title after the fill`);
  }
});
