// #940 card review: exercise the served build before implementation, through real dashboard addresses.
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../helpers/new-story-window");
const { part, shown, click, words, type, key, story, patch } = H;
const served = async (t) => { const { where } = H.sample(t); return { where, dashboard: await H.serve(t, where.main) }; };
const step = (where) => assert.equal(where.store.change((list) => H.lib("story", "stories.js").stepStory(list, "1", { add: "Keep the sum", type: "task", serves: 1 }, { by: "you" })).status, 200);

test("the head has the Board's number pill, agent, kind icon and risky chip; Now says who has it and since when", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  patch(where, 3, { route: { path: "risky" }, tag: "Dashboard" });
  const page = await H.windowOf(t, dashboard, 3);
  await shown(page, "[data-win-title]");
  assert.equal(words(part(page, ".story-head .pill")), "#3");
  for (const chip of [/Dashboard/, /Building/, /builder/, /feature/, /risky/]) assert.match(words(part(page, ".story-head")), chip);
  assert.ok(part(page, '.story-head use[href="#ico-spark"]'));
  assert.match(words(part(page, '[data-win-now] [data-holder]')), /builder/);
  assert.ok(words(part(page, '[data-win-now] time')));
});

test("Add and Move to are anchored menus, the current stage is ticked and Not doing comes last", { timeout: 120000 }, async (t) => {
  const { dashboard } = await served(t);
  const page = await H.windowOf(t, dashboard, 1);
  await click(page, '[data-control="add"]');
  assert.ok(part(page, '.story-foot [role="menu"][aria-label="Add"]'));
  await click(page, '[data-control="move"]');
  const menu = part(page, '.story-foot [role="menu"][aria-label="Move to"]');
  assert.ok(menu);
  assert.match(words(menu), /^Now in To do/);
  assert.match(words(menu.querySelector('[data-move="todo"][aria-checked="true"]')), /✓/);
  assert.equal(menu.querySelectorAll("button").at(-1).getAttribute("data-control"), "not-doing");
  await click(page, '[data-control="not-doing"]');
  assert.equal(words(part(page, '[data-confirm-dialog] h3')), "Close #1 as not doing?");
  assert.equal(words(part(page, '[data-confirm]')), "Close as not doing");
});

test("steps use an accessible checkbox and the canonical id when ticked", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  step(where);
  const page = await H.windowOf(t, dashboard, 1);
  const box = await shown(page, '[data-step="1"] [data-control="step-tick"]');
  assert.equal(box.getAttribute("type"), "checkbox");
  assert.equal(box.getAttribute("aria-label"), "Keep the sum");
  box.checked = true;
  box.dispatchEvent(new page.doc.defaultView.Event("change", { bubbles: true }));
  await H.sent(page, "/api/stories/1/steps/1");
  assert.equal(story(where, 1).steps[0].done, true);
});

test("open steps block Not doing before any held write; resolving remains guarded on the server", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  step(where);
  const page = await H.windowOf(t, dashboard, 1);
  await click(page, '[data-control="move"]');
  await click(page, '[data-control="not-doing"]');
  assert.match(words(await shown(page, '[data-confirm-dialog]')), /open step.*resolve/i);
  assert.ok(part(page, '[data-confirm]').hasAttribute("disabled"));
  part(page, '[data-confirm]').click();
  await page.advance(12000);
  assert.deepEqual(page.writes(), []);
  const response = await H.ask(dashboard, "/api/stories/1/not-doing", { method: "POST", token: H.TOKEN, origin: `http://127.0.0.1:${dashboard.address().port}`, body: { expect: story(where, 1).updatedAt } });
  assert.equal(response.status, 409);
});

test("unrecorded token totals are a dash, while a recorded zero is zero", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  H.runRow(where, "builder", "one");
  const page = await H.windowOf(t, dashboard, 1);
  await H.tab(page, "runs");
  assert.equal(words(await shown(page, '.run-total')), "– tokens written");
  H.runRow(where, "reviewer", "two", { tokens: { input: 0, output: 0 } });
  const zero = await H.windowOf(t, dashboard, 1);
  await H.tab(zero, "runs");
  assert.equal(words(await shown(zero, '.run-total')), "0 tokens written");
});

test("Escape, outside clicks and close preserve a typed note or edit; Cancel explicitly discards it", { timeout: 120000 }, async (t) => {
  const { dashboard } = await served(t);
  const page = await H.windowOf(t, dashboard, 1);
  for (const kind of ["note", "edit"]) {
    if (kind === "note") { await click(page, '[data-control="add"]'); await click(page, '[data-control="add-note"]'); }
    else await click(page, '[data-control="edit"]');
    const form = await shown(page, `[data-form="${kind}"]`);
    const field = form.querySelector(`[data-field="${kind === "note" ? "text" : "title"}"]`);
    type(page, field, "Keep my draft <img src=x>");
    key(page, field, "Escape");
    page.$(".story-scrim").click();
    await click(page, '[data-control="close"]');
    await page.advance(50);
    assert.ok(H.win(page), "the story remains open with a draft");
    assert.equal(field.value, "Keep my draft <img src=x>");
    assert.deepEqual(page.writes(), []);
    form.querySelector('button[type="button"]').click();
  }
  key(page, H.win(page), "Escape");
  await page.until(() => !H.win(page));
});

test("diff additions, removals and hunks have distinct colours, the chevron turns and data remains text", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  H.codexJob(t, where);
  const files = (await H.full(dashboard, 1)).codex.files;
  const n = files.findIndex((one) => one.path === "keep.txt");
  const page = await H.windowOf(t, dashboard, 1);
  const file = await shown(page, `[data-file="${n}"]`);
  file.querySelector("summary").click();
  await page.until(() => file.querySelector('[data-diff-line="added"]'));
  assert.match(words(file.querySelector('[data-diff-line="added"]')), /<img src=x/);
  assert.ok(file.querySelector('[data-diff-line="removed"]'));
  assert.ok(file.querySelector('[data-diff-line="hunk"]'));
  assert.ok(file.open);
  assert.ok(file.querySelector('.file-chevron'));
  assert.equal(page.$('img[src="x"]'), null);
});

test("pictures have one viewer with arrows and thumbnails; a completed story has no edit or footer", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  const save = () => H.lib("story", "pictures.js").savePicture(where.store.dir, { type: "image/png", data: Buffer.from("89504e470d0a1a0a0000000d", "hex") });
  patch(where, 5, { pictures: [save(), save()].map((p, i) => ({ path: p.path, label: `Picture ${i + 1}`, by: "you", at: H.ago(1000) })) });
  const page = await H.windowOf(t, dashboard, 5);
  await shown(page, '[data-picture] img');
  assert.equal(H.win(page).querySelectorAll('[data-picture]').length, 1);
  assert.match(words(part(page, '[data-pictures] [data-head]')), /1 of 2/);
  assert.equal(words(part(page, '[data-control="look-ok"]')), "Yes, build it");
  assert.equal(words(part(page, '[data-control="look-changes"]')), "Change something");
  await click(page, '[aria-label="Next picture"]');
  assert.match(words(part(page, '[data-pictures] [data-head]')), /2 of 2/);
  assert.equal(part(page, '[data-picture] img').getAttribute("alt"), "Picture 2");
  const done = await H.windowOf(t, dashboard, 4);
  await shown(done, '[data-win-title]');
  assert.equal(part(done, '[data-control="edit"]'), null);
  assert.equal(part(done, '.story-foot'), null);
  assert.match(words(await shown(done, '[data-what-changed]')), /What changed/);
});

test("Edit includes the drawing's supported fields and saves them through Edit; Bigger story is not saved (#1192)", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  const page = await H.windowOf(t, dashboard, 1);
  await click(page, '[data-control="edit"]');
  const form = await shown(page, '[data-form="edit"]');
  assert.match(words(form), /Title.*Details.*Done when.*Kind.*Bigger story/);
  assert.equal(form.querySelector('[data-field="details"]').getAttribute("maxLength"), "60000"); // the long description, not the 80 character card line
  type(page, form.querySelector('[data-field="doneWhen"]'), "First line\nSecond line");
  type(page, form.querySelector('[data-field="kind"]'), "fix");
  type(page, form.querySelector('[data-field="milestone"]'), "Dashboard");
  form.querySelector('[data-submit]').click();
  await H.sent(page, "/api/stories/1/edit");
  assert.deepEqual(story(where, 1).doneWhen, ["First line", "Second line"]);
  assert.equal(story(where, 1).kind, "fix");
  assert.equal(story(where, 1).milestone ?? null, null);
});

test("a linked PR alone is no evidence that a closed story merged", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  patch(where, 4, { resolution: { kind: "wont-do", reason: "No longer needed", by: "you", at: H.ago(1000) } });
  const page = await H.windowOf(t, dashboard, 4);
  assert.match(words(await shown(page, '[data-what-changed]')), /No longer needed/);
  assert.doesNotMatch(words(part(page, '[data-what-changed]')), /Merged/);
});

test("Done when shows completion from its linked steps and marks a finished story's criteria", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  step(where);
  patch(where, 1, { doneWhen: ["Keep the sum", "Keep tax apart"], steps: story(where, 1).steps.map((one) => ({ ...one, done: true })) });
  const page = await H.windowOf(t, dashboard, 1);
  const criteria = await shown(page, '[data-done-when]');
  assert.match(words(criteria.querySelector('[data-head]')), /1 of 2/);
  const boxes = criteria.querySelectorAll('input[type="checkbox"]');
  assert.equal(boxes.length, 2);
  assert.equal(boxes[0].checked, true);
  assert.equal(boxes[1].checked, false);
  const done = await H.windowOf(t, dashboard, 4);
  assert.match(words(await shown(done, '[data-done-when]')), /1 of 1/);
});

test("Look asks its question, then Change something opens the feedback form and Send writes it", { timeout: 120000 }, async (t) => {
  const { dashboard } = await served(t);
  const page = await H.windowOf(t, dashboard, 5);
  await shown(page, '[data-control="look-changes"]');
  assert.match(words(part(page, '.story-answer')), /Are these the screens to build\?/);
  assert.equal(part(page, '[data-answer-text]'), null);
  await click(page, '[data-control="look-changes"]');
  type(page, await shown(page, '[data-answer-text]'), "Keep the footer in view");
  await click(page, '[data-send-changes]');
  assert.deepEqual((await H.sent(page, '/api/story/5/look')).body, { verdict: "changes", text: "Keep the footer in view" });
});
