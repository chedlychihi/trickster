// Journey inbox-look (docs/specs/inbox-look.md, #1017): rows with a kind icon, a two-line title and an age chip; the list panel's
// header and tab chips; the idea pane's head, body, buttons and "Looks like" rows. A real server, the built page without a browser.
// HOOKS beside new-inbox.test.js's: [data-title] a row's title (class inbox-clamp); [data-kind="<kind>"] on a row's icon ("retro" for
// a retro title); [data-age] on or inside the age chip; control idea-same-card. What only looks different (clamp, tile, borders) is
// judged by screenshot, not here.
const test = require("node:test");
const assert = require("node:assert/strict");
const { patch, add, ago, keyed, words, type, serve, lib, fixture, openPage } = require("../helpers/new-board-sample");

const DAY = 86400000;
const NONE = "No more detail was written down yet.";
const DATE = /\d{1,2} [A-Z][a-z]{2}/;

/** Fixture story 3 "Search page" is being built (the similar story); a main story; the ideas of the spec, newest first */
function sample(t) {
  const where = fixture(t);
  const main = add(where, { title: "Dashboard", kind: "feature" }).id;
  patch(where, main, { level: "main", mainState: "active" });
  const ids = { main };
  const idea = (name, title, days, fields = {}) => {
    const made = where.store.change((list) => lib("story", "inbox.js").idea(list, "Idea", { config: where.store.config, now: Date.now() })).item;
    const at = ago(days * DAY);
    patch(where, made.id, { title, short: undefined, kind: "other", addedAt: at, touchedAt: at, updatedAt: at, expiresAt: new Date(Date.now() + 60 * DAY).toISOString(), ...fields });
    ids[name] = made.id;
  };
  idea("slow", "Search page is slow", 0.1, { kind: "fix", parent: main, details: "Search page is slow…" });
  idea("long", "A Codex job is the second slot of Light mode and the owner sees it waiting on the board ok", 0.2, { kind: "feature", by: "claude", details: "The second slot is not shown." });
  idea("list", "Colours of the footer", 0.3, { kind: "list", details: "Colours of the footer..." });
  idea("bare", "<b>Bold</b> plans", 0.4, { kind: "" });
  idea("spike", "Try another bundler", 3.2, { kind: "spike" });
  idea("retro", "[Retro] week 50", 0.5, { kind: "chore" });
  idea("weekly", "Weekly retro 19-12", 0.6, { kind: "docs" });
  idea("docs", "Write down the age rule", 8.2, { kind: "docs" });
  idea("chore", "w".repeat(120), 0.7, { kind: "chore" });
  idea("rtl", "להציג את הזמן עד המיזוג הבא", 0.8);
  idea("cjk", "显示下一次合并之前剩余的时间", 0.9);
  idea("bad", "Dates that cannot be read", 1, { addedAt: "not a date", touchedAt: "not a date" });
  idea("old", "Search page dates drift", 21.5, { kind: "fix", parent: main, size: "S" });
  return { where, ids };
}
async function start(t, { storage = keyed(), hold, before } = {}) {
  const { where, ids } = sample(t);
  before?.(where);
  const dashboard = await serve(t, where.main);
  const page = await openPage(t, dashboard, "/inbox", { storage, hold });
  if (!hold) await page.until(() => page.$("[data-idea-detail]") && page.pending() === 0, 6000, "the Inbox with an idea open");
  return { where, ids, dashboard, page };
}
const row = (page, id) => page.$(`[data-idea="${id}"]`);
const pane = (page) => page.$("[data-idea-detail]");
const tab = (page, id) => page.$(`[data-inbox-tab="${id}"]`);
const chip = (el) => el.closest(".chip") || el.querySelector(".chip");
const off = (el) => el.hasAttribute("disabled");
const heading = (page) => words(pane(page).querySelector("h2"));
async function openIdea(page, id) {
  row(page, id).click();
  await page.until(() => pane(page)?.getAttribute("data-idea-detail") === String(id) && page.pending() === 0, 6000, `idea ${id} open`);
}
const press = (page, name) => {
  const event = new (page.doc.defaultView.KeyboardEvent)("keydown", { bubbles: true, cancelable: true });
  Object.assign(event, { key: name });
  page.doc.body.dispatchEvent(event);
};
function icon(page, id, kind) {
  const el = row(page, id).querySelector("[data-kind]");
  assert.ok(el, `idea ${id} has a kind icon`);
  if (kind !== undefined) assert.equal(el.getAttribute("data-kind"), kind);
  return el.innerHTML;
}

test("a row's title is clamped, never cut by one line, and the pane's heading holds it whole", { timeout: 120000 }, async (t) => {
  const { where, ids, page } = await start(t);
  for (const name of ["long", "chore", "rtl", "cjk"]) {
    const title = where.store.read().items.find((one) => one.id === ids[name]).title;
    const line = row(page, ids[name]).querySelector("[data-title]");
    assert.ok(line.classList.contains("inbox-clamp"), `${name}: the row's title is clamped`);
    assert.equal(line.getAttribute("title"), title, `${name}: the tooltip stays`);
    assert.equal(words(line), title, `${name}: the row holds the whole title, only the two-line clamp cuts it`);
    await openIdea(page, ids[name]);
    assert.equal(heading(page), title, `${name}: the heading is the whole title`);
  }
});

test("a row shows its kind's icon, then kind word, number and source", { timeout: 120000 }, async (t) => {
  const { ids, page } = await start(t);
  const bulb = icon(page, ids.rtl, "other");
  assert.match(icon(page, ids.slow, "fix"), /#ico-wrench/);
  assert.match(icon(page, ids.docs, "docs"), /#ico-file/);
  const star = icon(page, ids.long, "feature"), box = icon(page, ids.chore, "chore"), arrow = icon(page, ids.retro, "retro");
  assert.equal(icon(page, ids.weekly, "retro"), arrow, "a weekly retro, by its title");
  assert.equal(new Set([bulb, star, box, arrow]).size, 4, "four drawings of their own");
  for (const name of ["list", "bare", "spike"]) assert.equal(icon(page, ids[name]), bulb, `${name} draws the idea icon`);
  const line = (name, said) => assert.ok(words(row(page, ids[name])).includes(said), `${name}: "${said}" in "${words(row(page, ids[name]))}"`);
  line("slow", `Fix · #${ids.slow} · Your idea`);
  line("long", `Feature · #${ids.long} · Found while working`);
  line("rtl", `Idea · #${ids.rtl} · Your idea`);
  line("retro", `Retro · #${ids.retro} · Your idea`);
  line("spike", `spike · #${ids.spike} · Your idea`);
  type(page, page.$("input[data-search]"), "footer");
  assert.equal(page.$$("[data-idea]").length, 1, "search still narrows");
  type(page, page.$("input[data-search]"), "");
  page.$('[data-inbox-filter="mine"]').click();
  assert.equal(row(page, ids.long), null, "Your ideas still leaves out an agent's");
});

test("a row and the pane head show the idea's age, amber from 7 days, and never an unreadable date", { timeout: 120000 }, async (t) => {
  const { ids, page } = await start(t);
  const age = (name, said, tone) => {
    const el = row(page, ids[name]).querySelector("[data-age]");
    assert.ok(el, `${name} has an age chip`);
    assert.equal(words(el), said, name);
    assert.equal(chip(el).getAttribute("data-tone"), tone, name);
    assert.match(words(row(page, ids[name])), DATE, `${name}: the date stays`);
  };
  age("slow", "today", "muted");
  age("spike", "3d", "muted");
  age("docs", "8d", "amber");
  assert.equal(row(page, ids.bad).querySelector("[data-age]"), null, "no age for a time that cannot be read");
  assert.doesNotMatch(words(row(page, ids.bad)), DATE);
  await openIdea(page, ids.bad);
  assert.equal(pane(page).querySelector("[data-age]"), null);
  assert.doesNotMatch(words(page.$("[data-inbox]")), /Invalid Date/);
  await openIdea(page, ids.docs);
  assert.equal(words(pane(page).querySelector("[data-age]")), "8d");
  assert.ok(words(pane(page)).includes(`#${ids.docs}`));
  assert.match(words(pane(page)), /Your idea · \d{1,2} [A-Z][a-z]{2}/);
  tab(page, "old").click();
  age("old", "3w", "amber");
});

test("the list panel's header counts the tab and the tabs carry count chips", { timeout: 120000 }, async (t) => {
  const { page } = await start(t);
  const counted = (id, title) => {
    const n = words(tab(page, id).querySelector("[data-tab-count]"));
    const head = page.$('[aria-label="Ideas"] [data-head]');
    assert.ok(head, `${id}: the list panel has the shared section header`);
    assert.ok(head.querySelector('[data-boxed="amber"] svg'), `${id}: its icon tile is tinted`);
    assert.ok(page.$("symbol#ico-inbox"), `${id}: the page holds the drawing the tile points at`);
    assert.equal(words(head.querySelector("b")), title);
    assert.equal(words(head.querySelector(".story-h-go")), n, `${id}: the count stands at the right`);
    assert.match(words(page.$("[data-inbox]")), new RegExp(`${title}\\s*${n}(?!\\d)`), `the header of ${id}`);
    for (const one of ["new", "later", "old"]) assert.equal(chip(tab(page, one).querySelector("[data-tab-count]"))?.getAttribute("data-tone"), one === id ? "accent" : "muted", `the chip of ${one}`);
  };
  counted("new", "Ideas to sort");
  tab(page, "later").click();
  counted("later", "Ideas for later");
  tab(page, "old").click();
  counted("old", "Old ideas");
});

test("the skeleton, the held ghost row and the no-match text stay", { timeout: 120000 }, async (t) => {
  let let_go;
  const state = new Promise((resolve) => { let_go = resolve; });
  const { page } = await start(t, { hold: { "/api/state": state } });
  await page.until(() => page.$("[data-skeleton]"), 6000, "the skeleton while loading");
  let_go();
  await page.until(() => page.$("[data-idea-detail]"), 6000, "the Inbox");
  press(page, "4");
  assert.equal(page.$$(".inbox-ghost").length, 1, "the held ghost row stays");
  type(page, page.$("input[data-search]"), "nothing like this");
  assert.match(words(page.$("[data-inbox-empty]")), /No idea matches/);
});

test("the pane's To do leads, each button has its key, and Same as… is pressed while its picker is open", { timeout: 120000 }, async (t) => {
  const { ids, page } = await start(t);
  await openIdea(page, ids.slow);
  ["todo", "no", "same", "later"].forEach((name, i) => {
    const button = page.$(`[data-control="idea-${name}"]`);
    assert.equal(button.getAttribute("data-kind"), i ? "plain" : "primary", name);
    assert.equal(words(button.querySelector("kbd")), String(i + 1), name);
  });
  const same = () => page.$('[data-control="idea-same"]');
  assert.notEqual(same().getAttribute("aria-pressed"), "true");
  press(page, "3");
  await page.until(() => page.$('[data-same="3"]'), 6000, "the picker");
  assert.equal(same().getAttribute("aria-pressed"), "true");
  assert.equal(page.$("[data-similar]"), null, "the Looks like rows hide with the picker open");
  assert.ok(page.$(`[data-big="${ids.main}"]`), "the bigger-story list stays");
});

test("a Looks like row shows the story's stage, and its Same as sends one duplicate after Undo's time", { timeout: 120000 }, async (t) => {
  const { where, ids, page } = await start(t);
  await openIdea(page, ids.slow);
  const similar = page.$('[data-similar="3"]');
  assert.ok(words(similar.querySelector("[data-why-similar]")));
  assert.equal(words(similar.querySelector('[data-tone="stage-building"]')), "Building");
  assert.match(similar.innerHTML, /#glyph-building/);
  assert.equal(similar.querySelector("a").getAttribute("href"), "/story/3");
  assert.match(words(pane(page)), /Looks like\s*1/, "the section's count");
  const button = () => page.$('[data-similar="3"] [data-control="idea-same-card"]');
  button().click();
  assert.equal(row(page, ids.slow), null, "the idea leaves the list at once");
  page.$("[data-undo]").click();
  assert.ok(row(page, ids.slow), "Undo brings it back");
  await page.advance(9000);
  assert.deepEqual(page.writes(), []);
  await openIdea(page, ids.slow);
  const expect = where.store.read().items.find((one) => one.id === ids.slow).updatedAt;
  button().click();
  await page.advance(8500);
  await page.until(() => page.writes().length === 1 && page.pending() === 0, 6000, "the write");
  assert.deepEqual([page.writes()[0].path, page.writes()[0].body], [`/api/inbox/${ids.slow}/triage`, { exit: "duplicate", to: 3, expect }]);
});

test("a similar story in the stage doing is shown as Building", { timeout: 120000 }, async (t) => {
  const before = (where) => { // a branch ahead with no PR and no fact that names a word: the state says "doing"
    patch(where, 4, { title: "Search page filters", short: undefined, resolution: undefined, doneAt: undefined, stage: undefined, link: { branch: "feature/a-4-filters" } });
    lib("story", "view.js").writeView(where.store.dir, { at: new Date().toISOString(), branches: { "feature/a-4-filters": { head: "a".repeat(40), ahead: 2 } } });
  };
  const { ids, page } = await start(t, { before });
  await openIdea(page, ids.slow);
  const similar = page.$('[data-similar="4"]');
  assert.ok(similar, "the pane draws the similar story");
  assert.equal(words(similar.querySelector('[data-tone="stage-building"]')), "Building");
  assert.match(similar.innerHTML, /#glyph-building/);
});

test("a Looks like row's Same as is off while a write for its idea waits", { timeout: 120000 }, async (t) => {
  const { ids, page } = await start(t);
  await openIdea(page, ids.slow);
  press(page, "4");
  tab(page, "later").click();
  await openIdea(page, ids.slow);
  const button = page.$('[data-control="idea-same-card"]');
  assert.ok(button, "the row has its Same as");
  assert.equal(off(button), true);
});

test("the Old tab in a read-only browser shows kinds and chips, with every action off and one line why", { timeout: 120000 }, async (t) => {
  const { ids, page } = await start(t, { storage: new Map() });
  tab(page, "old").click();
  await openIdea(page, ids.old);
  icon(page, ids.old, "fix");
  const line = row(page, ids.old);
  assert.ok(words(line).includes(`Fix · #${ids.old} · Your idea`), words(line));
  assert.match(words(line), /Home: Dashboard/);
  assert.equal(line.querySelector('[title="Dashboard"]') !== null, true, "the Home chip keeps its title");
  assert.ok(line.querySelector("[data-quick]"));
  const controls = ["todo", "no", "same", "later", "same-card"].map((name) => page.$(`[data-control="idea-${name}"]`));
  for (const one of controls) assert.ok(one && off(one), "every action is there and off");
  assert.equal(page.$$("[data-why]").length, 1);
});

test("a body that only repeats the title shows the no-detail line; another one shows", { timeout: 120000 }, async (t) => {
  const { ids, page } = await start(t);
  await openIdea(page, ids.long);
  assert.ok(words(pane(page)).includes("The second slot is not shown."));
  assert.doesNotMatch(words(pane(page)), /Looks like/, "no similar story, no section");
  await openIdea(page, ids.bare);
  assert.equal(heading(page), "<b>Bold</b> plans", "markup shows as text");
  for (const name of ["slow", "list"]) {
    await openIdea(page, ids[name]);
    assert.ok(words(pane(page)).includes(NONE), `${name}: its details are its title`);
  }
});
