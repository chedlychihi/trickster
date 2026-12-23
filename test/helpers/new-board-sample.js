// The sample project and the page's small tools for the new Board's tests (docs/specs/new-dashboard.md, part 3, #939). Built on fixture() of
// dashboard-live.js: stories 1 Cart total, 2 a title that is markup (a question waits), 3 Search page (a builder works on it), 4 Release notes.
//   THE HOOKS the tests read (the builder gives the page these `data-` names; a visible word is read as a person reads it):
//   needs      [data-needs] the section; [data-need="<story id>"] a row, data-kind (question, look, round cap, ...), data-state open | answered | failed;
//              in a row: <details> that starts closed, [data-answer-text] a text field, a control [data-control="<id>"] (the table's ids), [data-undo] Undo,
//              [data-reason] the words of a refusal; [data-count="needs"] a number (the menu's item, the section's head); [data-sub] the head's sentence;
//              document.title holds the number; [data-why] the one line that says why the controls are off; [data-jump] "n finished since you left"
//   strips     [data-strip="plan|checks|agents"] a <details> each, its summary says its state; [data-track] a plan track; [data-lane] a part of the running check
//   board      [data-columns] > [data-column="<stage>"] (head [data-column-head], cards [data-card="<id>"] with [data-card-title], [data-card-agent],
//              [data-card-steps], [data-card-place]; the card is or holds an <a href="/story/<id>">) | [data-rail] with data-stages="spec tests" and an aria-label
//   tools      input[data-search] (the address holds q), [data-search-results] > [data-result="<id>"], [data-filter="needs|failed|risky"] (the address holds f)
//              a round-cap row's four answers: [data-control="round-cap"][data-answer="more|accept|split|drop"]
//   done       [data-done] > [data-done-range="since|7d|all"] (aria-pressed), [data-day] groups of [data-done-item="<id>"] with [data-done-title],
//              [data-done-sum] the line of numbers; the browser keeps when the owner last looked (per project) for "since you left"
//   dialog     [data-dialog] with [data-confirm] and [data-cancel] (a question before a stop)
//   loading    [data-skeleton] > [data-skeleton-strip] (its name), [data-skeleton-column], [data-skeleton-rail]
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { fixture, placeAll, serve, ask, json, lib, TOKEN, EVIL } = require("./dashboard-live");
const { legacyMove } = require("./stage-moves");
const { openPage } = require("./new-page");

const ago = (ms) => new Date(Date.now() - ms).toISOString();
const keyed = () => new Map([["trickster-key", TOKEN]]); // a browser that holds the dashboard's key
// `why`: a fixture story may join a planned feature (#1093 asks for a reason)
const patch = (where, id, fields) => { const r = where.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === id ? { ...one, ...fields } : one)) } }), { why: "fixture" }); assert.equal(r.status, 200, JSON.stringify(r.error)); };
// `track`: an owner filing into that track; `unplaced`: an owner filing while no track is active. Neither: an agent filing (General)
const add = (where, fields, track, unplaced) => where.store.change((list) => lib("story", "stories.js").addStory(list, { doneWhen: ["x"], ...fields }, { by: "you" }), track || unplaced ? { placement: { agent: false, track } } : {}).item;

/** Two things wait (the question of 2 and the look of 5); cards: 1 and 2 in To do, 3 in Building, 5 in Your look, 6 (a long title) in To do; 4 is Done */
function sample(t, options = {}) {
  const where = fixture(t, options);
  fs.rmSync(path.join(where.dir, "checks"), { recursive: true, force: true }); // no red check row
  legacyMove(where.store, 4, "done");
  const look = add(where, { title: "Look thing", kind: "feature" }, undefined, true);
  legacyMove(where.store, look.id, "look", { branch: "feature/a-5-look", pr: 13 });
  const long = add(where, { title: "A very long technical name for a story that goes on and on and on past sixty characters", kind: "chore" }, undefined, true);
  patch(where, 1, { short: "Cart", details: "The cart shows its total. Then more words that do not show." });
  if (options.placed !== false) placeAll(where); // placed: false keeps the plain plan of the plan-strip tests
  return { where, ids: { question: 2, look: look.id, long: long.id } };
}
/** A page of the sample, with the key (or none), opened and drawn: waits for the Board's own section */
async function board(t, dashboard, { key = true, storage, address = "/new" } = {}) {
  const page = await openPage(t, dashboard, address, { storage: storage ?? (key ? keyed() : new Map()) });
  await page.until(() => page.$("[data-columns]"), 6000, "the Board"); // the Needs you section stands only when something waits (#965)
  return page;
}
const row = (page, id) => page.$(`[data-need="${id}"]`);
const count = (page) => Number(page.$("[data-menu] [data-count=\"needs\"]")?.textContent.trim() || 0);
const words = (el) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
/** The state the server gives now, and its needs list */
const stateOf = async (dashboard) => json(await ask(dashboard, "/api/state"));
/** Types into a field the way a person does: the value, then the input event */
function type(page, el, value) { el.value = value; el.dispatchEvent(new (page.doc.defaultView.Event)("input", { bubbles: true })); }
/** Opens a row the way a click on its head does */
const openRow = (page, id) => { const el = row(page, id); assert.ok(el, `row ${id} is there`); if (!el.hasAttribute("open")) el.querySelector("summary").click(); return el; };
const answerQuestion = (page, id, text) => { const el = openRow(page, id); type(page, el.querySelector("[data-answer-text]"), text); el.querySelector('[data-control="answer"]').click(); };

module.exports = { sample, board, row, count, words, stateOf, type, openRow, answerQuestion, keyed, patch, add, ago, serve, ask, json, lib, fixture, legacyMove, TOKEN, EVIL, openPage };
