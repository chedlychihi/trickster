// Journey new-story-window (docs/specs/new-dashboard.md, value 6; #940): a story opened over the page from any place and by its address, one
// form per stage, what waits for the owner answered there, and every change written through the server's addresses. The sample and the hooks
// (`data-` names) are in test/helpers/new-story-window.js; the prompt, Codex and agent runs are in new-story-window-codex.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../helpers/new-story-window");
const { seeDone } = require("../helpers/light");

const { sample, serve, stateOf, story, opened, windowOf, win, part, shown, click, key, sent, type, words, legacyMove, add, patch, EVIL } = H;
const served = async (t) => { const { where } = sample(t); return { where, dashboard: await serve(t, where.main) }; };

test("a card opens the window over the Board and writes its address; that address opens it again; close and Escape give the Board back", { timeout: 120000 }, async (t) => {
  const { dashboard } = await served(t);
  const { page, url } = await opened(t, dashboard);
  assert.match(url, /^\/new.*1/, "the address holds the story");
  assert.ok(page.$("[data-columns]"), "the Board stays under the window");
  assert.ok(win(page).closest('[role="dialog"]') || win(page).querySelector('[role="dialog"]'), "a dialog");
  const heading = await shown(page, "[data-win-title]");
  assert.equal(words(heading), "Cart", "the same short title as the card");
  assert.equal(heading.getAttribute("title"), "Cart total", "the full title on hover");
  await click(page, '[data-control="close"]');
  await page.until(() => !win(page), 6000, "the window to close");
  assert.equal(page.url(), "/new");
  const again = await H.board(t, dashboard, { address: url });
  await again.until(() => win(again), 6000, "the window at its address");
  assert.equal(win(again).getAttribute("data-story-window"), "1");
  key(again, win(again), "Escape");
  await again.until(() => !win(again), 6000, "Escape to close");
  assert.equal(again.url(), "/new");
});

test("a Done line and a waiting row's 'Open story' open the same window", { timeout: 120000 }, async (t) => {
  const { dashboard } = await served(t);
  const page = await H.board(t, dashboard);
  page.$('[data-done-range="all"]')?.click();
  await seeDone(page); // the finished rows come when Done is seen (#1175)
  await page.until(() => page.$('[data-done-item="4"]'), 6000, "the Done line of #4");
  page.$('[data-done-item="4"]').click();
  await page.until(() => win(page)?.getAttribute("data-story-window") === "4", 6000, "the window of #4");
  await click(page, '[data-control="close"]');
  await page.until(() => !win(page));
  H.openRow(page, 2).querySelector('a[href="/story/2"]').click();
  await page.until(() => win(page)?.getAttribute("data-story-window") === "2", 6000, "the window of #2 from its row");
});

test("each stage has its form: the stage the story is in, with what happens now", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  const ids = { 1: "To do", 3: "Building", 5: "Look", 4: "Done" };
  for (const stage of ["tests", "checks", "merge", "hold"]) {
    const item = add(where, { title: `In ${stage}`, kind: "chore" });
    legacyMove(where.store, item.id, stage, stage === "merge" ? { branch: `feature/a-${item.id}-x`, pr: 40 } : {});
    ids[item.id] = stage;
  }
  const state = await stateOf(dashboard);
  const { at } = await opened(t, dashboard);
  for (const id of Object.keys(ids).map(Number)) {
    const own = state.stories.find((one) => one.id === id)?.stage, expected = (own === "hold" ? own : state.views[id]?.stage) ?? own ?? "done"; // a finished story is not in the state (#1175)
    const page = await H.board(t, dashboard, { address: at(id) });
    const form = await shown(page, "[data-stage-form]", `stage form of #${id} (${ids[id]})`);
    assert.equal(form.getAttribute("data-stage-form"), expected, `#${id} ${ids[id]}`);
    assert.ok(words(part(page, "[data-win-now]")), `#${id} ${ids[id]} says what happens now`);
    assert.equal(Boolean(part(page, '[data-control="look-ok"]')), id === 5, `#${id}: a look only in Your look`);
    page.close();
  }
});

test("the window shows done-when lines, steps, notes, history and the life's points; markup in a title stays text", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  assert.equal(where.store.change((list) => H.lib("story", "stories.js").stepStory(list, "1", { add: "Write the sum", type: "task", serves: 1 }, { by: "you" })).status, 200);
  patch(where, 1, { note: { text: "Keep the tax apart", by: "you", at: H.ago(1000) } });
  where.store.record({ story: "1", kind: "tests-written", data: { branch: "feature/a-1-cart", commit: "a".repeat(40), failing: 2 } });
  const page = await windowOf(t, dashboard, 1);
  assert.match(words(await shown(page, "[data-done-when]")), /x/);
  assert.match(words(await shown(page, '[data-step="1"]')), /Write the sum/);
  assert.match(words(part(page, "[data-win-notes]")), /Keep the tax apart/);
  assert.ok(part(page, '[data-life-point="written"]'), "written");
  assert.ok(part(page, '[data-life-point="tests"]'), "tests");
  assert.ok(!part(page, '[data-life-point="merged"]'), "what is not known is no point");
  await H.tab(page, "history");
  assert.ok(await shown(page, "[data-win-history]"));
  const evil = await windowOf(t, dashboard, 2);
  assert.ok(words(await shown(evil, "[data-win-title]")).includes(EVIL), "the title as text");
  assert.ok(!evil.$('img[src="x"]'));
});

test("a question is answered in the window: Undo takes it back, else one write goes out after 8 seconds", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  const page = await windowOf(t, dashboard, 2);
  const expect = story(where, 2).updatedAt;
  type(page, await shown(page, "[data-answer-text]"), "Use the red one");
  await click(page, '[data-control="answer"]');
  await click(page, "[data-undo]");
  await page.advance(12000);
  assert.deepEqual(page.writes(), [], "taken back: nothing sent");
  type(page, await shown(page, "[data-answer-text]"), "Use the red one");
  await click(page, '[data-control="answer"]');
  await page.advance(7000);
  assert.deepEqual(page.writes(), []);
  const write = await sent(page, "/api/stories/2/answer");
  assert.deepEqual(write.body, { text: "Use the red one", expect });
  assert.equal(story(where, 2).needs ?? null, null);
});

test("a look shows its pictures at full size and takes yes", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  const saved = H.lib("story", "pictures.js").savePicture(where.store.dir, { type: "image/png", data: Buffer.from("89504e470d0a1a0a0000000d", "hex") });
  patch(where, 5, { pictures: [{ path: saved.path, by: "you", at: H.ago(1000) }] });
  const page = await windowOf(t, dashboard, 5);
  const image = await shown(page, "[data-picture] img");
  assert.match(image.getAttribute("src"), /^\/api\/pictures\//);
  await click(page, '[data-control="look-ok"]');
  assert.deepEqual((await sent(page, "/api/story/5/look")).body, { verdict: "ok" });
});

test("Add: a note, a step and a picture are written through their addresses; a step is ticked", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  const page = await windowOf(t, dashboard, 1);
  const addOne = async (kind, fill) => {
    await click(page, '[data-control="add"]');
    await click(page, `[data-control="add-${kind}"]`);
    const form = await shown(page, `[data-form="${kind}"]`);
    fill(form);
    form.querySelector("[data-submit]").click();
  };
  await addOne("note", (form) => type(page, form.querySelector('[data-field="text"]'), "Ask about rounding"));
  await sent(page, "/api/stories/1/note");
  assert.equal(story(where, 1).note.text, "Ask about rounding");
  await page.until(() => /Ask about rounding/.test(words(part(page, "[data-win-notes]"))), 6000, "the note in the window");
  await addOne("step", (form) => type(page, form.querySelector('[data-field="text"]'), "Round once"));
  await sent(page, "/api/stories/1/steps");
  assert.equal(story(where, 1).steps.at(-1).text, "Round once");
  assert.equal(Object.hasOwn(story(where, 1).steps.at(-1), "n"), false, "only the canonical step id is stored");
  const n = story(where, 1).steps.at(-1).id;
  (await shown(page, `[data-step="${n}"]`)).querySelector('[data-control="step-tick"]').click();
  await sent(page, `/api/stories/1/steps/${n}`);
  assert.equal(story(where, 1).steps.at(-1).done, true);
  await addOne("picture", (form) => {
    const field = form.querySelector('[data-field="file"]');
    const bytes = Buffer.from("89504e470d0a1a0a0000000d", "hex");
    field.files = [{ name: "shot.png", type: "image/png", size: bytes.length, arrayBuffer: async () => new Uint8Array(bytes).buffer }];
    field.dispatchEvent(new (page.doc.defaultView.Event)("change", { bubbles: true }));
  });
  await sent(page, "/api/stories/1/pictures");
  assert.equal(story(where, 1).pictures.length, 1);
});

test("Edit saves the title and the details; Move to writes the new place", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  const page = await windowOf(t, dashboard, 1);
  await click(page, '[data-control="edit"]');
  const form = await shown(page, '[data-form="edit"]');
  type(page, form.querySelector('[data-field="title"]'), "Cart sum");
  type(page, form.querySelector('[data-field="details"]'), "The sum, with tax.");
  form.querySelector("[data-submit]").click();
  await sent(page, "/api/stories/1/edit");
  assert.deepEqual([story(where, 1).title, story(where, 1).details], ["Cart sum", "The sum, with tax."]);
  await page.until(() => part(page, "[data-win-title]")?.getAttribute("title") === "Cart sum", 6000, "the new full title on hover");
  assert.equal(words(part(page, "[data-win-title]")), "Cart", "editing the full title keeps the short title");
  await click(page, '[data-control="move"]');
  await click(page, '[data-move="hold"]');
  await sent(page, "/api/stories/1/stage");
  assert.equal(story(where, 1).stage, "hold");
});

test("Not doing asks first: cancelled, nothing happens; confirmed, the story closes as not doing", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  const page = await windowOf(t, dashboard, 1);
  await click(page, '[data-control="move"]');
  await click(page, '[data-control="not-doing"]');
  await page.until(() => page.$("[data-confirm]"), 6000, "the question before it closes");
  page.$("[data-cancel]").click();
  await page.advance(12000);
  assert.deepEqual(page.writes(), []);
  await click(page, '[data-control="move"]');
  await click(page, '[data-control="not-doing"]');
  await page.until(() => page.$("[data-confirm]"));
  page.$("[data-confirm]").click();
  await page.advance(8500);
  await page.until(() => story(where, 1).resolution?.kind === "dropped", 6000, "the story closed as not doing");
});

test("a browser without the key reads the window; its controls are off and one line says why", { timeout: 120000 }, async (t) => {
  const { dashboard } = await served(t);
  const { at } = await opened(t, dashboard);
  const page = await H.board(t, dashboard, { address: at(2), key: false });
  assert.ok(words(await shown(page, "[data-win-title]")).includes(EVIL));
  for (const id of ["answer", "add", "move", "edit", "not-doing"]) {
    const control = part(page, `[data-control="${id}"]`);
    assert.ok(!control || control.hasAttribute("disabled"), `${id} is off`);
  }
  assert.match(words(page.$("[data-why]")), /only look/i);
  assert.deepEqual(page.writes(), []);
});

test("the short title heads the window, the full title stays on hover, and Edit keeps the full title", { timeout: 120000 }, async (t) => {
  const { dashboard } = await served(t);
  const page = await windowOf(t, dashboard, 1);
  await shown(page, "[data-win-title]");
  assert.equal(words(part(page, "h2")), "Cart");
  assert.equal(words(part(page, "[data-win-title]")), "Cart");
  assert.equal(part(page, "[data-win-title]").getAttribute("title"), "Cart total");
  assert.ok(!part(page, ".story-short"), "the full title is not repeated below the heading");
  await click(page, '[data-control="edit"]');
  assert.equal(part(page, '[data-field="title"]').value, "Cart total");
});

test("an agreed story on hold says it is on hold, without offering a start prompt", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  const { url } = await opened(t, dashboard);
  legacyMove(where.store, 1, "hold");
  patch(where, 1, { agreed: { at: H.ago(1000), by: "you" } });
  const page = await H.board(t, dashboard, { address: url });
  assert.match(words(await shown(page, "[data-win-now]")), /On hold/);
  assert.ok(!part(page, "[data-prompt]"));
});

test("the story window makes the page behind it inert and restores it on close, keeping its search", { timeout: 120000 }, async (t) => {
  const { dashboard } = await served(t);
  const { page } = await opened(t, dashboard, { address: "/new?q=Cart&view=kept" });
  assert.ok(page.$("[data-frame]").hasAttribute("inert"), "the Board cannot take focus behind the window");
  assert.ok(page.$("[data-menu]").closest("[inert]"), "the menu cannot take focus either");
  await click(page, '[data-control="close"]');
  await page.until(() => !win(page));
  assert.equal(page.$("[data-frame]").hasAttribute("inert"), false);
  assert.ok(!page.$("[data-menu]").closest("[inert]"));
  assert.equal(page.url(), "/new?q=Cart&view=kept");
});
