// Dashboard part 3 (docs/specs/dashboard-part3.md, "Test plan", story #74), the Board journey: layout, head, filters
// and lanes through a server on port 0 (stopped by its test) over the fixture of helpers/board3.js (its header lists the
// stories). Cards, columns, After merge: dashboard-part3-cards.test.js; the In flight band: board-redesign-band.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, serve, ask, part, cardIds, lanesOf, laneIds, elements, first, attr, text, HOSTILE, byAttr } = require("./helpers/board3");

const get = async (dashboard, query = "") => { const answer = await ask(dashboard, `/${query}`); assert.equal(answer.status, 200, query); return answer.body; };
const sorted = (ids) => [...ids].sort((a, b) => a - b);
const params = (href) => new URLSearchParams(String(href).split("?")[1] || "");

test("head: filter links keep the other keys; Clear filters shows only with a filter set", async (t) => {
  const dashboard = await serve(t, board3(t).main);
  const plain = part(await get(dashboard), "head");
  assert.doesNotMatch(plain, /Clear filters/);
  assert.match(text(first(plain, "<details\\b[^>]*data-main-filter", "details")), /^Main story · all/);
  assert.match(text(first(plain, "<details\\b[^>]*data-milestone-filter", "details")), /^Milestone · all/);
  const filtered = part(await get(dashboard, "?who=mine&group=off&col=todo"), "head");
  assert.match(filtered, /<a\b[^>]*href="\/"[^>]*>Clear filters<\/a>/);
  const menu = first(filtered, "<details\\b[^>]*data-main-filter", "details");
  const items = elements(menu, "<a\\b", "a");
  const checkout = items.find((item) => /#1 Checkout/.test(text(item)));
  assert.match(text(checkout), /4 open/);
  const kept = params(attr(checkout, "href"));
  assert.deepEqual([kept.get("main"), kept.get("who"), kept.get("group"), kept.get("col")], ["1", "mine", "off", "todo"]);
  assert.equal(params(attr(items.find((item) => /No main story/.test(text(item))), "href")).get("main"), "none");
  const seg = elements(filtered, "<a\\b[^>]*aria-pressed=\"true\"", "a").map(text);
  assert.ok(seg.includes("Mine") && seg.includes("Flat"), `pressed: ${seg}`);
  const milestone = first(filtered, "<details\\b[^>]*data-milestone-filter", "details");
  assert.match(text(milestone), /v1\W+0 of 3 done/);
  assert.equal(params(attr(first(milestone, "<a\\b[^>]*milestone=", "a"), "href")).get("milestone"), "v1");
});

test("filters: each key filters what its list says; the never-filtered blocks stay whole", async (t) => {
  const dashboard = await serve(t, board3(t).main);
  const whole = await get(dashboard);
  const ids = async (query) => sorted(cardIds(await get(dashboard, query)));
  assert.deepEqual(sorted(cardIds(whole)), [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  assert.deepEqual(await ids("?who=mine"), [8, 9, 11, 13]);
  assert.deepEqual(await ids("?who=codex"), [12]);
  assert.deepEqual(await ids("?main=1"), [4, 5, 11, 13]);
  assert.deepEqual(await ids("?main=none"), [8, 9, 12, 14]);
  assert.deepEqual(await ids("?milestone=v1"), [4, 5, 6]);
  assert.deepEqual(await ids("?needs=1"), [8, 9, 11]);
  assert.deepEqual(await ids("?col=todo"), [4, 10, 11, 13]);
  assert.deepEqual(await ids("?who=mine&main=1"), [11, 13], "two keys combine with AND");
  // rewritten for #342 (docs/specs/board-redesign.md): By main story is ?group=main; the Running now strip, the pipeline
  // and the Needs you strip give way to the In flight band, the stage bar's legend and the needs-you popover
  const filtered = await get(dashboard, "?main=1&milestone=v1&group=main");
  assert.deepEqual(laneIds(filtered), ["1"], "a lane without a match is not drawn");
  assert.equal(part(filtered, "inbox"), part(whole, "inbox"), "inbox is never filtered");
  const legend = (page) => byAttr(page, "data-legend").map(text).join("|");
  assert.ok(legend(whole), "the stage bar's legend is drawn");
  assert.equal(legend(filtered), legend(whole), "the stage counts stay");
  assert.match(filtered, /Shipped one/, "After merge follows the main story filter");
  assert.doesNotMatch(filtered.replace(/<a data-jump[^>]*>[^<]*<\/a>/g, ""), /Old done|Parked story/);
});

test("filters: an unknown key or value is no filter; a hostile value is escaped; a part answers with the page's query", async (t) => {
  const dashboard = await serve(t, board3(t).main);
  const whole = await get(dashboard);
  for (const query of ["?bogus=1", "?who=zzz", "?col=nope", "?main=999", "?milestone=nope&sort=x&group=on"]) assert.deepEqual(sorted(cardIds(await get(dashboard, query))), sorted(cardIds(whole)), query);
  for (const key of ["main", "milestone", "who", "col", "sort"]) {
    const page = await get(dashboard, `?${key}=${encodeURIComponent(HOSTILE)}`);
    assert.doesNotMatch(page, /<script>alert\(1\)/, key);
  }
  const query = "?who=mine&main=1&group=main"; // the lanes are By main story's (#342)
  const answer = await ask(dashboard, `/api/part/lanes${query}`);
  assert.equal(answer.status, 200);
  assert.equal(answer.body, part(await get(dashboard, query), "lanes"));
});

test("lanes: main-story order, the part in its lane, no card for a main story, d of t done and o/c open, a closed lane folded", async (t) => {
  const dashboard = await serve(t, board3(t).main);
  const page = await get(dashboard, "?group=main"); // By main story is a Display option (#342)
  const lanes = Object.fromEntries(lanesOf(page).map((lane) => [attr(lane, "data-lane"), lane]));
  assert.deepEqual(Object.keys(lanes), ["1", "2", "3", "none"]);
  assert.deepEqual(sorted(cardIds(lanes[1])), [4, 5, 11, 13]);
  assert.deepEqual(sorted(cardIds(lanes[2])), [6, 7, 10]);
  assert.deepEqual(sorted(cardIds(lanes.none)), [8, 9, 12, 14]);
  assert.doesNotMatch(text(first(lanes[2], '<a\\b[^>]*data-story="10"', "a")), /part of #|↑ #/, "a raw parent that is no main story: no part-of line, no chip (#222)");
  for (const main of [1, 2, 3]) assert.ok(!cardIds(page).includes(main), `#${main} is a lane, not a card`);
  assert.match(text(lanes[1]), /Checkout/);
  assert.match(text(lanes[1]), /1 of 5 done/, "moved, duplicate and wont-do stories are left out of the total");
  assert.match(text(lanes[1]), /4\/4 open/);
  assert.match(lanes[1], /Full: new stories for it wait in the Inbox/, "at the cap");
  assert.match(text(lanes[2]), /2\/4 open/);
  assert.doesNotMatch(lanes[2], /Full: new stories/);
  assert.match(text(lanes.none), /No main story/);
  assert.match(lanes[1], /<details\b[^>]*\bopen\b/);
  assert.doesNotMatch(lanes[3], /<details\b[^>]*\bopen\b/, "all its stories are closed: head only, folded");
  assert.deepEqual(cardIds(lanes[3]), []);
});
