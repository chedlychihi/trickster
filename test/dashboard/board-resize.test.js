// Journey board-tiles-height (docs/specs/board-tiles.md, part A; docs/features/board.md, #965). A section's height is px
// (aria-valuenow): the max-height of its .s-body, read mostly on Needs you (nine rows of 80 px, five shown); what is taller scrolls
// inside. It is kept as `h` in "trickster-layout:<project>". "part 6" is the line between two halves.
const { world, open, need, section, press, ago, line, notes } = require("../helpers/board-live-sample");
const test = require("node:test");
const assert = require("node:assert/strict");
const { drawn } = require("../helpers/drawn-heights");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const edgeOf = (name) => `[data-section="${name}"] [role="separator"][aria-orientation="horizontal"]`;
const EDGE = edgeOf("needs"), BODY = '[data-section="needs"] .s-body', KEPT = "trickster-layout:shop";
const now = (page, sel) => need(page, sel).getAttribute("aria-valuenow");
const key = (page, sel, name) => press(page, need(page, sel), name);
const twice = (page, sel) => need(page, sel).dispatchEvent(new page.doc.defaultView.Event("dblclick", { bubbles: true, cancelable: true }));
const pointer = (page, el, type, clientY) => el.dispatchEvent(Object.assign(new page.doc.defaultView.Event(type, { bubbles: true, cancelable: true }), { button: 0, pointerId: 1, clientX: 0, clientY }));
const tall = (page) => need(page, BODY).style.maxHeight || "";
const foot = (page) => page.$('[data-section="needs"] [data-list-foot]')?.textContent || "";
const keptHeight = (storage, id = "needs") => JSON.parse(storage.get(KEPT) || '{"tiles":[]}').tiles.find((one) => one.id === id)?.h;
/** Waits for `check`; the page's size observers are told on every look */
const when = (page, check, what) => page.until(() => { page.resize(); return check(); }, 6000, what);
const high = (page, px) => when(page, () => now(page, EDGE) === String(px) && tall(page) === `${px}px`, `a height of ${px} px`)
  .catch((error) => { throw new Error(`${error.message}; it is ${now(page, EDGE)}, max-height "${tall(page)}"`); });

/** A world with `looks` stories under Needs you; `board()` is a page of it with that section drawn */
async function needs(t, looks = 9) {
  const layout = drawn(t), w = world(t), storage = new Map();
  const ids = Array.from({ length: looks }, (_, i) => w.add(`look ${i}`));
  ids.forEach((id, i) => w.move(id, "look", { branch: `feature/l${i}`, pr: 40 + i }));
  const dashboard = await w.server();
  const board = async () => {
    const page = await open(t, dashboard, { storage });
    await section(page, "needs", "[data-need]");
    return page;
  };
  return { layout, w, ids, dashboard, storage, board };
}

test("part A: keys set the height in px: from the drawn height, 16 px a step, between 102 px and the content's height; a sized section shows every row", { timeout: 120000 }, async (t) => {
  const s = await needs(t);
  const page = await s.board();
  await when(page, () => now(page, EDGE) === "400", "the edge to say the drawn height of five rows, 400 px");
  assert.deepEqual([need(page, EDGE).getAttribute("aria-valuemin"), tall(page)], ["102", ""], "at rest: none set");
  key(page, EDGE, "ArrowDown");
  await high(page, 416);
  assert.equal(foot(page), "", "no more-line");
  assert.equal(need(page, BODY).scrollHeight, 720, "all nine rows");
  assert.equal(need(page, EDGE).getAttribute("aria-valuemax"), "720");
  key(page, EDGE, "ArrowUp");
  await high(page, 400);
  key(page, EDGE, "End");
  await high(page, 720);
  key(page, EDGE, "ArrowDown");
  await high(page, 720);
  key(page, EDGE, "Home");
  await high(page, 102);
  key(page, EDGE, "ArrowUp");
  await high(page, 102);
});

test("part A: a drag of the edge by 37 px changes the height by 37 and it is kept after a reload", { timeout: 120000 }, async (t) => {
  const s = await needs(t);
  const page = await s.board();
  await when(page, () => now(page, EDGE) === "400", "the edge at the drawn height, 400 px");
  const edge = need(page, EDGE);
  pointer(page, edge, "pointerdown", 500);
  pointer(page, edge, "pointermove", 537);
  await high(page, 437);
  pointer(page, edge, "pointerup", 537);
  await high(page, 437);
  assert.equal(keptHeight(s.storage), 437);
  page.close();
  await high(await s.board(), 437);
});

test("part A: with storage refused a height still lasts until the page closes", { timeout: 120000 }, async (t) => {
  const s = await needs(t);
  s.storage.set = (name) => { if (name === KEPT) throw new Error("QuotaExceededError"); return s.storage; };
  const page = await s.board();
  await when(page, () => now(page, EDGE) === "400", "the drawn height");
  key(page, EDGE, "ArrowDown");
  await high(page, 416);
  key(page, EDGE, "ArrowDown");
  await high(page, 432);
  assert.equal(keptHeight(s.storage), undefined, "nothing could be written");
});

test("part A: content of 102 px or less has no edge", { timeout: 120000 }, async (t) => {
  const s = await needs(t, 1); // one row of 80 px
  const page = await s.board();
  await when(page, () => !page.$(EDGE), "no edge on a section with one row");
});

test("part A: Enter and a double-click take the height out of storage and \"n more\" is back", { timeout: 120000 }, async (t) => {
  const s = await needs(t);
  const page = await s.board();
  for (const [what, reset] of [["Enter", () => key(page, EDGE, "Enter")], ["a double-click", () => twice(page, EDGE)]]) {
    key(page, EDGE, "End");
    await high(page, 720);
    assert.equal(keptHeight(s.storage), 720);
    reset();
    await when(page, () => tall(page) === "" && /4 more/.test(foot(page)), `${what} to give the standard height back`);
    assert.equal(keptHeight(s.storage), undefined, what);
  }
});

test("part A: a row opened in a sized section keeps the height and the body scrolls, with the fade's mark", { timeout: 120000 }, async (t) => {
  const s = await needs(t);
  const page = await s.board();
  await when(page, () => now(page, EDGE) === "400", "the edge at the drawn height, 400 px");
  key(page, EDGE, "ArrowDown");
  await high(page, 416);
  need(page, '[data-section="needs"] [data-need]').querySelector("summary, [aria-expanded]").click();
  await when(page, () => need(page, BODY).scrollHeight > 720, "the open row in the body");
  assert.equal(tall(page), "416px");
  await when(page, () => need(page, BODY).hasAttribute("data-wheel") && need(page, BODY).hasAttribute("data-more-below"), "data-wheel and data-more-below on the sized body");
});

test("part A: a broken kept height, or a row count an older page kept, counts as none", { timeout: 120000 }, async (t) => {
  const s = await needs(t);
  const layouts = ["{broken", '{"v":2,"tiles":[{"id":"needs","w":12,"h":300}]}', '{"v":1,"tiles":[{"id":"needs","w":12,"h":"tall"}]}'];
  for (const [name, value] of [...layouts.map((one) => [KEPT, one]), ["trickster-size:shop", '{"needs":8}']]) {
    s.storage.clear();
    s.storage.set(name, value);
    const page = await s.board();
    await when(page, () => now(page, EDGE) === "400" && tall(page) === "", `${value} to count as no height`);
    assert.equal(s.storage.get(name), value, "not rewritten on open");
    page.close();
  }
});

test("part A: with less content the height is clamped where drawn, never rewritten; a live update writes nothing", { timeout: 120000 }, async (t) => {
  const s = await needs(t);
  const page = await s.board();
  key(page, EDGE, "End");
  await high(page, 720);
  const sizes = () => [...s.storage].filter(([name]) => !name.startsWith("trickster-seen:")); // every page load writes when it was seen
  const kept = sizes();
  for (const id of s.ids.slice(3)) s.w.finish(id);
  await page.untilAdvancing(() => page.$$('[data-section="needs"] [data-need]').length === 3, 40, "the live update");
  await when(page, () => now(page, EDGE) === "240", "the height clamped to three rows");
  assert.equal(tall(page), "720px", "the drawn max-height never follows the content: rounding would turn the two into a loop (frozen page at 80 % zoom)");
  assert.deepEqual(sizes(), kept);
});

test("part A: a sized Plan shows every story of Next; its other lists keep \"n more\"", { timeout: 120000 }, async (t) => {
  drawn(t);
  const w = world(t);
  line(w, Array.from({ length: 12 }, (_, i) => w.add(`Next ${i}`)), { at: ago(60) });
  for (let i = 0; i < 7; i += 1) w.move(w.add(`look ${i}`), "look", { branch: `feature/l${i}`, pr: 40 + i });
  const page = await open(t, await w.server(), { storage: new Map([[KEPT, '{"v":1,"tiles":[{"id":"plan","w":12,"h":900}]}']]) });
  await section(page, "plan", '[data-list="next"] [data-line]');
  await when(page, () => need(page, '[data-section="plan"] .s-body').style.maxHeight === "900px", "the Plan's kept height");
  await when(page, () => !page.$('[data-list="next"] [data-list-foot]'), "Next without a more-line");
  assert.match(need(page, '[data-list="needs"] [data-list-foot]').textContent, /more/);
});

test("part A: a sized Reports counts the rows it has read and reads the next 20 when its last row comes into view", { timeout: 120000 }, async (t) => {
  const layout = drawn(t), w = world(t);
  layout.size.rep = 51;
  notes(w, 30);
  const page = await open(t, await w.server());
  await section(page, "agents", "[data-doc]");
  const docs = () => page.$$('[data-section="agents"] [data-doc]');
  await when(page, () => page.$(edgeOf("agents")), "the edge of Agents and reports");
  key(page, edgeOf("agents"), "ArrowDown");
  await when(page, () => docs().length === 20 && !page.$('[data-section="reports"] [data-list-foot]'), "the 20 read rows and no more-line");
  page.see(docs().at(-1));
  await when(page, () => docs().length === 30, "the next rows");
});

test("part 6: the line between two halves moves by keys, resets, and is kept after a reload", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const ids = [w.add("one"), w.add("two")];
  line(w, ids, { at: ago(60) });
  w.track("Speed", ...ids);
  const dashboard = await w.server(), storage = new Map();
  const DIVIDER = '[data-section="plan"] [role="separator"][aria-orientation="vertical"]';
  const board = async () => {
    const page = await open(t, dashboard, { storage });
    await section(page, "plan", '[role="separator"][aria-orientation="vertical"]');
    return page;
  };
  const page = await board(), first = now(page, DIVIDER);
  await page.until(() => page.$('[data-section="plan"] [data-list="done"]'), 6000, "the Plan's Done list");
  assert.equal(page.$$(DIVIDER).length, 1, "one line for all the Plan's halves");
  key(page, DIVIDER, "ArrowRight");
  await page.until(() => Number(now(page, DIVIDER)) > Number(first), 4000, "the left half wider");
  const wider = now(page, DIVIDER);
  page.close();
  const again = await board();
  assert.equal(now(again, DIVIDER), wider, "read back");
  key(again, DIVIDER, "Enter");
  await again.until(() => now(again, DIVIDER) === first, 4000, "Enter resets");
  key(again, DIVIDER, "End");
  await again.until(() => now(again, DIVIDER) === need(again, DIVIDER).getAttribute("aria-valuemax"), 4000, "the largest");
  key(again, DIVIDER, "Home");
  await again.until(() => now(again, DIVIDER) === need(again, DIVIDER).getAttribute("aria-valuemin"), 4000, "the smallest");
  twice(again, DIVIDER);
  await again.until(() => now(again, DIVIDER) === first, 4000, "a double-click resets");
});

test("part B: a sized Reports keeps its columns: every box above a row takes the grid's tracks", { timeout: 120000 }, async (t) => {
  drawn(t);
  const w = world(t);
  notes(w, 3);
  const page = await open(t, await w.server(), { storage: new Map([[KEPT, '{"v":1,"tiles":[{"id":"agents","w":12,"h":200}]}']]) });
  await section(page, "agents", "[data-doc]");
  const css = fs.readFileSync(path.join(ROOT, "dashboard-src/board/agents/agents.css"), "utf8");
  const through = /\.row-grid :is\(([^)]*)\)\{[^}]*grid-template-columns:subgrid/.exec(css)[1].replace(/\/\*[\s\S]*?\*\//g, "");
  await when(page, () => need(page, '[data-section="agents"] .s-body').style.maxHeight === "200px", "the kept height");
  for (let box = need(page, '[data-section="agents"] [data-doc]').parentElement; !box.matches(".row-grid"); box = box.parentElement) assert.ok(box.matches(through), `${box.short} hands the columns on`);
});
