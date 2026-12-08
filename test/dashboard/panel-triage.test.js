// #781, Inbox triage in the story panel (docs/specs/dashboard-plan.md "Board (part 2)", keep-list rows 9 and 71, target
// docs/specs/pictures/dashboard-plan-4.png). The served pages in the vm browser (helpers/panel-env.js) with the page's
// scripts in the page's order. Read by data-* and visible text only.
const test = require("node:test");
const assert = require("node:assert/strict");
const { board3, serve, ask, post, byAttr, oneByAttr, attr, text } = require("../helpers/board3");
const { makeEnv, parse } = require("../helpers/panel-env");

const T = { timeout: 120000 };
const EXITS = ["accept", "duplicate", "decline", "snooze"];
const get = async (dashboard, route) => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
const start = async (t) => { const where = board3(t); return { where, dashboard: await serve(t, where.main) }; };
const panelOf = async (dashboard, id) => oneByAttr(await get(dashboard, `/story/${id}`), "data-story-panel", id);

/** The story's page in the vm browser, its panel on <body> as client.js hangs it */
async function open(t, id) {
  const { where, dashboard } = await start(t);
  const page = await get(dashboard, `/story/${id}`);
  const env = makeEnv();
  parse(env, /<body\b[^>]*>([\s\S]*)<\/body>/.exec(page)[1], env.body);
  const panel = env.body.querySelector('[data-part^="panel-"]');
  env.body.append(panel);
  env.window.location.pathname = `/story/${id}`;
  env.load("client.js", "board-keys.js", "board-actions.js", "board-peek.js", "panel.js", "panel-edit.js");
  env.refreshed = 0;
  env.window.trickster.refresh = () => { env.refreshed += 1; };
  env.window.FormData = class { constructor(form) { return form.querySelectorAll("input, textarea, select").map((one) => [one.name, one.value]); } };
  env.key = (key, target = env.document.activeElement, more = {}) => env.dispatch(target, "keydown", { key, ...more });
  env.form = (exit) => env.body.querySelector(`[data-story-panel] [data-triage-form][data-exit="${exit}"]`);
  const item = where.store.read().items.find((one) => one.id === id);
  return { env, item };
}

test("an Inbox story's panel has Accept, Duplicate, Decline and Snooze with their fields and the stale-write guard", T, async (t) => {
  const { where, dashboard } = await start(t);
  const updatedAt = where.store.read().items.find((one) => one.id === 24).updatedAt;

  const panel = await panelOf(dashboard, 24);

  assert.deepEqual(byAttr(panel, "data-triage").map((one) => [attr(one, "data-triage"), text(one)]), EXITS.map((exit) => [exit, exit[0].toUpperCase() + exit.slice(1)]));
  const forms = byAttr(panel, "data-triage-form");
  assert.deepEqual(forms.map((one) => attr(one, "data-expect")), EXITS.map(() => updatedAt));
  assert.deepEqual(forms.map((one) => [...one.matchAll(/<(?:input|select)\b[^>]*\sname="(\w+)"/g)].map((hit) => hit[1])), [["main", "story"], ["to"], ["reason"], ["until", "on"]]);
});

test("a story outside the Inbox has no triage in its panel", T, async (t) => {
  const { dashboard } = await start(t);

  for (const id of [6, 16]) {
    const panel = await panelOf(dashboard, id);
    assert.equal(byAttr(panel, "data-triage").length + byAttr(panel, "data-triage-form").length, 0, `#${id}`);
  }
});

for (const [key, exit, field, value, sent] of [["1", "accept", "story", "4", 4], ["2", "duplicate", "to", "4", 4], ["3", "decline", "reason", "Not needed", "Not needed"],
  ["H", "snooze", "until", "2099-01-01", "2099-01-01"]]) {
  test(`key ${key} opens the ${exit} field in the open panel and Enter posts it as the drawer did`, T, async (t) => {
    const { env, item } = await open(t, 24);
    env.reply = () => [200, { status: 200, id: 24, exit }];

    const pressed = env.key(key, env.body);
    const input = env.form(exit).querySelector(`[name="${field}"]`);
    assert.equal(pressed.defaultPrevented, true);
    assert.equal(env.form(exit).hidden, false);
    assert.ok(env.document.activeElement === env.form(exit).querySelector("input, select"), "the first field has the focus");
    assert.equal(env.window.location.href, "http://127.0.0.1:4545/story/27", "the board's own 1-5 does not navigate");
    input.value = value;
    input.focus();
    env.key("Enter", input, { ctrlKey: true });
    await env.flush(10);

    const posts = env.fetches.filter((call) => call.method === "POST");
    assert.deepEqual(posts.map((call) => [call.url, call.body]), [["/api/inbox/24/triage", { exit, expect: item.updatedAt, [field]: sent }]]);
    assert.equal(env.refreshed, 1, "the panel and the board are read again");
    assert.ok(!env.form(exit).contains(env.document.activeElement), "the sent form keeps no focus, so the live swap is not held");
  });
}

test("a click on a triage button opens its field", T, async (t) => {
  const { env } = await open(t, 24);

  env.body.querySelector('[data-story-panel] [data-triage="decline"]').click();

  assert.equal(env.form("decline").hidden, false);
});

test("Esc in a triage field closes the field and keeps the panel", T, async (t) => {
  const { env } = await open(t, 24);
  env.key("3", env.body);

  env.key("Escape");

  assert.equal(env.form("decline").hidden, true);
  assert.ok(env.body.querySelector("[data-story-panel]"));
});

test("after a send the story's panel and the Board show the new state", T, async (t) => {
  const { where, dashboard } = await start(t);
  const expect = where.store.read().items.find((one) => one.id === 24).updatedAt;

  assert.equal((await post(dashboard, "/api/inbox/24/triage", { exit: "decline", reason: "Not needed", expect })).status, 200);

  assert.equal(byAttr(await get(dashboard, "/api/part/panel-24"), "data-triage").length, 0);
  assert.equal(byAttr(await get(dashboard, "/api/part/col-inbox"), "data-story", "24").length, 0);
});

test("the first page holds no drawer and no triage form, and its script and part are gone", T, async (t) => {
  const { dashboard } = await start(t);

  const page = await get(dashboard, "/");

  for (const name of ["data-drawer", "data-inbox-item", "data-triage", "data-triage-form"]) assert.equal(byAttr(page, name).length, 0, name);
  assert.doesNotMatch(page, /board-drawer/);
  assert.equal((await ask(dashboard, "/assets/board-drawer.js")).status, 404);
  assert.equal((await ask(dashboard, "/api/part/inbox")).status, 404);
});

test("the header item, the sidebar and the counts strip lead to /#inbox", T, async (t) => {
  const { dashboard } = await start(t);

  for (const route of ["/", "/todo", "/story/6"]) {
    const openers = byAttr(await get(dashboard, route), "data-inbox-open");
    assert.ok(openers.length >= 2, route);
    for (const one of openers) assert.equal(attr(one, "href"), "/#inbox", `${route}: ${text(one)}`);
  }
  const strip = oneByAttr(await get(dashboard, "/todo"), "data-legend", "inbox");
  assert.equal(attr(strip, "href"), "/#inbox");
});

test("/#inbox lands on the Board's Inbox column", T, async (t) => {
  const { dashboard } = await start(t);

  const page = await get(dashboard, "/");

  const target = oneByAttr(page, "id", "inbox");
  assert.equal(byAttr(target, "data-col", "inbox").length, 1);
});

test("key i goes to /#inbox, but not while typing", T, async (t) => {
  const { env } = await open(t, 6);

  env.active = env.body.querySelector("[data-note] textarea");
  env.key("i");
  assert.equal(env.window.location.href, "http://127.0.0.1:4545/story/27");

  env.active = null;
  env.key("i", env.body);
  assert.equal(env.window.location.href, "/#inbox");
});

test("the Inbox column head shows the snoozed count next to the stale count", T, async (t) => {
  const { dashboard } = await start(t);

  const head = oneByAttr(await get(dashboard, "/"), "data-col-head", "inbox");

  assert.equal(text(head), "Inbox 4 1 stale 1 snoozed");
});
