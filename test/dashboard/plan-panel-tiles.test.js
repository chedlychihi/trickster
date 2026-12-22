// Journey plan-panel-tiles (docs/specs/plan-panel.md, parts C and D, values 5 and 6, #1096): what waits, what drifted, what joined and what
// is finished, as four tiles of the open Plan. A real server; the built file in a page without a browser (icons, colours, the 250 px scroll
// and the one-line command are screenshot checks).
// HOOKS: [data-tile="needs|drift|detours|done"] with [data-tile-count]; [data-gap] a row of the Drift tile, holding its chip, [data-command]
// and the copy control [data-control="copy-command"]; [data-gaps] "n gaps" on the Plan row. The block [data-needs] is hidden with `hidden`.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board, words, count, serve, patch, stateOf, ago, keyed, openPage, openRow, answerQuestion, type, row, legacyMove, EVIL } = require("../helpers/new-board-sample");
const { placeAll } = require("../helpers/dashboard-live");
const S = require("../helpers/plan-panel-sample");
const { intoTrack, waitingSample, driftSample, batchSample, panel, LONG_ASK, NAME } = require("../helpers/plan-tiles-sample");

const { bare, make, finish, planOf, rowWith, openPlan, writePlan, track, DAY } = S;
const tile = (page, name) => page.$(`[data-tile="${name}"]`);
const tiles = (page) => [...page.$$("[data-tile]")].map((el) => el.getAttribute("data-tile"));
const tileCount = (page, name) => words(tile(page, name)?.querySelector("[data-tile-count]"));
const hidden = (page) => Boolean(page.$("[data-needs]").closest("[hidden]"));
const no = (id) => new RegExp(`#${id}(?!\\d)`);
const press = (box, text) => [...box.querySelectorAll("a, button")].find((one) => words(one) === text).click();
const gapRows = (page) => [...tile(page, "drift").querySelectorAll("[data-gap]")];
const homeless = (n) => new RegExp(`${n} stories without a home · needs a track`);
const HOMELESS = /without a home · needs a track/;
test("open, the Plan's Needs you tile stands for the block with the same rows and count; closed, the block is back with its draft", { timeout: 120000 }, async (t) => {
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
  assert.equal(hidden(page), true, "open Plan: the block is only hidden");
  assert.ok(page.$("[data-needs]") === block);
  // question, look, check, two proposal rows and the one homeless row
  assert.equal(tileCount(page, "needs"), "6");
  assert.equal(count(page), 6, "the menu badge");
  assert.match(page.doc.title, /^\(6\) /);
  assert.match(words(page.$("[data-sub]")), /^6 things need you$/);
  assert.equal(words(page.$('[data-needs] [data-count="needs"]')), "6");
  const all = words(tile(page, "needs"));
  for (const id of [2, s.look, s.two, s.one]) assert.match(all, no(id));
  assert.match(all, /The newest check is red/);
  assert.match(all, homeless(2));
  openPlan(page);
  await page.until(() => !hidden(page), 6000, "the block back after the Plan closes");
  assert.equal(page.$('[data-need="2"] [data-answer-text]').value, "half an answer");
});

test("a Needs you row has the block's word on its button and its full text on hover", { timeout: 120000 }, async (t) => {
  const s = waitingSample(t);
  const { dashboard, page } = await panel(t, s.where);
  const box = tile(page, "needs");
  for (const [text, word] of [[no(2), "Answer"], [no(s.look), "Look"], [/The newest check is red/, "Open"], [/2 proposals wait/, "Review"], [/1 proposal waits/, "Review"]]) {
    assert.ok(rowWith(box, text, word), `a row ${text} with "${word}"`);
  }
  assert.match(words(rowWith(box, /2 proposals wait/, "Review")), no(s.two));
  const question = rowWith(box, no(2), "Answer");
  assert.ok(S.titled(question, s.full), "the whole title on hover");
  assert.ok(S.titled(question, LONG_ASK), "the whole question on hover");
  assert.equal(box.querySelector("img"), null, "a title is text");
  const list = (await stateOf(dashboard)).status.needsList.filter((one) => one.kind === "proposal");
  assert.deepEqual(list.map((one) => [one.id, one.count]).sort((a, b) => a[0] - b[0]), [[s.two, 2], [s.one, 1]]);
  assert.match(words(page.$(`[data-need="${s.two}"]`)), /2 proposals wait/, "the block says it too");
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

test("homeless stories are one Needs you row, n gaps counts the Drift rows, an idea counts nowhere and drift marks no card", { timeout: 120000 }, async (t) => {
  const s = driftSample(t);
  const loose = make(s.where, "No track at all"), general = make(s.where, "Filed in General");
  intoTrack(s.where, "general", general);
  patch(s.where, s.outside, { details: "" }); // two gaps: no description, outside the batch
  const idea = make(s.where, "Sleeping idea", { inbox: true, details: "" });
  const { dashboard, page } = await panel(t, s.where);
  assert.equal(count(page), 1);
  assert.equal(tileCount(page, "needs"), "1");
  assert.match(words(tile(page, "needs")), homeless(2));
  const block = words(page.$("[data-needs]"));
  assert.match(block, homeless(2));
  for (const id of [s.merged, s.bareOne, s.outside, loose, general]) assert.doesNotMatch(block, no(id), "no drift row in the block");
  assert.equal(gapRows(page).length, 4);
  assert.equal(tileCount(page, "drift"), "4");
  assert.match(words(page.$('[data-strip="plan"] summary [data-gaps]')), /^4 gaps$/);
  const drift = words(tile(page, "drift"));
  assert.equal(gapRows(page).filter((el) => no(s.outside).test(words(el))).length, 2, "a story with two gaps has two rows");
  for (const id of [loose, general, idea]) assert.doesNotMatch(drift, no(id));
  assert.doesNotMatch(words(tile(page, "needs")), /Sleeping idea/);
  for (const id of [s.merged, s.bareOne, s.outside, loose, general]) assert.notEqual(page.$(`[data-card="${id}"]`)?.getAttribute("data-edge"), "needs", `card #${id}`);
  assert.equal(words(page.$('[data-filter="needs"]')), "Needs you0", "the filter counts no drift and no homeless row");
  const rows = (await stateOf(dashboard)).status.needsList.filter((one) => one.kind === "drift");
  for (const id of [s.merged, s.bareOne, s.outside]) assert.ok(rows.some((one) => one.id === id && one.gap), `the drift row of #${id} names its gap`);
});

test("the homeless row's Triage copies /triage", { timeout: 120000 }, async (t) => {
  const s = driftSample(t);
  make(s.where, "No track at all");
  make(s.where, "No track either");
  const copied = [];
  const { page } = await panel(t, s.where, { clipboard: { writeText: async (text) => { copied.push(text); } } });
  press(rowWith(tile(page, "needs"), HOMELESS, "Triage"), "Triage");
  await page.until(() => copied.length, 6000, "the copy");
  assert.deepEqual(copied, ["/triage"]);
});

test("drift rows stand in groups with a head; a refused copy leaves the command selectable and says so", { timeout: 120000 }, async (t) => {
  const s = driftSample(t);
  const { dashboard, page } = await panel(t, s.where); // the fake page has no clipboard: every copy is refused
  assert.deepEqual(tiles(page).slice(0, 2), ["needs", "drift"]);
  await page.until(() => page.$("[data-plan-goal]") && page.$('[data-docs="all"]'), 6000, "the rest of the panel");
  assert.ok(page.$("[data-plan-goal]").compareDocumentPosition(tile(page, "needs")) & 4, "the tiles stand under the columns");
  assert.ok(tile(page, "drift").compareDocumentPosition(page.$('[data-docs="all"]')) & 4, "and above All reports");
  const listed = (await stateOf(dashboard)).status.needsList.filter((one) => one.kind === "drift");
  assert.deepEqual(Object.fromEntries(listed.map((one) => [one.id, one.gap])), { [s.merged]: "merged-not-done", [s.bareOne]: "no-description", [s.outside]: "outside-batch" });
  const rowOf = (id) => gapRows(page).find((el) => no(id).test(words(el)));
  const groups = [...tile(page, "drift").querySelectorAll("[data-gap-group]")];
  assert.deepEqual(groups.map((one) => one.getAttribute("data-gap-group")), ["merged-not-done", "outside-batch", "no-description"]);
  const group = (gap) => groups.find((one) => one.getAttribute("data-gap-group") === gap);
  for (const [id, gap, head, line, own] of [[s.merged, "merged-not-done", "Merged, but not done · 1", "PR 90", false],
    [s.outside, "outside-batch", "Outside the batch · 1", "worked on outside the open batch", true],
    [s.bareOne, "no-description", "No description · 1", "has no description", true]]) {
    const el = rowOf(id), command = listed.find((one) => one.id === id).command;
    assert.ok(words(group(gap)).startsWith(head), `${head}: ${words(group(gap))}`);
    assert.match(words(el), new RegExp(`#${id} · ${line}`));
    assert.equal(group(gap).querySelector("[data-command]").textContent, command, "the server's whole command");
    assert.equal(Boolean(el.querySelector("[data-command]")), own, `#${id}: a command of one story stands under its row`);
    assert.equal(/Replace the <…> words first/.test(words(group(gap))), /<[^>]*>/.test(command), `${gap}: the <…> note in the head`);
  }
  assert.match(words(group("merged-not-done")), /one command clears it/);
  const el = rowOf(s.outside);
  el.querySelector('[data-control="copy-command"]').click();
  await page.until(() => /did not allow copying/.test(words(rowOf(s.outside))), 6000, "the refusal said on the row");
  assert.equal(rowOf(s.outside).querySelector("[data-command]").getAttribute("tabindex"), "0", "the command stays selectable");
});

test("a command shared by a group is drawn once, under its head", { timeout: 120000 }, async (t) => {
  const s = driftSample(t, { twice: true });
  const { page } = await panel(t, s.where);
  const group = tile(page, "drift").querySelector('[data-gap-group="merged-not-done"]');
  assert.match(words(group), /^Merged, but not done · 2 ?one command clears all 2/);
  assert.equal(group.querySelectorAll("[data-command]").length, 1);
  assert.equal(group.querySelectorAll("[data-gap] [data-command]").length, 0);
  assert.equal(group.querySelectorAll("[data-gap]").length, 2);
});

test("a gap alone opens the Plan row with the two tiles", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  patch(where, 2, { needs: null });
  for (const id of [1, 2, 3, 4]) finish(where, id);
  make(where, "Wordless story", { details: "" });
  const { page } = await panel(t, where);
  const summary = words(page.$('[data-strip="plan"] summary'));
  assert.match(summary, /No plan chosen yet/);
  assert.match(words(page.$('[data-strip="plan"] summary [data-gaps]')), /^1 gaps?$/);
  assert.deepEqual(tiles(page), ["needs", "drift"]);
});

test("a failing Plan read keeps the Needs you and Drift tiles and offers Try again", { timeout: 120000 }, async (t) => {
  const s = driftSample(t);
  const failed = Promise.reject(new TypeError("fetch failed"));
  failed.catch(() => {});
  const { page } = await panel(t, s.where, { hold: { "/api/plan": failed } });
  await page.until(() => page.$('[data-strip="plan"] [data-retry]'), 6000, "Try again");
  assert.equal(gapRows(page).length, 3);
  assert.deepEqual(tiles(page), ["needs", "drift"]);
});

test("Detours and Done list what joined and what finished, newest first, 12 of them with the full count", { timeout: 120000 }, async (t) => {
  const s = batchSample(t);
  const { dashboard, page } = await panel(t, s.where);
  await page.until(() => tile(page, "detours") && tile(page, "done"), 6000, "the Detours and Done tiles");
  assert.deepEqual(tiles(page), ["needs", "drift", "detours", "done"]);
  const body = await planOf(dashboard), plan = (await stateOf(dashboard)).plan;
  assert.deepEqual([plan.detoursTotal, plan.doneTotal, plan.mergedTotal], [13, 13, 12]);
  assert.deepEqual(body.detours.map((one) => one.short), [NAME("Detour", 2), ...[13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3].map((n) => NAME("Detour", n))]);
  assert.equal(body.detours[0].why, "the second reason");
  assert.ok(Number.isFinite(Date.parse(body.detours[0].at)));
  assert.deepEqual(body.done.map((one) => one.short), [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2].map((n) => NAME("Finished", n)));
  assert.deepEqual(body.done.slice(0, 2).map((one) => one.pr ?? null), [null, 612]);
  const detours = words(tile(page, "detours")), done = words(tile(page, "done"));
  assert.equal(tileCount(page, "detours"), "13");
  assert.equal(tileCount(page, "done"), "13");
  const inOrder = (text, names) => names.map((name) => text.indexOf(name));
  for (const [text, names] of [[detours, body.detours.map((one) => one.short)], [done, body.done.map((one) => one.short)]]) {
    const found = inOrder(text, names);
    assert.ok(found.every((place, n) => place >= 0 && (!n || place > found[n - 1])), `12 rows, newest first: ${text}`);
    assert.match(text, /and 1 more$/);
  }
  assert.doesNotMatch(detours, /Detour 01|Left again/);
  assert.match(detours, /the second reason/);
  assert.ok(S.titled(tile(page, "detours"), `${NAME("Detour", 13)}, in full`) && S.titled(tile(page, "done"), `${NAME("Finished", 13)}, in full`), "the full title on hover");
  assert.equal(detours.split("Detour 02").length, 2, "joined twice shows once");
  assert.match(done, /Done this batch ?12 merged/);
  assert.match(done, /PR 612 · 3 h ago/, "the PR, then when it was done");
  assert.doesNotMatch(done, /Finished 01|Old finish|Dropped story|Moved story/);
  assert.ok([...tile(page, "done").querySelectorAll("a")].some((one) => /612/.test(words(one))), "the PR number is a link");
});

test("an open panel reads again when a story without a track finishes; markup in a title is text", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  patch(where, 2, { needs: null });
  for (const id of [1, 3, 4]) finish(where, id, { at: ago(10 * DAY) });
  placeAll(where);
  const late = make(where, `${EVIL} finished late`);
  const { page } = await panel(t, where);
  await page.until(() => tile(page, "detours") && tile(page, "done"), 6000, "the Detours and Done tiles");
  for (const [name, said] of [["detours", /No detours/], ["done", /Nothing finished yet/]]) {
    assert.equal(tileCount(page, name), "0");
    assert.match(words(tile(page, name)), said);
  }
  assert.equal(tile(page, "done").querySelector("[data-head] .chip"), null, "no label at 0 merged");
  finish(where, late, { pr: 700, at: new Date().toISOString() });
  await page.untilAdvancing(() => words(tile(page, "done")).includes("finished late"), 40, "the Done tile to read again");
  assert.equal(tileCount(page, "done"), "1");
  assert.equal(words(tile(page, "done").querySelector("[data-head] .chip")), "all merged");
  assert.ok(words(tile(page, "done")).includes(EVIL), "the title as text");
  assert.equal(page.$('[data-strip="plan"] img'), null);
});

test("empty Needs you and Drift tiles say so, and with no batch there is no Detours or Done tile", { timeout: 120000 }, async (t) => {
  const where = bare(t);
  patch(where, 2, { needs: null });
  for (const id of [1, 2, 3, 4]) finish(where, id);
  writePlan(where, { tracks: [track("shop", "Shop", [])] });
  const { page } = await panel(t, where);
  await page.until(() => !page.pending(), 6000, "the panel's reads");
  assert.deepEqual(tiles(page), ["needs", "drift"]);
  assert.equal(tileCount(page, "needs"), "0");
  assert.equal(tileCount(page, "drift"), "0");
  assert.match(words(tile(page, "needs")), /Nothing needs you/);
  assert.match(words(tile(page, "drift")), /Zero gaps is the normal case\./);
  assert.equal(page.$("[data-gaps]"), null, "no gap chip at 0");
});
