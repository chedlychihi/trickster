// The Status band (docs/specs/dashboard-status-band.md, #873, Test plan 1, 2 and 8): a collapsed band above In flight with
// the summary line, its expanded sections from the story status view's data, and its own live part. Contract the tests pin:
//  - `scripts/dashboard/status-band.js` exports `statusData(state)` -> { plan: { title, left, steps }, tracks, next, needs }
//    (plan, tracks and needs are the story status model's goal, tracks and needs; next is the planner's path, in order);
//  - the band is a `<details data-status-band data-fold-key="status">`, closed as drawn, in the part `status`; its sections
//    are `[data-status-plan|tracks|next|needs|reports]`, one `[data-status-track]`, `[data-status-need]` and
//    `[data-status-next-row]` per entry.
const test = require("node:test");
const assert = require("node:assert/strict");
const { statusProject, serve, ask, byAttr, oneByAttr, attr, text, part, lib } = require("../helpers/status-band");

const T = { timeout: 120000 };
const get = async (dashboard, route = "/old") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
const model = (where) => lib("story", "cli-status.js").build(where.store).model;
const readState = (where) => lib("dashboard", "data.js").readState(where.main);

test("status band: the Board draws it collapsed with the summary line of the goal", T, async (t) => {
  const where = statusProject(t);
  const page = await get(await serve(t, where.main));
  const band = oneByAttr(page, "data-status-band");
  assert.equal(attr(band, "data-fold-key"), "status", "kept per browser by the fold key");
  assert.doesNotMatch(band.slice(0, band.indexOf(">") + 1), /\sopen\b/, "collapsed as drawn");
  const { goal } = model(where), needs = lib("dashboard", "status-band.js").statusData(readState(where)).needs; // the one needs list (#890 answer 1)
  const summary = text(/<summary\b[\s\S]*?<\/summary>/.exec(band)?.[0] || "");
  assert.match(summary, new RegExp(`Status\\s+Plan ${goal.title} · ${goal.left} left · ${needs.length} need you`), summary);
});

test("status band: the expanded data holds plan, tracks, next and needs you of the story status view", T, async (t) => {
  const where = statusProject(t);
  const fromView = model(where);
  const data = lib("dashboard", "status-band.js").statusData(readState(where));
  assert.equal(data.plan.title, fromView.goal.title);
  assert.equal(data.plan.left, fromView.goal.left);
  assert.deepEqual(data.plan.steps.map((step) => step.text), fromView.goal.steps.map((step) => step.text));
  const rows = (tracks) => tracks.map((track) => [track.id, track.rows.map((row) => row.id)]);
  assert.deepEqual(rows(data.tracks), rows(fromView.tracks));
  assert.equal(data.tracks.length, 2, "the fixture's two tracks");
  const own = data.needs.map((need) => need.text); // the model's rows all stay; the Board's merge rows come on top (#890 answer 1)
  assert.deepEqual(own.filter((text) => fromView.needs.some((need) => need.text === text)), fromView.needs.map((need) => need.text));
  assert.ok(data.needs.length > 0, "the fixture has a story that needs the owner");
  const facts = lib("story", "tracks.js").localFacts(where.store);
  const path = lib("story", "planner.js").rankPath(where.store.read(), { facts }).path.map((entry) => entry.id);
  assert.ok(data.next.length > 0 && data.next.length <= path.length, "the planner's next stories");
  assert.deepEqual(data.next.map((entry) => entry.id), path.slice(0, data.next.length), "in the planner's order");
});

test("status band: the expanded band draws its sections in order with one row per entry", T, async (t) => {
  const where = statusProject(t);
  const page = await get(await serve(t, where.main));
  const band = oneByAttr(page, "data-status-band");
  const at = ["plan", "tracks", "next", "needs", "reports"].map((name) => band.indexOf(`data-status-${name}`));
  assert.ok(at.every((index) => index >= 0), `all five sections are drawn: ${at}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at, "PLAN, TRACKS, NEXT, NEEDS YOU, REPORTS in that order");
  const fromView = model(where);
  assert.equal(byAttr(band, "data-status-track").length, fromView.tracks.length);
  assert.equal(byAttr(band, "data-status-need").length, lib("dashboard", "status-band.js").statusData(readState(where)).needs.length);
  const tracksHtml = oneByAttr(band, "data-status-tracks");
  for (const track of fromView.tracks) for (const row of track.rows) assert.match(tracksHtml, new RegExp(`#${row.id}\\b`), `track ${track.id} names #${row.id}`);
});

test("status band: it sits above In flight, as its own live part the part route draws", T, async (t) => {
  const where = statusProject(t);
  const dashboard = await serve(t, where.main);
  const page = await get(dashboard);
  const status = page.indexOf('data-part="status"'), flight = page.indexOf('data-part="inflight"');
  assert.ok(status >= 0 && flight >= 0, "both parts are drawn");
  assert.ok(status < flight, "the Status band is above In flight");
  const own = part(page, "status");
  assert.ok(own && byAttr(own, "data-status-band").length === 1, "the band is inside the part `status`");
  assert.ok(!part(page, "inflight").includes("data-status-band"), "In flight does not hold it");
  const swapped = await get(dashboard, "/api/part/status");
  assert.ok(byAttr(swapped, "data-status-band").length === 1, "/api/part/status draws it for the live swap");
});

test("status band: a track is one row with its name, bar, count, two story chips and +n; the legend stays in the Tracks head", T, () => {
  const row = (id, state) => ({ id, title: `story ${id}`, state: { id: state, text: state } });
  const tracks = [{ id: "t1", name: "Big track", direction: "go", merged: [1, 2], later: [],
    rows: [row(11, "building"), row(12, "filed"), row(13, "filed"), row(14, "tests"), row(15, "parked")] }];
  const html = lib("dashboard", "status-band.js").tracksHtml(tracks, []);
  const one = byAttr(html, "data-status-track");
  assert.equal(one.length, 1, "one row for the track");
  assert.equal((one[0].match(/class="status-story"/g) || []).length, 2, "at most two chips");
  assert.match(text(one[0]), /Big track.*2\/7.*#11.*building.*#12.*filed.*\+3/, text(one[0]));
  assert.doesNotMatch(one[0], /#13\b|#14\b/, "the other open stories are not drawn");
  const head = /<header[\s\S]*?<\/header>/.exec(oneByAttr(html, "data-status-tracks"))?.[0] || "";
  assert.match(head, /status-legend/, "the legend is in the Tracks column head");
});

test("status band: the expanded band draws NEXT with the planner's stories right after Tracks", T, async (t) => {
  const where = statusProject(t);
  const band = oneByAttr(await get(await serve(t, where.main)), "data-status-band");
  const next = oneByAttr(band, "data-status-next");
  assert.ok(byAttr(next, "data-status-next-row").length > 0 && byAttr(next, "data-status-next-row").length <= 3, "up to three rows with their state");
  assert.ok(band.indexOf("data-status-tracks") < band.indexOf("data-status-next"), "NEXT is under Tracks");
});

test("status band: track rows share one grid and a chip shows the short stage word with the full text in its title", T, () => {
  const long = "parked: out of 0.1.4 (owner); needs a decision";
  const tracks = [{ id: "t1", name: "Scripts and hooks quality", direction: "go", merged: [], later: [],
    rows: [{ id: 21, title: "a", state: { id: "parked", text: long } }, { id: 22, title: "b", state: { id: "shipped", text: "shipped, PR #405 open" } }] }];
  const html = lib("dashboard", "status-band.js").tracksHtml(tracks, []);
  assert.equal(byAttr(html, "data-status-track").length, 1);
  assert.match(html, /class="status-track-list"[^>]*><div class="status-track"/, "the rows sit in one grid, so the name column fits the longest name");
  const chips = html.match(/<span class="status-state"[^>]*>.*?<\/span>/g).filter((chip) => !/merged|working|tests|filed/.test(text(chip)) || /parked|shipped/.test(text(chip)));
  assert.ok(chips.some((chip) => text(chip) === "parked" && chip.includes(`title="${long}"`)), "parked chip: short word, full text in the title");
  assert.ok(chips.some((chip) => text(chip) === "shipped" && chip.includes('title="shipped, PR #405 open"')), "shipped chip: short word, full text in the title");
  assert.match(html, /Scripts and hooks quality/, "the whole track name is drawn");
});

test("status band: Needs you titles drop the wrapping brackets of the status text", T, () => {
  const html = lib("dashboard", "status-band.js").needsHtml([
    { text: "#279 (Away ends only when the user is really...): 1 proposal", story: 279, source: "proposals" },
    { text: "#880 (Plain one)", story: 880, source: "red" }]);
  const rows = byAttr(html, "data-status-need").map(text);
  assert.ok(rows[0].includes("Away ends only when the user is really...") && !/\(Away|really\.\.\.\)/.test(rows[0]), rows[0]);
  assert.ok(rows[1].includes("Plain one") && !rows[1].includes("("), rows[1]);
});

test("status band: Next shows the story state as the Board says it, not the bare stage", T, () => {
  const items = [{ id: 1, stage: "building", link: { pr: 405 } }, { id: 2, stage: "building" }, { id: 3, stage: "tests" }];
  const states = { 1: { id: "review", text: "review" }, 2: { id: "building", text: "building, builder working" }, 3: { id: "tests-written", text: "tests written" } };
  const next = items.map((item) => ({ id: item.id, title: `story ${item.id}` }));
  const html = lib("dashboard", "status-band.js").nextHtml(next, { list: { items } }, states);
  assert.deepEqual(byAttr(html, "data-status-next-row").map((row) => text(row).replace(/^.*story \d\s*/, "")), ["PR 405 · review", "builder working", "tests written"]);
});

test("status band: a merge row reads like the others (title, no stray colon) and two model rows of one story stay", T, () => {
  const { withBoardNeeds, needsHtml } = lib("dashboard", "status-band.js");
  const state = { list: { items: [{ id: 884, title: "Feature: every workflow part", stage: "merge", link: { pr: 9 } }] }, prs: [], store: {} };
  const rows = withBoardNeeds([{ story: 7, text: "#7 (first)", source: "red" }, { story: 7, text: "#7 (second)", source: "look" }], state);
  assert.equal(rows.filter((row) => row.story === 7).length, 2, "both model rows of #7 stay");
  const merge = byAttr(needsHtml(rows), "data-status-need").map(text).find((row) => row.includes("884"));
  assert.ok(merge && /Waiting merge: Feature: every workflow part/.test(merge) && !/#884\s*:/.test(merge) && !/^\s*#?884\s*:/.test(merge), merge);
});
