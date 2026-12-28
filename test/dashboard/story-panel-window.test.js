// Journey panel window (docs/specs/real-descriptions.md, #1356), part 2: the four plain rows on top of the story window and
// "Where it stands". Hooks: test/helpers/story-window-checks.js, and [data-explain="what|why|how|changes"] on each row.
const H = require("../helpers/story-window-checks");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { world, ago, words, windowOf, part, parts, text, shown, ask, json } = H;
const task = (id, words_, extra = {}) => ({ id, type: "task", text: words_, done: false, at: ago(60), ...extra });
const ticked = (id, words_, extra = {}) => task(id, words_, { done: true, doneAt: ago(30), ...extra });
const question = (id, words_) => ({ id, type: "question", text: words_, done: false, at: ago(5) });
/** What the window is sent: a guard that the fixture is what the test means */
const sent = async (dashboard, id) => json(await ask(dashboard, `/api/state/story/${id}`));

const HEAD = ["What it is: The cart keeps your items.", "Why: Items vanish overnight.", "How it works for you: You open the shop again.", "What changes: Your items are still there."];
const rows = (changes) => new RegExp(`What it is\\s*The cart keeps your items\\.\\s*Why\\s*Items vanish overnight\\.\\s*How it works for you\\s*You open the shop again\\.\\s*${changes}\\s*Your items are still there\\.\\s*Notes for the builders`);
/** A story whose agreed spec has the four head lines */
function specced(w, title) {
  const id = w.add(title);
  fs.mkdirSync(path.join(w.main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(w.main, "docs", "specs", "cart.md"), `# Cart (story #${id})\n\n${HEAD.join("\n")}\n\n## Status\n\nDraft.\n`);
  w.fact(id, "spec-agreed", { spec: "docs/specs/cart.md" });
  return id;
}

test("panel window: four labelled rows stand on top, a missing row has no label, a finished story says 'What changed'", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const full = specced(w, "Full rows"), finished = specced(w, "Finished rows");
  const two = w.add("Two rows", { about: "Items vanish. They will stay." });
  w.finish(finished);
  const dashboard = await w.server();
  const boxOf = async (id) => {
    const page = await windowOf(t, dashboard, id);
    await shown(page, '[data-win-details] [data-explain="why"]', "the row 'Why' [data-explain]");
    return page;
  };
  for (const id of [full, finished]) assert.equal(Object.keys((await sent(dashboard, id)).explain).filter((key) => key !== "stands").length, 4, "fixture: four rows sent");
  let page = await boxOf(full);
  assert.match(text(page, "[data-win-details]"), rows("What changes"));
  assert.doesNotMatch(text(page, "[data-win-details]"), /^Details/, "no group title");
  page.close();
  page = await boxOf(two);
  assert.deepEqual(parts(page, "[data-explain]").map((el) => el.getAttribute("data-explain")), ["why", "changes"]);
  assert.doesNotMatch(text(page, "[data-win-details]"), /What it is|How it works for you/);
  page.close();
  page = await boxOf(finished);
  assert.match(text(page, "[data-win-details]"), rows("What changed"));
});

test("panel window: each step is a label and one sentence: done, now, next, later and your call", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Where");
  w.move(id, "building", { branch: "feature/where" });
  w.patch(id, {
    steps: [ticked(1, "Part A: Items are saved.", { commit: "abc1234def", doneBy: "builder" }), task(2, "Part B: You see them again."), task(3, "Part C: Old carts are cleared."),
      task(4, "Part D: A note says so."), task(5, "Part E: Tips appear."), question(6, "Part C: Keep them a week or a year?"), task(7, "Tidy the page"),
      question(8, "Which colour should the cart be?"), ticked(9, "Wrote the words", { doneBy: "builder" })],
    needs: "Answer step 6: a week or a year?\nAnswer step 8: which colour?",
  });
  H.lib("story", "cards.js").saveCard(w.store.dir, id, "# Job card: part B\n## Problem\nx", { for: "builder" });
  w.agents([{ role: "builder", job: `#${id} Where`, agentId: "a1", since: ago(5) }]);
  const dashboard = await w.server();
  const page = await windowOf(t, dashboard, id);
  await shown(page, '[data-checklist] [data-step="1"]', "the steps");
  const line = (n, on = page) => words(part(on, `[data-checklist] [data-step="${n}"]`));
  assert.match(text(page, "[data-checklist]"), /^Where it stands\s*2 of 7 done/);
  assert.match(line(1), /Part A, done\s*Items are saved\.\s*abc1234/);
  assert.match(line(2), /Part B, now\s*You see them again\./);
  assert.doesNotMatch(line(2), /builder/, "the agent stays in the head");
  assert.match(line(3), /Part C, your call\s*Old carts are cleared\.\s*Answer at the top\./);
  assert.match(line(4), /Part D, next\s*A note says so\./);
  assert.match(line(5), /Part E, later\s*Tips appear\./);
  assert.match(line(7), /Later\s*Tidy the page/);
  assert.match(line(8), /Your call\s*Which colour should the cart be\?\s*Answer in the chat\./);
  assert.match(line(9), /Done\s*Wrote the words/);
  for (const n of [3, 8]) assert.ok(!part(page, `[data-step="${n}"] input`), `no tick box on the waiting step ${n}`);
  assert.ok(part(page, '[data-win-wait="question"]'), "the head's answer block stays");
  page.close();
  const look = await windowOf(t, dashboard, id, { key: false });
  await shown(look, '[data-checklist] [data-step="3"]', "the steps");
  assert.match(line(3, look), /Old carts are cleared\.\s*Answer in the chat\./, "a browser that can only look has no answer field");
});

test("panel window: 'Where it stands' is after the pictures and before the other stories; ticking undoes; a step listed there is not repeated", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Host", { doneWhen: ["Buyers can pay twice"] });
  const put = w.add("Put here");
  w.patch(put, { doneAt: ago(30), resolution: { kind: "put into", to: id, by: "you", at: ago(30) } });
  w.move(id, "building", { branch: "feature/host" });
  w.write("pictures/a.png", "x");
  w.patch(id, { steps: [task(1, "Open one"), task(2, "The wish put here", { from: put }), task(3, "Open from elsewhere", { from: 90 })], pictures: [{ path: "a.png", label: "drawing", at: ago(5) }] });
  const page = await windowOf(t, await w.server(), id);
  await shown(page, "[data-checklist] [data-step]", "the steps");
  await shown(page, "[data-other]", "From other stories");
  assert.deepEqual(parts(page, "[data-checklist] [data-step]").map((el) => el.getAttribute("data-step")), ["1", "3"]);
  assert.match(text(page, "[data-checklist]"), /0 of 2 done/);
  assert.doesNotMatch(text(page, "[data-checklist]"), /Buyers can pay twice/, "no 'Done when' line");
  const names = ["data-win-details", "data-picture", "data-checklist", "data-other"];
  const sections = parts(page, names.map((name) => `[${name}]`).join(", "));
  assert.deepEqual(sections.map((el) => names.find((name) => el.hasAttribute(name))).filter((name, n, all) => name !== all[n - 1]), names, "the order of the sections");
  const stored = () => w.store.read().items.find((one) => one.id === id).steps[0].done;
  part(page, '[data-step="1"] [data-control="step-tick"]').click();
  await page.until(() => stored() && part(page, '[data-step="1"] [data-undo]'), 9000, "ticked, with Undo");
  part(page, '[data-step="1"] [data-undo]').click();
  await page.until(() => !stored(), 9000, "taken back");
});

test("panel window: without steps 'Where it stands' says one sentence", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const fresh = w.add("Fresh"), finished = w.add("Over");
  w.finish(finished);
  // its only step is already said under "From other stories"
  const host = w.add("Host only"), put = w.add("Put here");
  w.patch(put, { doneAt: ago(30), resolution: { kind: "put into", to: host, by: "you", at: ago(30) } });
  w.patch(host, { steps: [task(1, "The wish put here", { from: put })] });
  const dashboard = await w.server();
  for (const [id, said] of [[fresh, "Not started. The parts come with the spec."], [finished, "Finished.Time it tookNot measured."], [host, "Not started. The parts come with the spec."]]) {
    const page = await windowOf(t, dashboard, id);
    await shown(page, "[data-checklist]", `'Where it stands' of #${id}`);
    assert.equal(text(page, "[data-checklist]").replace(/^Where it stands\s*/, ""), said);
    page.close();
  }
});
