// Journey new-titles, Part A of docs/features/screens.md (#965, value 1; owner 15-12): every title on every screen is the story's short
// title; a story with none shows its title cut at a word (cutTitle of scripts/story/short.js, 60 characters) and the full title on hover (the
// element's `title` attribute); the second line of a card is the first sentence of the details and never the title again. A real server over
// the sample project of test/helpers/new-board-sample.js (a folder with spaces and non-ASCII letters); the built file in a page without a browser.
// The fill itself (`story short --list`, `--set-file`) is in test/unit/story-short-batch.test.js.
//
// THE HOOKS the tests read (the builder gives the page these `data-` names; the existing ones stay):
//   Board card   [data-card="<id>"] [data-card-title] (no second line: #965)
//   needs row    [data-need="<id>"] [data-title]               (new)
//   Done row     [data-section="done"] [data-line="<id>"] a: the whole title, the style cuts it (docs/features/screens.md, #1194)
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
const { world: liveWorld, stateOf } = require("../helpers/board-live-sample");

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
  await seeDone(home); // the finished rows come when Done is seen (#1175)
  await home.until(() => home.$('[data-section="done"] [data-line="7"] a'), 6000, "the finished story in the Done section");
  found.done = home.$('[data-section="done"] [data-line="7"] a');
  found.idea = home.$('[data-idea="8"] [data-title]');
  const win = await windowOf(t, dashboard, 6);
  found.window = win.$("[data-story-window] [data-title]");
  const checks = await openPage(t, dashboard, "/checks", { storage: keyed() });
  await checks.until(() => checks.$("[data-checks]") && checks.$('[data-story="6"] .sl-a'), 6000, "the Checks page with the run");
  found.run = checks.$('[data-story="6"] .sl-a');
  return found;
}
const FULL = { card: LONG, need: LONG, done: LONG_DONE, idea: LONG_IDEA, window: LONG, run: LONG };

test("a story with a short title shows it on the card, the needs row, the Done list, an idea's card, the story window and the Checks list", { timeout: 120000 }, async (t) => {
  const { dashboard } = await project(t, { short: true });
  const found = await screens(t, dashboard);
  const expected = { card: SHORT[6], need: SHORT[6], done: SHORT[7], idea: SHORT[8], window: LONG, run: SHORT[6] }; // the window heads with the whole title (#1186)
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
    assert.equal(words(title), row.title); // a card holds it whole, the style cuts it (docs/features/screens.md, "Title")
    assert.equal(title.getAttribute("title"), row.title);
  }
});

test("#1346 C: a story with no short title shows it whole on every screen, and on hover", { timeout: 120000 }, async (t) => {
  const { dashboard } = await project(t);
  const found = await screens(t, dashboard);
  for (const [screen, el] of Object.entries(found)) {
    assert.ok(el, `${screen}: the title element is there (hook not built yet)`);
    assert.equal(words(el), FULL[screen], `${screen}: whole, only the box's edge cuts it`);
    assert.equal(el.getAttribute("title"), FULL[screen], `${screen}: the full title on hover`);
  }
});

test("a card has no description line, and a done story never repeats its title as one", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await project(t);
  patch(where, 5, { details: "A look is waiting. And then more." });
  const home = await board(t, dashboard);
  assert.ok(home.$('[data-card="5"] [data-card-title]'), "the card is there");
  assert.ok(!home.$("[data-card-about]"), "the description stands in the story's window (#965)");
  assert.doesNotMatch(words(home.$('[data-card="5"]')), /A look is waiting/);
  await seeDone(home); // the finished rows come when Done is seen (#1175)
  await home.until(() => home.$('[data-section="done"] [data-line="7"]'), 6000, "the finished story");
  assert.equal(words(home.$('[data-section="done"] [data-line="7"]')).split(LONG_DONE).length, 2, "a done story whose details only repeat its title says it once");
});

test("after the short title is set, the same screens show it instead of the cut", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await project(t);
  const before = await screens(t, dashboard);
  assert.equal(words(before.card), LONG, "before: the whole title");
  for (const [id, text] of Object.entries(SHORT)) patch(where, Number(id), { short: text });
  const after = await screens(t, dashboard);
  for (const [screen, el] of Object.entries(after)) {
    const want = { card: SHORT[6], need: SHORT[6], done: SHORT[7], idea: SHORT[8], window: LONG, run: SHORT[6] }[screen];
    assert.equal(words(el), want, `${screen}: the short title after the fill`);
  }
});

test("#1346 B: a title stored cut comes whole from the details' first line only when that line starts with it; a short ending in … is not used", { timeout: 120000 }, async (t) => {
  const w = liveWorld(t);
  const whole = "Search finds a story by the words of its second paragraph too";
  const cut = w.add("Search finds a story by the words of its…", { details: `${whole}\nMore.` });
  const other = w.add("The cart keeps its total…", { details: "Something else entirely." });
  w.patch(other, { short: "The cart keeps…" });
  const rows = (await stateOf(await w.server())).stories;
  const row = (id) => rows.find((one) => one.id === id);
  assert.equal(row(cut).title, whole);
  assert.equal(row(other).title, "The cart keeps its total…", "the line does not start with it: as stored");
  assert.ok(!String(row(other).short ?? "").endsWith("…"), `a cut short is not used: ${row(other).short}`);
});
