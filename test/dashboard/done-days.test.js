// Journey done-days (docs/specs/done-section-data.md, "Test cases", #1194): day rows, an open day. Part B. Hooks:
// test/helpers/done-sample.js. The days are this PC's: the time zone is set here, one with a change to summer time.
process.env.TZ = "Europe/Berlin";
const h = require("../helpers/done-sample");
const test = require("node:test");
const assert = require("node:assert/strict");

const { HOUR, S, ago, words, need } = h;
const two = (n) => String(n).padStart(2, "0");
/** Noon `back` days ago → { at: ISO, day: "YYYY-MM-DD" } */
function noon(back) {
  const d = new Date();
  d.setDate(d.getDate() - back);
  d.setHours(12, 0, 0, 0);
  return { at: d.toISOString(), day: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}` };
}
const mergedAt = (w, title, at, recap) => {
  const id = w.add(title);
  h.end(w, id, { kind: "done", merged: true, pr: 100 + id }, at);
  if (recap) h.describe(w, id, ...recap);
  return id;
};
const dayRows = (page) => page.$$(`${S} [data-day]`).map((el) => el.getAttribute("data-day"));
const day = (name) => `[data-day="${name}"]`;

test("part B: one row a day across midnight and the change to summer time; a day of closed ones says none merged; No date comes last", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  mergedAt(w, "Before midnight", "2026-03-28T22:30:00.000Z"); // 28-03 23:30
  mergedAt(w, "After midnight", "2026-03-28T23:30:00.000Z"); // 29-03 00:30, winter time
  mergedAt(w, "Summer evening", "2026-03-29T21:30:00.000Z"); // 29-03 23:30
  mergedAt(w, "Summer night", "2026-03-29T22:30:00.000Z"); // 30-03 00:30
  h.end(w, w.add("Only dropped"), { kind: "dropped" }, "2026-03-20T12:00:00.000Z");
  const undated = w.add("No date at all");
  w.patch(undated, { resolution: { kind: "done", pr: 5 } });
  const dashboard = await w.server();
  const body = await h.done(dashboard, `since=${Date.now() - HOUR}`);
  assert.deepEqual(body.days.map((one) => [one.day, one.merged, one.closed]), [["2026-03-30", 1, 0], ["2026-03-29", 2, 0], ["2026-03-28", 1, 0], ["2026-03-20", 0, 1], ["none", 1, 0]]);
  assert.equal(body.dayTotal, 5);
  const page = await h.board(t, dashboard, { storage: h.seen(Date.now() - HOUR) });
  await h.openDone(page, day("none"));
  assert.deepEqual(dayRows(page), ["2026-03-30", "2026-03-29", "2026-03-28", "2026-03-20", "none"]);
  assert.match(h.textOf(page, day("2026-03-29")), /29-03.*2 merged/);
  assert.match(h.textOf(page, day("2026-03-20")), /none merged/);
  assert.match(h.textOf(page, day("none")), /No date/);
});

test("part B: a day says what came, New, Better, Fixed, newest first, and a day without a line only how many; new ones are in no day", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const d = noon(3), plain = noon(4);
  const at = (hours) => new Date(Date.parse(d.at) + hours * HOUR).toISOString();
  const fixed = mergedAt(w, "f", at(5), ["fixed", "the fix"]);
  const better = mergedAt(w, "b", at(4), ["better", "the better"]);
  const early = mergedAt(w, "n1", at(1), ["new", "the first new"]);
  const late = mergedAt(w, "n2", at(2), ["new", "the last new"]);
  mergedAt(w, "Raw title one", plain.at);
  mergedAt(w, "Raw title two", plain.at);
  const fresh = h.merged(w, "Came just now", 5);
  const dashboard = await w.server();
  const body = await h.done(dashboard, `since=${Date.now() - HOUR}`);
  assert.deepEqual(body.days.map((one) => one.day), [d.day, plain.day], "the new one is in no day");
  assert.deepEqual(body.rows.map((row) => row.id), [fresh]);
  assert.deepEqual(body.days[0].what.map((one) => one.id).slice(0, 3), [late, early, better]);
  assert.equal(body.days[0].what[0].text, "the last new");
  const page = await h.board(t, dashboard, { storage: h.seen(Date.now() - HOUR) });
  await h.openDone(page, day(plain.day));
  assert.deepEqual(h.groups(page).at(-1), "earlier", "Earlier comes last");
  assert.match(h.textOf(page, day(d.day)), /4 merged.*the last new · the first new · the better.*and 1 more/);
  assert.ok(!page.$(`${S} ${day(d.day)} [data-line]`), `closed: no rows (#${fixed})`);
  assert.match(h.textOf(page, day(plain.day)), /2 merged/);
  assert.match(h.textOf(page, day(plain.day)), /Raw title two · Raw title one|Raw title one · Raw title two/, "an undescribed one is named by its title");
  need(page, `${S} ${day(d.day)} a[href="/story/${late}"]`).click();
  await page.until(() => page.$("[data-dialog]"), 6000, "a name in the day's line opens its story");
});

test("part B: 45 days are read 20 at a time, and the footer names what comes below", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const all = Array.from({ length: 45 }, (_, i) => { const d = noon(i + 2); mergedAt(w, `Day ${i}`, d.at); return d.day; });
  const dashboard = await w.server();
  const first = await h.done(dashboard, `since=${Date.now() - HOUR}`);
  assert.equal(first.days.length, 20);
  assert.equal(first.dayTotal, 45);
  const next = await h.done(dashboard, `list=days&since=${Date.now() - HOUR}&after=${first.days.at(-1).day}`);
  assert.deepEqual(next.rows.map((one) => one.day), all.slice(20, 40));
  const page = await h.board(t, dashboard, { storage: h.seen(Date.now() - HOUR) });
  await h.openDone(page, "[data-day]");
  assert.equal(dayRows(page).length, 20);
  assert.match(words(need(page, `${S} [data-list-foot]`)), /\d+ more days/);
  await h.readOn(page, () => dayRows(page).length === 40);
  await h.readOn(page, () => dayRows(page).length === 45);
  assert.deepEqual(dayRows(page), all);
});

test("part B: one day stands open at a time, with its stories, the rest of them and its closed ones; with nothing new the newest day is open", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const big = noon(2), small = noon(3);
  const many = Array.from({ length: 25 }, (_, i) => mergedAt(w, `Big day ${i}`, big.at));
  const one = mergedAt(w, "Small day", small.at, ["new", "Small new thing"]);
  h.end(w, w.add("Closed that day"), { kind: "dropped", reason: "no use" }, small.at);
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  const inBig = () => h.rowIds(page, day(big.day));
  await h.openDone(page, `${day(big.day)} [data-line]`);
  assert.ok(inBig().length > 0 && inBig().every((id) => many.includes(id)), "the newest day stands open");
  assert.ok(!page.$(`${S} ${day(small.day)} [data-line]`), "only one");
  await h.readOn(page, () => inBig().length === 25, day(big.day));
  assert.equal(new Set(inBig()).size, 25);
  need(page, `${S} ${day(small.day)} [data-done-open]`).click();
  await page.until(() => page.$(`${S} ${day(small.day)} [data-line="${one}"]`), 6000, "the other day");
  assert.equal(inBig().length, 25, "the newest day stands at the left and stays");
  assert.match(h.textOf(page, `[data-line="${one}"]`), /Small new thing/);
  need(page, `${S} ${day(small.day)} [data-done-group="closed"] [data-done-open]`).click();
  await page.until(() => /no use/.test(h.textOf(page, day(small.day))), 6000, "its closed ones");
});

test("part B: a day counts what stands at the left, and names recap name, else short title, else title, undescribed last", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const d = noon(3);
  const at = (hours) => new Date(Date.parse(d.at) + hours * HOUR).toISOString();
  w.patch(mergedAt(w, "A long raw title", at(3)), { short: "Short raw" });
  mergedAt(w, "Bare raw title", at(2));
  mergedAt(w, "n", at(1), ["new", "Described one"]);
  mergedAt(w, "Seen since", at(5), ["better", "At the left one"]);
  const dashboard = await w.server();
  const since = Date.parse(at(4));
  const [row] = (await h.done(dashboard, `since=${since}`)).days;
  assert.deepEqual([row.merged, row.left, row.what.map((one) => one.text)], [3, 1, ["Described one", "Short raw", "Bare raw title"]]);
  const page = await h.board(t, dashboard, { storage: h.seen(since) });
  await h.openDone(page, day(d.day));
  assert.match(h.textOf(page, day(d.day)), /4 merged, 1 of them (at the left|above).*: Described one · Short raw · Bare raw title/);
});
