// #681, what the peek's panel route and `/story/<id>` draw (docs/specs/dashboard-plan.md "Peek (part 3)";
// dashboard-plan-build.md "Test plan" 3; keep-list rows 36, 44, 46-51). Read by data-* and visible text only.
const test = require("node:test");
const assert = require("node:assert/strict");
const { serve, TOKEN } = require("../helpers/dashboard-live");
const { byAttr, oneByAttr, attr, text } = require("../helpers/board3");
const { panel4 } = require("../helpers/panel4");

const T = { timeout: 120000 };
const HOSTILE = '"><img src=x onerror=alert(1)>';

/** One server call with its own time limit */
async function call(dashboard, route, init = {}) {
  const origin = dashboard.url.replace(/\/$/, "");
  const answer = await fetch(`${origin}${route}`, { signal: AbortSignal.timeout(30000), ...init,
    ...(init.body ? { method: "POST", headers: { "content-type": "application/json", "x-trickster-token": TOKEN, origin }, body: JSON.stringify(init.body) } : {}) });
  return { status: answer.status, body: await answer.text() };
}
const get = async (dashboard, route) => { const answer = await call(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
const start = async (t, prepare = () => {}) => { const where = panel4(t); prepare(where); return { where, dashboard: await serve(t, where.main) }; };

test("the peek reads now, then details and steps, then a folded history", T, async (t) => {
  const { dashboard } = await start(t);

  const panel = await get(dashboard, "/api/part/panel-27");

  const order = ["<h2", "data-stepper", "data-panel-since", "data-asking", "data-details", "data-done-when", "data-steps", "data-stage-form", "data-handoff=", "data-history"];
  const at = order.map((mark) => panel.indexOf(mark));
  assert.deepEqual(order.filter((_, i) => at[i] < 0), []);
  assert.deepEqual([...at].sort((a, b) => a - b), at);
  const history = oneByAttr(panel, "data-history");
  assert.doesNotMatch(history.slice(0, history.indexOf(">")), /\sopen\b/);
  for (const hook of ["data-move-log", "data-log", "data-technical", "data-estimate"]) assert.equal(byAttr(history, hook).length, 1, hook);
});

test("what waits for nobody says so", T, async (t) => {
  const { dashboard } = await start(t);

  const panel = await get(dashboard, "/api/part/panel-4");

  assert.equal(text(oneByAttr(panel, "data-nothing-waits")), "Nothing waits for you");
});

test("details are normal text and steps are whole", T, async (t) => {
  const long = `Start ${"word ".repeat(60)}end`;
  const { dashboard } = await start(t, (where) => where.patch(4, { details: "one\ntwo", steps: [{ id: 1, text: long, done: false }] }));

  const panel = await get(dashboard, "/api/part/panel-4");

  const details = oneByAttr(panel, "data-details");
  assert.doesNotMatch(details, /<(pre|code)\b/);
  assert.match(details, /one\ntwo/);
  assert.match(text(oneByAttr(panel, "data-step", "1")), new RegExp(long));
});

test("a deep link draws the board with the peek open", T, async (t) => {
  const { dashboard } = await start(t);

  const page = await get(dashboard, "/story/27");

  assert.equal(attr(oneByAttr(page, "data-story-panel"), "data-story-panel"), "27");
  assert.ok(byAttr(page, "data-column").length > 0);
});

test("a link to a missing story draws the board with a not-found line; a hostile id draws no board", T, async (t) => {
  const { dashboard } = await start(t);

  const missing = await call(dashboard, "/story/999");
  const hostile = await call(dashboard, `/story/${encodeURIComponent(HOSTILE)}`);

  assert.equal(missing.status, 404);
  assert.equal(text(oneByAttr(missing.body, "data-story-missing")), "Story #999 was not found.");
  assert.ok(byAttr(missing.body, "data-column").length > 0);
  assert.equal(hostile.status, 404);
  assert.equal(byAttr(hostile.body, "data-column").length, 0);
  assert.ok(!hostile.body.includes(HOSTILE));
});

test("the kind reads lowercase and muted, as the target says", T, async (t) => {
  const { dashboard } = await start(t);

  const panel = await get(dashboard, "/api/part/panel-27");

  const kind = oneByAttr(panel, "data-panel-kind");
  assert.match(kind, /<span class="muted">[a-z-]+(?: · [^<]*)?<\/span>/);
});
