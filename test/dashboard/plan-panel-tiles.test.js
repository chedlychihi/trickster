// Journey plan-panel-tiles (docs/specs/plan-panel.md, parts C and D, values 5 and 6, #1096): what waits, what drifted, what joined and what
// is finished, as four lists of the open Plan (the look and the sizes: docs/specs/board-look.md, #965). A real server; the built file in a
// page without a browser (icons, colours and heights are screenshot checks).
// HOOKS: [data-list="needs|drift|detours|done"], its count in the group line's <em>; [data-gap] a row of Drift; [data-command] a command
// whose copy was refused; [data-gaps] "n drift" on the Plan row. The section [data-needs] stays while the Plan is open.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board, words, count, serve, patch, stateOf, ago, keyed, openPage, openRow, answerQuestion, type, row, legacyMove, EVIL } = require("../helpers/new-board-sample");
const { placeAll } = require("../helpers/dashboard-live");
const S = require("../helpers/plan-panel-sample");
const { drawn } = require("../helpers/drawn-heights");
const { intoTrack, waitingSample, driftSample, batchSample, shortSample, panel, LONG_ASK, NAME } = require("../helpers/plan-tiles-sample");

const { bare, make, finish, planOf, rowWith, openPlan, writePlan, track, DAY } = S;
const tile = (page, name) => page.$(`[data-list="${name}"]`);
const LISTS = ["now", "needs", "drift", "done", "detours", "next", "tracks"];
const tiles = (page) => [...page.$$("[data-list]")].map((el) => el.getAttribute("data-list")).filter((name) => LISTS.includes(name));
const tileCount = (page, name) => words(tile(page, name)?.querySelector(".gl em"));
const hidden = (page) => Boolean(page.$("[data-needs]").closest("[hidden]"));
const no = (id) => new RegExp(`#${id}(?!\\d)`);
const press = (box, text) => [...box.querySelectorAll("a, button")].find((one) => words(one) === text).click();
const gapRows = (page) => [...tile(page, "drift").querySelectorAll("[data-gap]")];
const HOMELESS = /without a home/;
const copyOf = (el) => el.querySelector(".p-copy");
test("open, the Plan's Needs you tile has the same rows and count and the Needs you section stays; its draft is kept", { timeout: 120000 }, async (t) => {
  const s = waitingSample(t);
  for (const title of ["No home one", "No home two"]) make(s.where, title);
  const page = await board(t, await serve(t, s.where.main));
  await page.until(() => page.$('[data-strip="plan"] summary'), 6000, "the Plan row");
  const block = page.$("[data-needs]");
  assert.equal(hidden(page), false, "closed Plan: today's block");
  const field = openRow(page, 2).querySelector("[data-answer-text]");
  type(page, field, "half an answer");
  openPlan(page);
  await page.until(() => tile(page, "needs"), 6000, "the Needs you tile");
  assert.equal(hidden(page), false, "Needs you stays while the Plan is open (#965)");
  assert.ok(page.$("[data-needs]") === block);
  // question, look, check and two proposal rows; a story in no track is no gap (#1192)
  assert.equal(tileCount(page, "needs"), "5");
  assert.equal(count(page), 5, "the menu badge");
  assert.match(page.doc.title, /^\(5\) /);
  assert.match(words(page.$("[data-sub]")), /^5 things need you$/);
  assert.equal(words(page.$('[data-needs] [data-count="needs"]')), "5");
  const all = words(tile(page, "needs"));
  for (const id of [2, s.look, s.two, s.one]) assert.match(all, no(id));
  assert.match(all, /The newest check is red/);
  assert.doesNotMatch(all, HOMELESS);
  openPlan(page);
  await page.until(() => !hidden(page), 6000, "the block back after the Plan closes");
  assert.equal(page.$('[data-need="2"] [data-answer-text]').value, "half an answer");
});

test("a Needs you row has the block's word on its button and its full text on hover", { timeout: 120000 }, async (t) => {
  const s = waitingSample(t);
  const { dashboard, page } = await panel(t, s.where);
  const box = tile(page, "needs");
  for (const [text, word] of [[no(2), "Answer"], [no(s.look), "Look"], [/The newest check is red/, "Open"], [/2 proposals to review/, "Review"], [/1 proposal to review/, "Review"]]) {
    assert.ok(rowWith(box, text, word), `a row ${text} with "${word}"`);
  }
  assert.match(words(rowWith(box, /2 proposals to review/, "Review")), no(s.two));
  const question = rowWith(box, no(2), "Answer");
  assert.ok(S.titled(question, s.full), "the whole title on hover");
  assert.ok(S.titled(question, LONG_ASK), "the whole question on hover");
  assert.equal(box.querySelector("img"), null, "a title is text");
  const list = (await stateOf(dashboard)).status.needsList.filter((one) => one.kind === "proposal");
  assert.deepEqual(list.map((one) => [one.id, one.count]).sort((a, b) => a[0] - b[0]), [[s.two, 2], [s.one, 1]]);
  assert.match(words(page.$(`[data-need="${s.two}"]`)), /2 proposals to review/, "the block says it too");
});

test("an answered row says so in the tile with Undo, and a refused answer shows the reason", { timeout: 120000 }, async (t) => {
  const s = waitingSample(t);
  const page = await board(t, await serve(t, s.where.main));
  await page.until(() => page.$('[data-strip="plan"] summary'), 6000, "the Plan row");
  answerQuestion(page, 2, "Use the red one");
  openPlan(page);
  await page.until(() => tile(page, "needs"), 6000, "the Needs you tile");
  const answered = () => rowWith(tile(page, "needs"), no(2), "Undo");
  assert.ok(answered(), "the row has Undo");
  assert.match(words(answered()), /Answered/);
  assert.equal(tileCount(page, "needs"), "4");
  press(answered(), "Undo");
  await page.until(() => rowWith(tile(page, "needs"), no(2), "Answer"), 6000, "the row back");
  assert.equal(row(page, 2).getAttribute("data-state"), "open");
  assert.equal(tileCount(page, "needs"), "5");
  answerQuestion(page, 2, "Use the red one");
  page.drop(20); // the page does not hear of the change: it sends the old updatedAt
  patch(s.where, 2, { updatedAt: new Date(Date.now() + 5000).toISOString() });
  await page.advance(8500);
  await page.until(() => /changed since/.test(words(tile(page, "needs"))), 6000, "the server's reason in the tile");
  const refused = rowWith(tile(page, "needs"), /changed since/, "Answer");
  const reason = refused.querySelector("[data-reason]");
  assert.equal(reason.getAttribute("title"), words(reason), "the whole reason on hover");
  assert.doesNotMatch(words(refused), /Which of the two/, "the reason stands in place of line 2");
  assert.equal(tileCount(page, "needs"), "5");
});

test("a story in no track or in General is no gap (#1192): n gaps counts the Drift rows, an idea counts nowhere and drift marks no card", { timeout: 120000 }, async (t) => {
  const s = driftSample(t);
  const loose = make(s.where, "No track at all"), general = make(s.where, "Filed in General");
  intoTrack(s.where, "general", general);
  patch(s.where, s.outside, { details: "" }); // two gaps: no description, outside the batch
  const idea = make(s.where, "Sleeping idea", { inbox: true, details: "" });
  const { dashboard, page } = await panel(t, s.where);
  assert.equal(count(page), 0);
  assert.doesNotMatch(words(tile(page, "needs")), HOMELESS);
  const block = words(page.$("[data-needs]"));
  assert.doesNotMatch(block, HOMELESS);
  for (const id of [s.merged, s.bareOne, s.outside, loose, general]) assert.doesNotMatch(block, no(id), "no drift row in the block");
  assert.equal(gapRows(page).length, 3);
  assert.equal(tileCount(page, "drift"), "1 not in the plan, 2 without a description");
  assert.match(words(page.$('[data-strip="plan"] summary [data-gaps]')), /^, 3 drift$/);
  const drift = words(tile(page, "drift"));
  assert.equal(gapRows(page).filter((el) => no(s.outside).test(words(el))).length, 2, "a story with two gaps has two rows");
  for (const id of [loose, general, idea]) assert.doesNotMatch(drift, no(id));
  assert.doesNotMatch(words(tile(page, "needs")), /Sleeping idea/);
  for (const id of [s.merged, s.bareOne, s.outside, loose, general]) assert.notEqual(page.$(`[data-card="${id}"]`)?.getAttribute("data-edge"), "needs", `card #${id}`);
  assert.equal(words(page.$('[data-filter="needs"]')), "Needs you0", "the filter counts no drift row");
  const rows = (await stateOf(dashboard)).status.needsList.filter((one) => one.kind === "drift");
  for (const id of [s.bareOne, s.outside]) assert.ok(rows.some((one) => one.id === id && one.gap), `the drift row of #${id} names its gap`);
  assert.ok(!rows.some((one) => one.id === s.merged), "a merged story stands in Done, not in Drift (#1194)");
});

test("Drift counts its kinds, lists them in order, and a refused copy leaves the command selectable and says so", { timeout: 120000 }, async (t) => {
  const s = driftSample(t);
  const { dashboard, page } = await panel(t, s.where); // the fake page has no clipboard: every copy is refused
  assert.deepEqual(tiles(page).slice(0, 3), ["now", "needs", "drift"]);
  await page.until(() => page.$("[data-plan-goal]"), 6000, "the rest of the panel");
  assert.ok(page.$('[data-section="agents"]').compareDocumentPosition(tile(page,"drift")) & 4, "agents and reports stand before the Plan");
  const listed = (await stateOf(dashboard)).status.needsList.filter((one) => one.kind === "drift");
  assert.deepEqual(Object.fromEntries(listed.map((one) => [one.id, one.gap])), { [s.bareOne]: "no-description", [s.outside]: "outside-batch" });
  const rowOf = (id) => gapRows(page).find((el) => no(id).test(words(el)));
  assert.equal(tileCount(page, "drift"), "1 not in the plan, 1 without a description");
  assert.deepEqual(gapRows(page).map((el) => el.getAttribute("data-gap")), ["outside-batch", "no-description"]);
  assert.equal(tile(page, "drift").querySelector("[data-fix]"), null, "each row has its own command");
  for (const [id, line] of [[s.outside, "somebody works on it, but it is not in the plan"], [s.bareOne, "nobody wrote what it is for"]]) {
    const el = rowOf(id), command = id===s.outside ? `Take story ${id} into the plan, or put it on hold.` : `Write down what story ${id} is for.`;
    assert.match(words(el), new RegExp(`#${id} · ${line}`));
    assert.equal(copyOf(el).getAttribute("title"), command, "the whole plain-language fix");
    assert.doesNotMatch(words(el), /Replace the <…> words first/);
  }
  copyOf(rowOf(s.outside)).click();
  await page.until(() => /did not allow copying/.test(words(tile(page, "drift"))), 6000, "the refusal said under the row");
  const shown = tile(page, "drift").querySelector("[data-command]");
  assert.equal(shown.textContent, `Take story ${s.outside} into the plan, or put it on hold.`);
  assert.equal(shown.getAttribute("tabindex"), "0", "the command stays selectable");
});

test("a gap alone leaves a Plan row that opens on Needs you and Drift", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  patch(where, 2, { needs: null });
  for (const id of [1, 2, 3, 4]) finish(where, id);
  make(where, "Wordless story", { details: "" });
  const { page } = await panel(t, where);
  assert.match(words(page.$('[data-strip="plan"] summary')), /no line set/);
  assert.match(words(page.$('[data-strip="plan"] summary [data-gaps]')), /^, 1 drift$/);
  assert.deepEqual(tiles(page), ["now", "needs", "drift", "next", "tracks"]);
});

test("a failing Plan read keeps the Needs you and Drift lists and offers Try again", { timeout: 120000 }, async (t) => {
  const s = driftSample(t);
  const failed = Promise.reject(new TypeError("fetch failed"));
  failed.catch(() => {});
  const { page } = await panel(t, s.where, { hold: { "/api/plan": failed } });
  await page.until(() => page.$('[data-strip="plan"] [data-retry]'), 6000, "Try again");
  assert.equal(gapRows(page).length, 2);
  assert.deepEqual(tiles(page), ["now", "needs", "drift", "next", "tracks"]);
});

test("#1346 A: in the order Now, Needs you, Drift, Done, Detours, Next, Detours and Done list what joined and what finished, newest first, every one with the full count", { timeout: 120000 }, async (t) => {
  const s = batchSample(t);
  const { dashboard, page } = await panel(t, s.where);
  await page.until(() => tile(page, "detours") && tile(page, "done"), 6000, "the Detours and Done lists");
  assert.deepEqual([...page.$$('[data-strip="plan"] [data-list]')].map((el) => el.getAttribute("data-list")).slice(0, 6), ["now", "needs", "drift", "done", "detours", "next"]);
  const body = await planOf(dashboard), plan = (await stateOf(dashboard)).plan;
  assert.deepEqual([plan.detoursTotal, plan.doneTotal, plan.mergedTotal], [13, 13, 12]);
  assert.deepEqual(body.detours.map((one) => one.short), [NAME("Detour", 2), ...[13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 1].map((n) => NAME("Detour", n))]);
  assert.equal(body.detours[0].why, "the second reason");
  assert.ok(Number.isFinite(Date.parse(body.detours[0].at)));
  assert.deepEqual(body.done.map((one) => one.short), [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => NAME("Finished", n)));
  assert.deepEqual(body.done.slice(0, 2).map((one) => one.pr ?? null), [null, 612]);
  const detours = words(tile(page, "detours")), done = words(tile(page, "done"));
  assert.equal(tileCount(page, "detours"), "13");
  assert.equal(tileCount(page, "done"), "13 stories");
  const inOrder = (text, names) => names.map((name) => text.indexOf(name));
  for (const [text, names] of [[detours, body.detours.map((one) => one.short)], [done, body.done.map((one) => one.short)]]) {
    const found = inOrder(text, names);
    assert.ok(found.every((place, n) => place >= 0 && (!n || place > found[n - 1])), `newest first: ${text}`);
    assert.match(text, /\d+ more$/, "the footer counts the cut rows");
  }
  assert.doesNotMatch(detours, /Left again/);
  assert.match(detours, /the second reason/);
  assert.ok(S.titled(tile(page, "detours"), `${NAME("Detour", 13)}, in full`) && S.titled(tile(page, "done"), `${NAME("Finished", 13)}, in full`), "the full title on hover");
  assert.equal(detours.split("Detour 02").length, 2, "joined twice shows once");
  assert.match(done, /Done in this plan ?13 stories/);
  assert.match(done, /PR 612 · 3 h ago/, "the PR, then when it was done");
  assert.doesNotMatch(done, /Detour|Old finish|Dropped story|Moved story/);
  assert.ok([...tile(page, "done").querySelectorAll("a")].some((one) => /612/.test(words(one))), "the PR number is a link");
});

/** How many rows a short list shows, by its height over rows drawn 80 px high, and what its footer says */
const shown = (page, name) => Number(/(\d+)px/.exec(tile(page, name).querySelector(".scroll").style.maxHeight)[1]) / 80;
const foot = (page, name) => words(tile(page, name).querySelector("[data-list-foot]"));
const more = (page, name) => tile(page, name).querySelector("[data-list-foot] button").click();
const becomes = (page, name, rows, said) => page.until(() => { page.resize(); return shown(page, name) === rows && said.test(foot(page, name)); }, 6000, `${name}: ${rows} rows, ${said}`);

test("#1346 A: 'n more' grows a list of the Plan to 12, 'Show less' goes back and counts the rows below; 6 rows show all, no 'Back to top'", { timeout: 120000 }, async (t) => {
  drawn(t);
  const { page } = await panel(t, shortSample(t, { done: 6, detours: 31 }).where);
  await page.until(() => tile(page, "done") && tile(page, "detours"), 6000, "the lists");
  await becomes(page, "detours", 5, /^26 more$/);
  await becomes(page, "done", 6, /^$/); // one row is never hidden
  for (const [rows, said] of [[12, /^Show less ?19 more, scroll$/], [5, /^26 more$/]]) {
    more(page, "detours");
    await becomes(page, "detours", rows, said);
    assert.equal(shown(page, "done"), 6, "the other list stays");
    assert.doesNotMatch(words(page.doc.body), /Back to top/);
  }
});

test("an open panel reads again when a story without a track finishes; markup in a title is text", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  patch(where, 2, { needs: null });
  for (const id of [1, 3, 4]) finish(where, id, { at: ago(10 * DAY) });
  placeAll(where);
  const late = make(where, `${EVIL} finished late`);
  const { page } = await panel(t, where);
  await page.until(() => tile(page, "detours") && tile(page, "done"), 6000, "the Detours and Done lists");
  for (const [name, said] of [["detours", /None/], ["done", /Nothing finished yet/]]) {
    assert.equal(tileCount(page, name), "");
    assert.match(words(tile(page, name)), said);
  }
  finish(where, late, { pr: 700, at: new Date().toISOString() });
  await page.untilAdvancing(() => words(tile(page, "done")).includes("finished late"), 40, "Done to read again");
  assert.equal(tileCount(page, "done"), "1 story");
  assert.ok(words(tile(page, "done")).includes(EVIL), "the title as text");
  assert.equal(page.$('[data-strip="plan"] img'), null);
});

test("empty Needs you and Drift lists say so, and with no line there is no Detours or Done", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  patch(where, 2, { needs: null });
  for (const id of [1, 2, 3, 4]) finish(where, id);
  writePlan(where, { tracks: [track("shop", "Shop", [])] });
  const { page } = await panel(t, where);
  await page.until(() => !page.pending(), 6000, "the panel's reads");
  assert.deepEqual(tiles(page), ["now", "needs", "drift", "next", "tracks"]);
  assert.equal(tileCount(page, "needs"), "");
  assert.equal(tileCount(page, "drift"), "");
  assert.match(words(tile(page, "needs")), /Nothing waits/);
  assert.match(words(tile(page, "drift")), /None/);
  assert.equal(page.$("[data-gaps]"), null, "no gap chip at 0");
});
