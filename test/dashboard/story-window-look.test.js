// Journey story-window-look (docs/specs/story-window-look.md, Test plan; targets docs/specs/pictures/story-window-look-1..3.png): where the
// story is, pinned; what waits for the owner on every tab; its documents and history one tab away. The page has no layout, so width,
// heights and scrolling are screenshot checks; "pinned" is read as the [data-pinned] block holding the part.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const H = require("../helpers/new-story-window");
const { readView, writeView } = require("../../scripts/story/view");

const { sample, serve, story, patch, fact, runRow, card, windowOf, win, part, shown, click, key, sent, type, tab, words, legacyMove, ago } = H;
const served = async (t) => { const { where } = sample(t); return { where, dashboard: await serve(t, where.main) }; };
const all = (page, selector) => [...(win(page)?.querySelectorAll(selector) ?? [])];
const NAMES = ["spec", "tests", "build", "review", "ship", "merge"];
/** Half past a minute about `ms` ago: a time two records share, never split by a minute's edge */
const halfPast = (ms) => new Date(Math.floor((Date.now() - ms) / 60000) * 60000 + 30000);
/** The Now card's steps: their states as one line, and their hover titles */
async function steps(page) {
  await shown(page, "[data-pipeline] [data-step]", "pipeline");
  const found = all(page, "[data-pipeline] [data-step]");
  assert.deepEqual(found.map((el) => el.getAttribute("data-step").toLowerCase()), NAMES);
  return { states: found.map((el) => el.getAttribute("data-state")).join(" "), titles: found.map((el) => el.getAttribute("title") ?? "") };
}
const holder = (page) => {
  const el = part(page, "[data-holder]");
  return [words(el), el?.getAttribute("data-tone") ?? el?.querySelector("[data-tone]")?.getAttribute("data-tone")];
};
const selected = (page) => all(page, "[data-tab]").find((el) => el.getAttribute("aria-selected") === "true")?.getAttribute("data-tab");
const empties = (page) => all(page, "[data-empty]").map(words).join(" | ");
const spec = (where, name, text) => {
  fs.mkdirSync(path.join(where.main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(where.main, "docs", "specs", name), text);
};

test("a Building story pins the pipeline, who has it, since when, and what comes next", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  fact(where, 3, "spec-agreed", { ago: 7200000, data: { spec: "docs/specs/search.md" } });
  fact(where, 3, "tests-written", { ago: 3600000 });
  fact(where, 3, "fixes", { ago: 1800000 });
  patch(where, 3, { details: Array.from({ length: 40 }, (_, n) => `Line ${n}`).join("\n") });
  const page = await windowOf(t, dashboard, 3);
  const line = await steps(page);
  assert.equal(line.states, "done done now next next next");
  assert.match(line.titles[0], /spec.*\d\d:\d\d/i);
  assert.match(line.titles[1], /tests.*\d\d:\d\d/i);
  assert.match(line.titles[3], /not recorded/i);
  assert.deepEqual(holder(page), ["builder", "blue"]);
  const now = words(part(page, "[data-win-now]"));
  assert.match(now, /1[0-4] min/, "since the agent's start");
  assert.match(now, /You/);
  assert.match(now, /Next/);
  const pinned = part(page, "[data-pinned]");
  for (const inside of ["[data-win-title]", "[data-win-now]", "[data-pipeline]", '[data-tab="story"]']) assert.ok(pinned.querySelector(inside), `${inside} is pinned`);
  assert.equal(pinned.querySelector(".story-details"), null, "the long details scroll in the tab body");
  assert.equal(selected(page), "story");
  assert.equal(part(page, "[data-needs-card]"), null, "nothing waits: no card");
});

test("who has it is amber 'Waits: you' with only a question, and stays the running agent's with both", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  legacyMove(where.store, 1, "building", { branch: "feature/a-1-cart" });
  patch(where, 1, { needs: "Which tax?" });
  const waits = await windowOf(t, dashboard, 1);
  await shown(waits, "[data-holder]");
  assert.deepEqual(holder(waits), ["Waits: you", "amber"]);
  patch(where, 3, { needs: "Which index?" });
  const both = await windowOf(t, dashboard, 3);
  await shown(both, "[data-holder]");
  assert.deepEqual(holder(both), ["builder", "blue"]);
});

test("a Checks story with no facts shows three earlier steps done, not recorded; a send-back turns Review red until a real approval", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  writeView(where.store.dir, { ...readView(where.store.dir), at: ago(0), stages: { 1: "checks" } }); // Checks with not one fact
  const first = await steps(await windowOf(t, dashboard, 1));
  assert.equal(first.states, "done done done now next next");
  for (const title of first.titles.slice(0, 3)) assert.match(title, /not recorded/i);
  const review = async () => (await steps(await windowOf(t, dashboard, 1))).states.split(" ")[3];
  fact(where, 1, "approved", { ago: 600000 });
  runRow(where, "card-reviewer", "c1", { ago: 300000, outcome: "CHANGES" });
  assert.equal(await review(), "red", "sent back after the approval");
  fact(where, 1, "approved", { ago: 200000, by: "merge", via: "tool", data: { carried: true } });
  fact(where, 1, "approved", { ago: 100000, by: "owner", via: "forced", data: { reason: "x" } });
  assert.equal(await review(), "red", "a carried or forced approval does not count");
  fact(where, 1, "approved", { ago: 1000 });
  assert.equal(await review(), "now");
});

test("a Done story is all green with its merge time, and 'What changed' comes first in tab Story", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  const done = halfPast(3600000), merged = Date.now() - done, when = done.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  patch(where, 4, { link: { branch: "docs/a-4-notes", pr: 535 }, resolution: { kind: "done", pr: 535, by: "you", at: done.toISOString() } });
  fact(where, 4, "merged", { ago: merged, data: { pr: 535 } });
  const page = await windowOf(t, dashboard, 4);
  assert.equal((await steps(page)).states, "done done done done done done");
  assert.deepEqual(holder(page), ["Done", "green"]);
  assert.ok(words(part(page, "[data-win-now]")).includes(when), `the merge time ${when}`);
  const changed = await shown(page, "[data-what-changed]");
  assert.match(words(changed), /What changed/);
  assert.match(words(changed), /535.*Merged|Merged.*535/);
  assert.equal(all(page, "[data-what-changed], [data-life], [data-done-when]")[0], changed, "first in tab Story");
  assert.equal(part(page, "[data-done-when] input").checked, true);
  assert.equal(all(page, "[data-done-when] label .chip").length, 0, "a row has no badge");
});

test("a question is answered from tab History, in the pinned 'Needs you' card, with Undo there", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await served(t);
  patch(where, 2, { needs: "Should a night run keep the owner steps parked? ".repeat(20).trim() });
  const page = await windowOf(t, dashboard, 2);
  await tab(page, "history");
  const needs = await shown(page, "[data-pinned] [data-needs-card]", "Needs you card");
  assert.match(words(needs), /Needs you/);
  assert.match(words(needs), /question/i);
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
  assert.match(words(part(page, ".story-head")), /risky/);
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

test("a browser that can only look says so once, in the pinned block", { timeout: 120000 }, async (t) => {
  const { dashboard } = await served(t);
  const { at } = await H.opened(t, dashboard);
  const page = await H.board(t, dashboard, { address: at(2), key: false });
  await shown(page, "[data-pinned] [data-why]", "pinned read-only line");
  assert.equal(all(page, "[data-pinned] [data-why]").length, 1);
});
