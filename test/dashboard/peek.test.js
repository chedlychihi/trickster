// #681, the peek (docs/specs/dashboard-plan.md "Peek (part 3)"; dashboard-plan-build.md "Test plan" 3; keep-list rows
// 5, 35-51, 61, 68; target docs/specs/pictures/dashboard-plan-2.png). The served pages in the vm browser
// (helpers/panel-env.js) with the page's scripts in the page's order. Read by data-* and visible text only.
const test = require("node:test");
const assert = require("node:assert/strict");
const { serve, stream, TOKEN } = require("../helpers/dashboard-live");
const { byAttr, oneByAttr, attr, text } = require("../helpers/board3");
const { panel4 } = require("../helpers/panel4");
const { makeEnv, parse } = require("../helpers/panel-env");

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

/** The Board in the vm browser. Every GET waits in `env.waiting` until the test answers it; a POST is answered 200 */
async function board(t, prepare) {
  const { where, dashboard } = await start(t, prepare);
  const env = makeEnv();
  parse(env, /<body\b[^>]*>([\s\S]*)<\/body>/.exec(await get(dashboard, "/old"))[1], env.body);
  Object.assign(env.window.location, { pathname: "/", search: "", href: `${env.window.location.origin}/` });
  env.pushed = [];
  env.window.history = { pushState: (_, __, url) => { env.pushed.push(url); env.window.location.pathname = url; }, replaceState() {} };
  const proto = Object.getPrototypeOf(env.body);
  proto.cloneNode = function cloneNode() {
    const copy = env.h(this.tagName.toLowerCase(), { ...this.attrs });
    copy.text = this.text;
    for (const child of this.children) copy.append(child.cloneNode());
    return copy;
  };
  env.window.DOMParser = class { parseFromString(html) { const holder = env.h("div"); parse(env, html, holder); return { querySelector: (s) => holder.querySelector(s) }; } };
  env.document.adoptNode = (node) => { node.remove(); return node; };
  env.window.FormData = class { constructor(form) { return form.querySelectorAll("input, textarea, select").map((one) => [one.name, one.value]); } };
  env.waiting = [];
  env.posts = [];
  env.window.fetch = (url, init = {}) => {
    if (init.method === "POST") {
      env.posts.push([String(url), JSON.parse(init.body)]);
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ status: 200, updatedAt: "2026-12-09T10:00:00.000Z", from: "building", step: 5 }) });
    }
    return new Promise((resolve) => env.waiting.push({ url: String(url), reply: (status, body = "") => resolve({ ok: status < 300, status, text: async () => body }) }));
  };
  env.load("live.js", "client.js", "board-keys.js", "board-actions.js", "board-peek.js", "panel.js", "panel-edit.js");
  env.window.trickster.toast = (words) => env.toasts.push({ text: String(words) }); // live.js draws toasts the fake DOM has no room for
  env.card = (id) => env.body.querySelector(`a.story-card[data-story="${id}"]`);
  env.panels = () => env.body.querySelectorAll("[data-story-panel]");
  env.key = (key, target = env.document.activeElement, more = {}) => env.dispatch(target, "keydown", { key, ...more });
  env.press = (id, key) => { env.card(id).focus(); env.key(key); };
  env.fill = async (id, at = env.waiting.length - 1) => { env.waiting[at].reply(200, await get(dashboard, `/api/part/panel-${id}`)); await env.flush(10); };
  return { env, where, dashboard };
}

for (const key of [" ", "Enter"]) {
  test(`${key === " " ? "Space" : key} on a focused card opens the peek with the card's data before the request ends`, T, async (t) => {
    const { env } = await board(t);

    env.press(27, key);

    const peek = env.panels()[0];
    assert.equal(peek?.dataset.storyPanel, "27");
    assert.equal(peek.querySelector("h2").textContent, "Panel story");
    assert.match(peek.querySelector("[data-main-label]").textContent, /^#2 Search$/);
    assert.deepEqual(env.waiting.map((one) => one.url), ["/api/part/panel-27"]);
    assert.deepEqual(env.pushed, ["/story/27"]);
  });
}

test("a click on a card opens the peek, and the panel route's reply fills it", T, async (t) => {
  const { env } = await board(t);
  env.card(27).click();

  await env.fill(27);

  assert.equal(env.panels().length, 1);
  assert.ok(env.panels()[0].querySelector("[data-steps]"));
  assert.ok(env.document.activeElement === env.panels()[0].querySelector("[data-panel-close]"), "Close has the focus");
});

test("card text with markup stays text in the peek", T, async (t) => {
  const { env } = await board(t, (where) => where.patch(27, { title: HOSTILE, details: HOSTILE }));

  env.press(27, "Enter");

  const peek = env.panels()[0];
  assert.equal(peek.querySelector("h2").textContent, HOSTILE);
  assert.equal(peek.querySelectorAll("img, script").length, 0);
});

test("open A then B with A's reply last: the peek shows B only", T, async (t) => {
  const { env } = await board(t);
  env.card(27).click();
  env.card(4).click();

  await env.fill(4, 1);
  await env.fill(27, 0);

  assert.deepEqual(env.panels().map((one) => one.dataset.storyPanel), ["4"]);
});

test("a reply after the peek was closed opens nothing", T, async (t) => {
  const { env } = await board(t);
  env.card(27).click();
  env.key("Escape");

  await env.fill(27, 0);

  assert.equal(env.panels().length, 0);
});

test("Back closes the peek and Forward opens it again", T, async (t) => {
  const { env } = await board(t);
  env.card(27).click();

  env.window.location.pathname = "/";
  env.dispatch(env.body, "popstate");
  assert.equal(env.panels().length, 0);
  env.window.location.pathname = "/story/27";
  env.dispatch(env.body, "popstate");

  assert.deepEqual(env.panels().map((one) => one.dataset.storyPanel), ["27"]);
  assert.deepEqual(env.pushed, ["/story/27"], "Back and Forward add no history entry");
});

test("Esc closes the peek and returns the focus to its card", T, async (t) => {
  const { env } = await board(t);
  env.press(27, "Enter");
  await env.fill(27);

  env.key("Escape");

  assert.equal(env.panels().length, 0);
  assert.ok(env.document.activeElement === env.card(27));
  assert.deepEqual(env.pushed, ["/story/27", "/"]);
});

test("a failed request keeps the card's data, says so and offers Retry", T, async (t) => {
  const { env } = await board(t);
  env.card(27).click();

  env.waiting[0].reply(500);
  await env.flush(10);

  const peek = env.panels()[0];
  assert.match(peek.querySelector("[data-peek-error]").textContent, /#27 did not load\. Nothing was changed\./);
  assert.equal(peek.querySelector("h2").textContent, "Panel story");
  peek.querySelector("[data-peek-retry]").click();
  await env.fill(27);
  assert.ok(env.panels()[0].querySelector("[data-steps]"));
  assert.deepEqual(env.pushed, ["/story/27"]);
});

test("a held click widens the card in place and opens no peek", T, async (t) => {
  const { env } = await board(t);
  const card = env.card(27);

  env.dispatch(card, "pointerdown", { button: 0 });
  for (const timer of env.timers.filter((one) => one.ms > 50 && one.ms < 1000)) timer.fn();
  env.dispatch(card, "pointerup");
  card.click();
  await env.flush();

  assert.equal(card.hasAttribute("data-peek"), true);
  assert.deepEqual(env.waiting.map((one) => one.url), [], "no panel is read");
  assert.equal(env.panels().length, 0);
  assert.deepEqual(env.pushed, []);
});

test("o and c give Look OK and Needs changes on the focused card and in its peek", T, async (t) => {
  const { env } = await board(t, (where) => where.move(4, "look"));
  env.window.prompt = () => "Close the gap";

  env.press(4, "o");
  env.card(4).click();
  env.key("c");
  await env.flush();

  assert.deepEqual(env.posts, [["/api/story/4/look", { verdict: "ok" }], ["/api/story/4/look", { verdict: "changes", text: "Close the gap" }]]);
  assert.match(env.body.querySelector("[data-shortcuts]").textContent, /o \/ c · Look OK \/ Needs changes/);
});

test("a button inside a card opens no peek", T, async (t) => {
  const { env } = await board(t, (where) => where.move(4, "look"));

  env.card(4).querySelector('[data-look="ok"]').click();
  await env.flush();

  assert.equal(env.panels().length, 0);
});

test("every panel action works from the peek", T, async (t) => {
  const { env, where } = await board(t);
  env.card(27).click();
  await env.fill(27);
  const peek = () => env.panels()[0];
  const one = (selector) => { const found = peek().querySelector(selector); assert.ok(found, selector); return found; };

  const tick = one('[data-step="5"] [data-step-tick]');
  tick.checked = true;
  env.dispatch(tick, "change");
  one('[data-step-add] [name="text"]').value = "One more";
  env.dispatch(one("[data-step-add]"), "submit");
  one("[data-asking] textarea").value = "Blue";
  one("[data-asking] button").click();
  one("[data-note] textarea").value = "Watch the colours";
  env.dispatch(one("[data-note] form"), "submit");
  env.dispatch(one("[data-stage-form]"), "submit");
  one("[data-copy-link]").click();
  one("[data-card-copy]").click();
  one("[data-story-edit]").click();
  await env.flush(10);

  assert.deepEqual(env.posts.map(([url]) => url), ["steps/5", "steps", "answer", "note", "stage"].map((verb) => `/api/stories/27/${verb}`));
  assert.equal(env.clipboard[0], `${env.window.location.origin}/story/27`);
  assert.equal(env.clipboard.length, 2, "the hand-off card is copied");
  assert.equal(one("dialog[data-edit]").open, true);
  for (const hook of ["[data-picture-input]", "[data-picture-open]"]) one(hook);
  assert.ok((await get(await serve(t, where.main), "/api/part/panel-2")).includes("data-subs"), "a main story keeps Sub-stories");
});

test("a live update never replaces the answer box with typed text", T, async (t) => {
  const { env } = await board(t);
  let events;
  env.window.EventSource = class { constructor() { events = {}; } addEventListener(type, fn) { events[type] = fn; } };
  env.load("live.js");
  env.card(27).click();
  await env.fill(27);
  const area = env.panels()[0].querySelector("[data-asking] textarea");
  area.value = "half an answer";
  const before = env.waiting.length;

  events.changed({ data: JSON.stringify({ version: "x", parts: ["panel-27"] }) });
  await env.flush(10);

  assert.equal(env.waiting.length, before, "the panel is not read while the box holds text");
  assert.equal(env.panels()[0].querySelector("[data-asking] textarea").value, "half an answer");
});

test("a move in one tab tells the other tab's peek to redraw", T, async (t) => {
  const { dashboard } = await start(t);
  const tab = await stream(t, dashboard);
  await get(dashboard, "/api/part/panel-4");

  assert.equal((await call(dashboard, "/api/stories/4/stage", { body: { stage: "hold" } })).status, 200);

  await tab.waitFor((one) => one.events.some((e) => e.event === "changed" && e.data.parts.includes("panel-4")));
});
