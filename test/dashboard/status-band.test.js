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
const get = async (dashboard, route = "/") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
const model = (where) => lib("story", "cli-status.js").build(where.store).model;
const readState = (where) => lib("dashboard", "data.js").readState(where.main);

test("status band: the Board draws it collapsed with the summary line of the goal", T, async (t) => {
  const where = statusProject(t);
  const page = await get(await serve(t, where.main));
  const band = oneByAttr(page, "data-status-band");
  assert.equal(attr(band, "data-fold-key"), "status", "kept per browser by the fold key");
  assert.doesNotMatch(band.slice(0, band.indexOf(">") + 1), /\sopen\b/, "collapsed as drawn");
  const { goal, needs } = model(where);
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
  assert.deepEqual(data.needs.map((need) => need.text), fromView.needs.map((need) => need.text));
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
  assert.equal(byAttr(band, "data-status-need").length, fromView.needs.length);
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
