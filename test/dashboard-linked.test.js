// Board linked stories (docs/specs/dashboard-linked.md, "Test plan" journey 1-7 and Abuse; story #222): the lane head's
// sub-stories bar and `d of t done`, the Done main story's lane, the Flat main card and the parent chip, the panel's
// Sub-stories section and rolled-up rows, the subs POST route, Link existing through part 4's Edit POST and the live
// parts, over helpers/board3.js `linked` on a server on port 0 that each test stops. The served DOM contract these tests
// read: the panel section is `section[data-subs]` with `button[data-sub-add]`, `button[data-sub-link]` and one
// `[data-link-pick="<id>"][data-updated]` per story Link existing may pick; the Flat main card is an
// `a.story-card[data-story="<main>"]` in its own `card-<main>` part.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const h = require("./helpers/board3");
const { panelOf, storyPage } = require("./helpers/panel4");

const { linked, serve, ask, post, json, same, stream, part, first, elements, attr, text, lanesOf, laneIds, cardIds, lib } = h;
const { stageColour } = lib("dashboard", "stages.js");
const { laneDot, minutes } = lib("dashboard", "run-rows.js");
const COLUMNS = ["todo", "spec", "building", "checks", "look", "merge"];
const laneOf = (page, id) => lanesOf(page).find((lane) => attr(lane, "data-lane") === String(id));
const page = async (dashboard, route = "/") => { const got = await ask(dashboard, route); assert.equal(got.status, 200, route); return got.body; };
const subsOf = (panel) => first(panel, "<section\\b[^>]*\\sdata-subs\\b", "section");
const saved = (where) => fs.readFileSync(path.join(where.dir, "stories.json"), "utf8");
async function setup(t) {
  const where = linked(t);
  const dashboard = await serve(t, where.main);
  return { where, dashboard };
}

test("1. By main story: A's head bar has a cell per child in its stage colour, `1 of 3 done`; B (Done) has no lane unless ?main=B; no main card and no chip in a lane", async (t) => {
  const { where, dashboard } = await setup(t);
  const board = await page(dashboard, "/?group=main"); // By main story is a Display option (#342, dashboard-linked.md:18)
  const head = first(laneOf(board, where.A), "<summary\\b", "summary");
  const cells = elements(head, '<i\\b[^>]*\\stitle="#', "i");
  assert.deepEqual(cells.map((cell) => attr(cell, "title")), ["#28 Alpha build · building", "#29 Alpha next · todo", "#30 Alpha shipped · done"]);
  cells.forEach((cell, index) => assert.ok(attr(cell, "style").includes(stageColour(["building", "todo", "done"][index])), attr(cell, "style")));
  assert.match(text(head), /\b1 of 3 done\b/, "a child at stage Done counts without a resolution");
  assert.ok(!laneIds(board).includes(String(where.B)), "a main story at Done gets no lane");
  assert.deepEqual(laneIds(await page(dashboard, `/?main=${where.B}&group=main`)), [String(where.B)], "?main=B names it: its lane is drawn");
  for (const lane of lanesOf(board)) {
    assert.doesNotMatch(lane, /data-story="(1|2|3|27|31)"/, `no main card inside lane ${attr(lane, "data-lane")}`);
    assert.ok(!text(lane).includes("↑ #"), `no parent chip inside lane ${attr(lane, "data-lane")}`);
  }
});

test("2. Flat: A's card in its children's column with 2 lines and `+ 1 more`; children carry the chip, no [A] prefix, no `part of #`; C beside its open children; B none; a filter hides A", async (t) => {
  const { where, dashboard } = await setup(t);
  const flat = await page(dashboard, "/?group=off");
  const col = (id) => part(flat, `col-${id}`);
  assert.ok(cardIds(col("todo")).includes(where.A), "A sits in To do, the earliest stage of its open children");
  for (const id of COLUMNS.filter((one) => one !== "todo")) assert.ok(!cardIds(col(id)).includes(where.A), `A not in ${id}`);
  const card = part(flat, `card-${where.A}`);
  assert.ok(card, "A's card is its own part");
  assert.deepEqual(elements(card, '<i\\b[^>]*\\stitle="#', "i").map((cell) => attr(cell, "title")).length, 3, "the bar on the main card");
  assert.match(card, /href="\/story\/28"[\s\S]*href="\/story\/29"/, "its first 2 sub-stories as links, in order");
  assert.doesNotMatch(card, /href="\/story\/30"/);
  assert.match(text(card), /\+ 1 more/);
  const child = part(flat, "card-28");
  assert.match(text(child), /↑ #27 Alpha/);
  assert.match(child, /title="Sub-story of #27 Alpha"/);
  assert.ok(!text(child).includes("[Alpha]"), "the [main] title prefix is gone");
  assert.doesNotMatch(flat, /part of #/);
  assert.ok(cardIds(col("todo")).includes(where.C), "C's queued Inbox child is ignored: its card sits with its open children");
  assert.ok(!cardIds(flat).includes(where.B), "a Done main story has no card");
  const filtered = await page(dashboard, "/?group=off&milestone=v1");
  assert.ok(!cardIds(filtered).includes(where.A), "no child of A has milestone v1");
  assert.ok(cardIds(filtered).includes(where.C), "C's children 4 and 5 have v1");
});

test("2b. Flat main card: the main story's own milestone and tag chips under its title, then the bar and lines, then `☑ d/t` (as the panel counts), check dots and the PR row, as every card draws them (owner 28-11)", async (t) => {
  const { where, dashboard } = await setup(t);
  const res = { resolution: { kind: "wont-do", by: "you", at: "2026-11-27T10:00:00.000Z", reason: "no" } };
  where.patch(where.A, { milestone: "v2", tag: "ui", link: { pr: 77 }, nextStep: 4,
    steps: [{ id: 1, text: "One", done: true }, { id: 2, text: "Two", done: false }, { id: 3, text: "Three", done: false, ...res }] });
  where.record("7000-main", { at: h.stamp(60000), pid: 1, branch: "feature/a-27-main", sha: "f".repeat(7), pr: 77, story: where.A,
    lanes: [{ name: "unit", status: "green", seconds: 60 }, { name: "docs", status: "red", seconds: 30 }] });
  const card = part(await page(dashboard, "/?group=off"), `card-${where.A}`);
  assert.ok(card, "A's card");
  const words = text(card);
  assert.match(words, /\bv2\b/, "the milestone chip");
  assert.match(card, /class="tag-chip"[^>]*>ui</, "the tag chip");
  assert.match(words, /☑ 1\/2/, "a wont-do step is not counted, as in the panel's Steps");
  for (const lane of [{ name: "unit", status: "green" }, { name: "docs", status: "red" }]) assert.ok(card.includes(laneDot(lane)), `lane dot ${lane.name}`);
  assert.match(words, /PR #77/);
  const at = ["card-title", "milestone-chip", "linked-bar", "/story/28", "☑ 1/2", "check-dots", "PR #77"].map((mark) => card.indexOf(mark));
  assert.ok(at.every((one, index) => one >= 0 && (!index || one > at[index - 1])), `title, chips, bar, lines, steps, checks, PR in order: ${at}`);
});

test("4. Panel on A: `Sub-stories · 1 of 3 done`, 3 rows in order, Open next sub-story to #28, a rolled-up row for #28's PR; panel on D: no section", async (t) => {
  const { where, dashboard } = await setup(t);
  const panel = panelOf(await storyPage(dashboard, where.A), where.A);
  const subs = subsOf(panel);
  const words = text(subs);
  assert.match(words, /Sub-stories · 1 of 3 done/);
  const at = ["#28 Alpha build", "#29 Alpha next", "#30 Alpha shipped"].map((row) => words.indexOf(row));
  assert.ok(at.every((one) => one >= 0) && at[0] < at[1] && at[1] < at[2], `rows in order: ${at}`);
  assert.match(subs, /<a\b[^>]*href="\/story\/28"[^>]*>\s*Open next sub-story/, "the first sub-story not at Done");
  const from = panel.indexOf("Their pull requests and checks");
  assert.ok(from >= 0, "the rolled-up heading");
  const rolled = panel.slice(from);
  assert.match(text(rolled), /#50/);
  assert.match(text(rolled), /#28 Alpha build/);
  for (const lane of [{ name: "unit", status: "green" }, { name: "docs", status: "green" }]) assert.ok(rolled.includes(laneDot(lane)), `lane dot ${lane.name}`);
  assert.ok(text(rolled).includes(minutes(120)));
  assert.doesNotMatch(text(rolled), /#29 Alpha next/, "a child without a PR has no rolled-up row");
  const plain = panelOf(await storyPage(dashboard, where.D), where.D);
  assert.ok(plain, "D's panel");
  assert.doesNotMatch(plain, /data-subs\b|Sub-stories/);
});

test("5. POST subs: 200 { id, stage: todo } with parent A; a full C queues it in the Inbox with the warning; D, B and bad titles 400, nothing written; B's panel has no Add or Link existing", async (t) => {
  const { where, dashboard } = await setup(t);
  const before = saved(where);
  const route = (id) => `/api/stories/${id}/subs`;
  assert.equal((await ask(dashboard, route(where.A), { method: "POST", origin: same(dashboard), body: { title: "No token" } })).status, 403);
  assert.equal((await ask(dashboard, route(where.A), { method: "POST", origin: "http://evil.example", token: h.TOKEN, body: { title: "Foreign" } })).status, 403);
  for (const [id, title, pattern] of [[where.D, "Under D", /^#34 is not an active main story$/], [where.B, "Under B", /^#31 is not an active main story$/],
    [where.A, "", /^Write the story first$/], [where.A, "x".repeat(121), /^A title is 120 characters at most/]]) {
    const got = await post(dashboard, route(id), { title });
    assert.equal(got.status, 400, `${id} ${title.slice(0, 10)}: ${got.body}`);
    assert.match(json(got).error, pattern);
  }
  assert.equal(saved(where), before, "nothing written by a refusal");
  const added = await post(dashboard, route(where.A), { title: "Alpha extra" });
  assert.equal(added.status, 200, added.body);
  const body = json(added);
  assert.equal(body.stage, "todo");
  assert.equal(body.warning, undefined);
  assert.deepEqual(((one) => [one.title, one.parent, one.stage])(where.item(body.id)), ["Alpha extra", where.A, "todo"]);
  const queued = json(await post(dashboard, route(where.C), { title: "One too many" }));
  assert.deepEqual([queued.stage, queued.warning], ["inbox", "#1: 4/4 open; queued in the Inbox"]);
  assert.deepEqual(((one) => [one.parent, one.stage])(where.item(queued.id)), [where.C, "inbox"]);
  const bygone = panelOf(await storyPage(dashboard, where.B), where.B);
  assert.match(subsOf(bygone), /Sub-stories/);
  assert.doesNotMatch(bygone, /data-sub-add|data-sub-link/, "a main story at Done: no Add, no Link existing");
  assert.match(subsOf(panelOf(await storyPage(dashboard, where.A), where.A)), /data-sub-add[\s\S]*data-sub-link|data-sub-link[\s\S]*data-sub-add/);
});

test("6. Link existing: A's panel lists only stories with no main, not Inbox, not main; part 4's Edit puts D under A; a stale expect is refused", async (t) => {
  const { where, dashboard } = await setup(t);
  const subs = subsOf(panelOf(await storyPage(dashboard, where.A), where.A));
  const ids = new Set([...subs.matchAll(/data-link-pick="(\d+)"/g)].map((hit) => Number(hit[1])));
  assert.ok(ids.has(where.D), "D, a story without a main story");
  for (const id of [28, 33, 22, where.A, where.C, 2]) assert.ok(!ids.has(id), `#${id} is not offered (has a main, is in the Inbox or is a main story)`);
  const stale = await post(dashboard, "/api/stories/12/edit", { fields: { parent: where.A }, expect: "2000-01-01T00:00:00.000Z" });
  assert.equal(stale.status, 409, stale.body);
  assert.equal(where.item(12).parent ?? null, null);
  const linkedD = await post(dashboard, `/api/stories/${where.D}/edit`, { fields: { parent: where.A }, expect: where.item(where.D).updatedAt });
  assert.equal(linkedD.status, 200, linkedD.body);
  assert.equal(where.item(where.D).parent, where.A);
  assert.match(text(subsOf(panelOf(await storyPage(dashboard, where.A), where.A))), /#34 Loose end/, "A's Sub-stories now lists D");
});

test("7. Live: an On hold child's card part carries the chip (By main story), a lane child's not; a child's move changes card-A and the col-* members", { timeout: 120000 }, async (t) => {
  const { where, dashboard } = await setup(t);
  assert.ok(!text((await ask(dashboard, "/api/part/card-28?group=main")).body).includes("↑ #"), "a child drawn in its lane: no chip");
  const reader = await stream(t, dashboard);
  await reader.waitFor((one) => one.events.length >= 1);
  where.move(29, "hold");
  await reader.waitFor((one) => one.events.some((event) => event.event === "changed" && ["card-27", "col-todo", "col-building"].every((id) => event.data.parts.includes(id))));
  const held = await ask(dashboard, "/api/part/card-29");
  assert.equal(held.status, 200);
  assert.match(text(held.body), /↑ #27 Alpha/, "On hold is outside the lanes: the chip is in its one part");
  assert.match(text((await ask(dashboard, "/api/part/card-27")).body), /#28 Alpha build/, "A's main card part draws its lines");
});

test("Abuse: hostile titles come back escaped in the chip, the main card's lines, the bar, the panel rows and the Link list", async (t) => {
  const { where, dashboard } = await setup(t);
  const evil = 'Evil "><b>bold</b><script>alert(1)</script>';
  for (const id of [where.A, 28, where.D]) where.patch(id, { title: `${evil} ${id}` });
  const raw = (html) => { assert.ok(!html.includes('"><b>bold'), "no raw markup"); assert.ok(!html.includes("<script>alert(1)"), "no raw script"); };
  const flat = await page(dashboard, "/?group=off");
  raw(flat);
  assert.ok(text(part(flat, "card-28")).includes(`↑ #27 ${evil} 27`), "the chip shows the title as text");
  assert.ok(text(part(flat, `card-${where.A}`)).includes(`#28 ${evil} 28`), "the main card's line shows the title as text");
  const panel = panelOf(await storyPage(dashboard, where.A), where.A);
  raw(panel);
  assert.ok(text(subsOf(panel)).includes(`#28 ${evil} 28`), "the Sub-stories row");
  assert.ok(text(subsOf(panel)).includes(`#34 ${evil} 34`), "the Link existing list");
});
