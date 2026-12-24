// Journey story-window-look (docs/specs/story-window-look.md; its pipeline gave way to story-window-checks.md, #1186): where the
// story is, pinned; what waits for the owner on every tab; its documents and history one tab away. The page has no layout, so width,
// heights and scrolling are screenshot checks; "pinned" is read as the [data-pinned] block holding the part.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const H = require("../helpers/new-story-window");
const { readView, writeView } = require("../../scripts/story/view");

const { sample, serve, story, patch, fact, card, windowOf, win, part, shown, click, key, sent, type, tab, words, legacyMove, ago } = H;
const served = async (t) => { const { where } = sample(t); return { where, dashboard: await serve(t, where.main) }; };
const all = (page, selector) => [...(win(page)?.querySelectorAll(selector) ?? [])];
/** Half past a minute about `ms` ago: a time two records share, never split by a minute's edge */
const halfPast = (ms) => new Date(Math.floor((Date.now() - ms) / 60000) * 60000 + 30000);
const selected = (page) => all(page, "[data-tab]").find((el) => el.getAttribute("aria-selected") === "true")?.getAttribute("data-tab");
const empties = (page) => all(page, "[data-empty]").map(words).join(" | ");
const spec = (where, name, text) => {
  fs.mkdirSync(path.join(where.main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(where.main, "docs", "specs", name), text);
};

test("a Building story pins the stages and who has it; long details scroll in the tab body", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  patch(where, 3, { details: Array.from({ length: 40 }, (_, n) => `Line ${n}`).join("\n") });
  const page = await windowOf(t, dashboard, 3);
  assert.match(words(await shown(page, "[data-holder]")), /Builder.*1[0-4] min/);
  const pinned = part(page, "[data-pinned]");
  for (const inside of ["[data-win-title]", "[data-win-stages]", '[data-tab="story"]']) assert.ok(pinned.querySelector(inside), `${inside} is pinned`);
  assert.equal(pinned.querySelector(".story-details"), null, "the long details scroll in the tab body");
  assert.equal(selected(page), "story");
  assert.equal(part(page, "[data-win-wait]"), null, "nothing waits: no block");
});

test("an agent is named only while one works; a question alone turns the current stage to 'waits'", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  legacyMove(where.store, 1, "building", { branch: "feature/a-1-cart" });
  patch(where, 1, { needs: "Which tax?" });
  const waits = await windowOf(t, dashboard, 1);
  assert.equal((await shown(waits, '[data-win-stages] [aria-current="step"]')).getAttribute("data-tone"), "you");
  assert.equal(part(waits, "[data-holder]"), null);
  patch(where, 3, { needs: "Which index?" });
  const both = await windowOf(t, dashboard, 3);
  assert.match(words(await shown(both, "[data-holder]")), /Builder/);
});

test("a Done story says when it was merged, has no stage bar, and 'What changed' comes first in tab Story", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  patch(where, 4, { link: { branch: "docs/a-4-notes", pr: 535 }, resolution: { kind: "done", pr: 535, by: "you", at: ago(3600000) } });
  const page = await windowOf(t, dashboard, 4);
  assert.match(words(await shown(page, '[data-win-wait="ended"]')), /#535 merged/);
  assert.equal(part(page, "[data-win-stages]"), null);
  const changed = await shown(page, "[data-what-changed]");
  assert.match(words(changed), /What changed/);
  assert.match(words(changed), /535.*Merged|Merged.*535/);
  assert.equal(all(page, "[data-what-changed], [data-done-when]")[0], changed, "first in tab Story");
  assert.equal(part(page, "[data-done-when] input").checked, true);
  assert.equal(all(page, "[data-done-when] label .chip").length, 0, "a row has no badge");
});

test("a question is answered from tab History, in the pinned block, with Undo there", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  patch(where, 2, { needs: "Should a night run keep the owner steps parked? ".repeat(20).trim() });
  const page = await windowOf(t, dashboard, 2);
  await tab(page, "history");
  const needs = await shown(page, "[data-pinned] [data-needs-card]", "Needs you card");
  assert.match(words(needs), /Waits for your answer/);
  const answer = async () => {
    type(page, await shown(page, "[data-needs-card] [data-answer-text]"), "Park them");
    await click(page, '[data-needs-card] [data-control="answer"]');
  };
  await answer();
  await click(page, "[data-needs-card] [data-undo]");
  await page.advance(12000);
  assert.deepEqual(page.writes(), []);
  await answer();
  assert.equal((await sent(page, "/api/stories/2/answer")).body.text, "Park them");
  assert.equal(story(where, 2).needs ?? null, null);
  assert.equal(selected(page), "history");
});

test("the tabs count what they hold, move by arrow keys, and an empty one says its line", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  patch(where, 1, { log: [] });
  const page = await windowOf(t, dashboard, 1);
  await shown(page, "[data-tab]", "tabs");
  assert.deepEqual(all(page, "[data-tab]").map((el) => el.getAttribute("data-tab")), ["story", "docs", "runs", "history"]);
  assert.equal(part(page, '[data-tab="story"] .chip'), null, "tab Story has no count");
  for (const name of ["docs", "runs", "history"]) assert.equal(words(part(page, `[data-tab="${name}"] .chip`)), "0", name);
  for (const [name, line] of [["docs", /No spec yet/], ["runs", /No runs yet/], ["history", /No history yet/]]) {
    key(page, part(page, `[data-tab="${selected(page)}"]`), "ArrowRight");
    await page.until(() => selected(page) === name && line.test(empties(page)), 6000, `tab ${name} with its empty line`);
  }
  key(page, part(page, '[data-tab="history"]'), "ArrowLeft");
  await page.until(() => selected(page) === "runs", 6000, "back to Runs");
});

test("tab Story keeps what it showed; saving a note from another tab opens it; Escape closes and a reopened story starts there", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  patch(where, 1, { route: { path: "risky" } });
  fs.mkdirSync(path.join(where.dir, "checks"), { recursive: true });
  fs.writeFileSync(path.join(where.dir, "checks", "3000-cart.json"), JSON.stringify({ at: ago(60000), story: 1, lanes: [{ name: "unit", status: "green", seconds: 1 }] }));
  const page = await windowOf(t, dashboard, 1);
  await tab(page, "history");
  await click(page, '[data-control="add"]');
  await click(page, '[data-control="add-note"]');
  const form = await shown(page, '[data-form="note"]');
  type(page, form.querySelector('[data-field="text"]'), "Ask about rounding");
  form.querySelector("[data-submit]").click();
  await sent(page, "/api/stories/1/note");
  await page.until(() => selected(page) === "story" && /Ask about rounding/.test(words(part(page, "[data-win-notes]"))), 6000, "the note, shown in tab Story");
  assert.match(words(win(page)), /Last check/);
  assert.match(words(part(page, ".story-head")), /security/);
  await tab(page, "history");
  key(page, win(page), "Escape");
  await page.until(() => !win(page), 6000, "Escape to close from tab History");
  page.$('[data-card="1"] a').click();
  await page.until(() => part(page, '[data-tab="story"]'), 6000, "the window again");
  assert.equal(selected(page), "story");
});

test("Documents shows the spec and its text, the branch, a PR link and the job card command; markup stays text", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  H.github(where, "shop");
  spec(where, "cart.md", "# Cart spec\n<b>bold</b> <script>alert(1)</script>\n");
  card(where, 1);
  patch(where, 1, { title: "<b>Cart</b> <script>x()</script>", link: { branch: "feature/a-1-cart", pr: 535 } });
  fact(where, 1, "spec-agreed", { data: { spec: "docs/specs/cart.md" } });
  const page = await windowOf(t, dashboard, 1);
  await tab(page, "docs");
  const text = await shown(page, "[data-spec-text]", "spec text");
  await page.until(() => text.textContent.includes("<script>alert(1)</script>"), 6000, "the spec's text as written");
  assert.match(words(part(page, '[data-doc="spec"]')), /docs\/specs\/cart\.md/);
  assert.match(words(part(page, '[data-doc="branch"]')), /feature\/a-1-cart/);
  assert.equal(part(page, '[data-doc="pr"] a').getAttribute("href"), "https://github.com/acme/shop/pull/535");
  assert.match(words(part(page, '[data-doc="card"]')), /trickster story card brief 1.*Copy command/);
  assert.equal(words(part(page, '[data-tab="docs"] .chip')), "4");
  assert.equal(all(page, "script").length + all(page, "b script").length, 0);
  assert.match(part(page, "[data-win-title]").getAttribute("title"), /<script>/);
});

test("a spec only on a branch says so; without a GitHub remote, or with a PR that is no number, the PR is text", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  fact(where, 1, "critiqued", { data: { spec: "docs/specs/branch-only.md" } });
  patch(where, 1, { link: { branch: "feature/a-1-cart", pr: 535 } });
  const page = await windowOf(t, dashboard, 1);
  await tab(page, "docs");
  await page.until(() => /Not in this checkout yet/.test(words(win(page))), 6000, "the line for a spec that is not here");
  assert.match(words(part(page, '[data-doc="spec"]')), /docs\/specs\/branch-only\.md/);
  assert.match(words(part(page, '[data-doc="pr"]')), /#535/);
  assert.equal(part(page, '[data-doc="pr"] a'), null);
  const second = await served(t);
  H.github(second.where, "other");
  for (const pr of ["javascript:alert(1)", "1/../../x"]) {
    patch(second.where, 1, { link: { branch: "feature/a-1-cart", pr } });
    const bad = await windowOf(t, second.dashboard, 1);
    await tab(bad, "docs");
    await shown(bad, '[data-doc="branch"]');
    assert.equal(part(bad, '[data-doc="pr"] a'), null, pr);
  }
});

test("History is one line of log and listed facts, newest first: at most 50 facts, one already logged only once", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  for (let n = 200; n > 0; n -= 1) fact(where, 1, "built", { ago: 600000 + n * 60000 });
  const asked = halfPast(120000), at = asked.toISOString();
  fact(where, 1, "look-asked", { ago: Date.now() - asked });
  fact(where, 1, "agent-started", { data: { role: "builder" } });
  fact(where, 1, "unhold", { ago: 1000, by: "<script>x()</script>" });
  patch(where, 1, { log: [{ at, by: "you", type: "note", kind: "look-asked", text: "Asked for a <b>look</b>" }] });
  const page = await windowOf(t, dashboard, 1);
  await tab(page, "history");
  await shown(page, "[data-fact]", "fact rows");
  const rows = all(page, "[data-fact]");
  assert.ok(rows.length <= 50 && rows.length >= 49, `${rows.length} fact rows`);
  assert.equal(rows[0].getAttribute("data-fact"), "unhold", "newest first");
  assert.match(words(rows[0]), /<script>x\(\)<\/script>/);
  assert.equal(part(page, '[data-fact="look-asked"]'), null, "the log already says it");
  assert.equal(part(page, '[data-fact="agent-started"]'), null, "not a listed kind");
  assert.match(words(part(page, "[data-win-history]")), /Asked for a <b>look<\/b>/);
});

test("a browser that can only look says so once, in the bottom bar", { timeout: 120000 }, async (t) => {
  const { dashboard } = await served(t);
  const { at } = await H.opened(t, dashboard);
  const page = await H.board(t, dashboard, { address: at(2), key: false });
  await shown(page, ".story-foot[data-why]", "read-only line");
  assert.equal(all(page, "[data-why]").length, 1);
});
