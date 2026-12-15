// #782, the Board's header and sidebar (docs/specs/dashboard-plan.md "Board (part 2)", dashboard-plan-build.md "Test plan" 2,
// target docs/specs/pictures/dashboard-plan-1.png; keep-list rows 27, 28, 29, 31, 32). Read by data-* and visible text only.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, serve, ask, byAttr, oneByAttr, attr, text, HOSTILE } = require("../helpers/board3");
const { makeEnv } = require("../helpers/live-env");

const T = { timeout: 120000 };
const LOST = "Connection lost: reconnecting";
const get = async (dashboard, route = "/old") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
const pageOf = async (t, options, route) => get(await serve(t, board3(t, options).main), route);
/** live.js on the fake browser, connected */
async function started() {
  const env = makeEnv();
  env.dot.text = "";
  env.load();
  env.es[0].open();
  await env.flush();
  return env;
}

test("the header names the page with its open and done counts", T, async (t) => {
  const left = oneByAttr(oneByAttr(await pageOf(t), "data-head"), "data-zone", "left");

  assert.match(text(left), /^Board \d+ open · 6 done$/);
});

test("the header holds needs-you, the search box, + Idea and the connection dot, in that order", T, async (t) => {
  const head = oneByAttr(await pageOf(t), "data-head");

  const at = ["data-needs-pill", "data-palette-open", "data-idea-open", "data-connection"].map((name) => head.search(new RegExp(`\\s${name}\\b`)));

  assert.ok(at.every((index) => index >= 0), `all present: ${at}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at);
  assert.equal(text(oneByAttr(head, "data-palette-open")), "Search stories /");
});

test("the header has no Inbox, agents or last run item", T, async (t) => {
  const head = oneByAttr(await pageOf(t), "data-head");

  for (const name of ["data-inbox-open", "data-live-facts", "data-last-run"]) assert.equal(byAttr(head, name).length, 0, name);
});

test("the served connection dot says nothing", T, async (t) => {
  const head = oneByAttr(await pageOf(t), "data-head");

  assert.equal(text(oneByAttr(head, "data-live")), "");
});

test("the connection says nothing while the stream is open", T, async () => {
  const env = await started();

  await env.advance(60000);

  assert.equal(env.dot.textContent, "");
});

test("the connection speaks only after the stream was lost for 5 s, and stops once it is back", T, async () => {
  const env = await started();

  env.es[0].fail();
  await env.advance(4900);
  const early = env.dot.textContent;
  await env.advance(200);
  const lost = env.dot.textContent;
  env.es[0].open();

  assert.deepEqual([early, lost, env.dot.textContent], ["", LOST, ""]);
});

test("the sidebar's Inbox entry carries the Inbox count", T, async (t) => {
  const side = oneByAttr(await pageOf(t), "data-side");

  const entry = oneByAttr(side, "data-inbox-open");

  assert.equal(text(oneByAttr(entry, "data-count", "inbox")), "4");
});

for (const route of ["/old", "/todo"]) {
  test(`the owner line is the foot of the sidebar on ${route}`, T, async (t) => {
    const page = await pageOf(t, {}, route);

    const side = oneByAttr(page, "data-side");

    assert.match(text(oneByAttr(side, "data-owner")), /^Owner alice · /);
    assert.ok(side.endsWith(`${oneByAttr(side, "data-owner")}</aside>`), "nothing follows it in the sidebar");
    assert.equal(byAttr(oneByAttr(page, "data-head"), "data-owner").length, 0, "not in the header");
  });
}

test("a hostile owner name stays escaped", T, async (t) => {
  const page = await pageOf(t, { config: { project: { name: "shop", owner: HOSTILE } } });

  const foot = oneByAttr(oneByAttr(page, "data-side"), "data-owner");

  assert.ok(!page.includes(HOSTILE), "never raw in the page");
  assert.ok(text(foot).includes(HOSTILE), "shown as text");
  assert.equal(attr(foot, "onerror"), null);
});
