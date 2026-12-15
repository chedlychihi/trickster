// Spec ready (docs/specs/spec-ready.md, story #857, value 18), journey ready-on-board, the Board's drawing: a story with a
// `spec-agreed` fact (no work fact, no PR, no resolution) is `agreed` on every read and drawn in the Spec column when its kind
// has a Spec stage; a held one stays held, with an `On hold` chip carrying the reason; a Fix stays in To do; a test-writer's
// start moves it on to Tests. The command and the store: test/story/spec-ready-agreed.test.js. Dashboards start on port 0.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, serve, ask, byAttr, oneByAttr, attr, text, cardIds, lib } = require("../helpers/board3");

const REASON = "waits for <i>the owner</i> é";
const page = async (dashboard) => { const answer = await ask(dashboard, "/old"); assert.equal(answer.status, 200); return answer.body; };
const column = (html, id) => byAttr(html, "data-col", id)[0] ?? ""; // a column with no card may not be drawn
const holdLine = (html) => (/<details[^>]*hold-line[\s\S]*?<\/details>/.exec(html) || [""])[0];

/** board3 plus an Inbox Feature, a held Feature (with a reason), a plain Fix and a To do Feature (#4, Cart total) */
function fixture(t) {
  const where = board3(t, { config: { work: { profiles: { normal: { stories: 20 } } } } }); // the fixture holds 7 in flight: the default cap of 6 would hold the test-writer's start
  const { add, patch, store } = where;
  const ids = {
    inbox: add({ title: "Agreed inbox feature", kind: "feature", stage: "inbox" }, "you"),
    held: add({ title: "Held feature", kind: "feature" }),
    fix: add({ title: "Plain fix", kind: "fix" }),
    todo: 4,
  };
  patch(ids.held, { hold: { reason: REASON, at: new Date().toISOString(), by: "you" } });
  const agree = (id) => {
    const done = store.record({ story: String(id), kind: "spec-agreed", by: "hook", via: "tool", data: { branch: "feature/x", commit: "a".repeat(40), spec: "docs/specs/ready.md", values: "6bf64607" } });
    assert.equal(done.error, undefined, `spec-agreed for #${id}: ${done.error}`);
  };
  const item = (id) => store.read().items.find((one) => one.id === id);
  return { ...where, ids, agree, item };
}

test("ready-on-board: the Board draws an agreed Inbox Feature and a held one in Spec, the held one with its chip, a Fix stays in To do", { timeout: 180000 }, async (t) => {
  const f = fixture(t);
  const { ids } = f;
  const before = await page(await serve(t, f.main));
  assert.deepEqual(cardIds(column(before, "spec")).filter((id) => [ids.inbox, ids.held, ids.fix].includes(id)), [], "not agreed yet: not in Spec");
  const stages = Object.fromEntries(Object.entries(ids).map(([name, id]) => [name, f.item(id).stage]));
  for (const id of [ids.inbox, ids.held, ids.fix]) f.agree(id);
  assert.deepEqual([f.item(ids.inbox).agreed, f.item(ids.held).agreed, f.item(ids.fix).agreed], [true, true, true]);
  assert.deepEqual([f.item(ids.held).stage, f.item(ids.fix).stage], [stages.held, stages.fix], "the stage words do not change");
  assert.equal(f.item(ids.held).hold.reason, REASON, "the hold keeps its reason");
  const html = await page(await serve(t, f.main));
  const spec = cardIds(column(html, "spec"));
  assert.ok(spec.includes(ids.inbox) && spec.includes(ids.held), `Spec holds ${ids.inbox} and ${ids.held}: ${spec}`);
  assert.ok(!spec.includes(ids.fix), "a Fix is not drawn in Spec");
  assert.ok(cardIds(column(html, "todo")).includes(ids.fix), "the Fix stays in To do");
  assert.doesNotMatch(holdLine(html), new RegExp(`data-story="${ids.held}"`), "no longer in the On hold line");
  const card = oneByAttr(column(html, "spec"), "data-story", ids.held);
  assert.match(text(card), /On hold/);
  const chip = byAttr(card, "title").find((one) => /On hold/.test(text(one)) || attr(one, "title")?.includes("the owner"));
  assert.ok(chip, "a chip carries the reason on hover");
  assert.doesNotMatch(card, /<i>the owner<\/i>/, "the reason is escaped");
  assert.ok(!/On hold/.test(text(oneByAttr(column(html, "spec"), "data-story", ids.inbox))), "an agreed story not on hold has no chip");
});

test("ready-on-board: a test-writer's start moves an agreed story from Spec to Tests; agreed again after work began moves nothing", { timeout: 180000 }, async (t) => {
  const f = fixture(t);
  const { ids } = f;
  f.agree(ids.todo);
  assert.ok(cardIds(column(await page(await serve(t, f.main)), "spec")).includes(ids.todo), "agreed: in Spec");
  f.store.record({ story: String(ids.todo), kind: "agent-started", by: "hook", data: { role: "test-writer" } });
  // the stage is derived: the test-writer's "Tests first" commit puts the story's branch ahead of the base (the view's read of git)
  f.patch(ids.todo, { link: { branch: "feature/a-4-cart", pr: null } });
  const view = lib("story", "view.js");
  view.writeView(f.store.dir, { ...view.readView(f.store.dir), branches: { "feature/a-4-cart": { head: "a".repeat(40), ahead: 1 } } });
  const html = await page(await serve(t, f.main));
  assert.ok(cardIds(column(html, "tests")).includes(ids.todo), "moved on to Tests");
  assert.ok(!cardIds(column(html, "spec")).includes(ids.todo));
  f.agree(ids.todo);
  assert.notEqual(f.item(ids.todo).agreed, true, "work began: agreed again changes nothing");
  assert.ok(cardIds(column(await page(await serve(t, f.main)), "tests")).includes(ids.todo), "still in Tests");
});

test("ready-on-board: an agreed story leaves the needs-a-spec count and no PR or resolution story is marked; the caps count is the same", { timeout: 180000 }, (t) => {
  const f = fixture(t);
  const { needsYou } = lib("story", "needs-you.js");
  const counts = () => needsYou({ stories: f.store.read().items, config: f.store.config }).counts;
  const inFlight = () => f.store.read().items.filter((one) => !["todo", "inbox", "hold", "done"].includes(one.stage)).length;
  const [spec, flight] = [counts().spec, inFlight()];
  f.agree(f.ids.todo);
  assert.equal(counts().spec, spec - 1, "the needs-a-spec count drops by one");
  assert.equal(inFlight(), flight, "the caps read the same stages as before");
  f.agree(6); // Search box: a PR 31 and an agent
  f.agree(16); // done by a resolution
  assert.ok(!f.item(6).agreed && !f.item(16).agreed, "a PR, a work fact or a resolution is never agreed");
});
