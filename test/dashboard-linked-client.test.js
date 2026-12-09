// Board linked stories (docs/specs/dashboard-linked.md, Test plan "Client"; story #222): assets/board-keys.js, panel.js
// and panel-edit.js in a vm context (helpers/panel-env.js). The DOM contract these tests rely on, the smallest that holds
// the spec:
//  - a card is `a.story-card[data-story="<id>"]`; a main story's card (Flat) and panel carry `data-level="main"`;
//  - `p` on the selected card opens its panel the way Enter does (a click on the card; the test's click handler puts the
//    panel's `aside[data-story-panel]` in the page), then that panel's `dialog[data-edit]` with `[name="parent"]` focused;
//  - the panel's `section[data-subs]` holds `button[data-sub-add]` (it shows the drawn `[data-sub-form="add"]` and its `input[name="title"]`,
//    focused; Enter posts, Esc cancels) and `button[data-sub-link]` (it shows `input[data-link-filter]`, focused, over
//    the drawn `[data-link-pick="<id>"][data-updated]` rows `#id title`; Enter takes the first row the words match).
// The scripts are read inside each test: a script not built yet fails its own tests.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeEnv } = require("./helpers/panel-env");

const U0 = "2026-11-27T10:00:00.000Z";
const posts = (env) => env.fetches.filter((call) => call.method === "POST");
const key = (env, target, name) => env.dispatch(target, "keydown", { key: name });
const type = (env, el, value) => { el.focus(); el.value = value; env.dispatch(el, "input"); };
const toast = (env, pattern) => { const found = env.toasts.find((one) => pattern.test(one.text)); assert.ok(found, `a toast ${pattern}: ${env.toasts.map((one) => one.text)}`); return found; };

/** A Board with a sub-story card #28 and A's Flat main card #27; a click on #28 opens #28's panel (its Edit dialog) */
function boardPage() {
  const env = makeEnv();
  const { h } = env;
  env.window.location.pathname = "/";
  env.cards = { sub: h("a", { class: "story story-card", "data-story": "28", "data-updated": U0, href: "/story/28" }, "Alpha build"),
    main: h("a", { class: "story story-card", "data-story": "27", "data-level": "main", "data-updated": U0, href: "/story/27" }, "Alpha") };
  env.input = h("input", { name: "q" });
  env.parent = h("select", { name: "parent", "data-value": "27" });
  env.dialog = h("dialog", { "data-edit": "" }, h("form", {}, h("input", { name: "title", value: "Alpha build" }), env.parent));
  env.clicked = [];
  env.cards.sub.addEventListener("click", (event) => {
    event.preventDefault();
    env.clicked.push("28");
    env.body.append(h("div", { "data-part": "panel-28" }, h("aside", { class: "story-panel", "data-story-panel": "28", "data-updated": U0 }, env.dialog)));
  });
  env.cards.main.addEventListener("click", (event) => { event.preventDefault(); env.clicked.push("27"); });
  env.body.append(env.input, h("section", { class: "col", "data-column": "todo" }, env.cards.main), h("section", { class: "col", "data-column": "building" }, env.cards.sub));
  env.load("panel.js", "panel-edit.js", "board-keys.js");
  return env;
}
const select = (env, card) => { while (env.document.querySelector("a.story-card.selected") !== card) key(env, env.body, "j"); };

/** A main story's panel (#27) with its Sub-stories section: picks #12 Codex work and #34 Loose end */
function subsPage() {
  const env = makeEnv();
  const { h } = env;
  env.window.location.pathname = "/story/27";
  env.add = h("button", { type: "button", "data-sub-add": "" }, "Add");
  env.link = h("button", { type: "button", "data-sub-link": "" }, "Link existing");
  env.picks = [h("li", { "data-link-pick": "12", "data-updated": "2026-11-27T09:00:12.000Z" }, "#12 Codex work"), h("li", { "data-link-pick": "34", "data-updated": "2026-11-27T09:00:34.000Z" }, "#34 Loose end")];
  env.section = h("section", { class: "psec", "data-subs": "" }, h("h3", {}, "Sub-stories · 1 of 3 done"), env.add, env.link,
    h("form", { "data-sub-form": "add" }, h("input", { name: "title" })), h("form", { "data-sub-form": "link" }, h("input", { "data-link-filter": "" })),
    h("ul", { "data-link-list": "", hidden: "" }, ...env.picks));
  env.aside = h("aside", { class: "story-panel", "data-story-panel": "27", "data-level": "main", "data-updated": U0 }, env.section);
  env.body.append(h("div", { "data-part": "panel-27" }, env.aside));
  env.answer = { id: 35, stage: "todo" };
  env.reply = (call) => [200, { status: 200, updatedAt: "2026-11-27T10:00:01.000Z", ...(/\/subs$/.test(call.url) ? env.answer : { id: 34, before: { parent: null } }) }];
  env.load("panel.js", "panel-edit.js", "board-keys.js");
  return env;
}

test("p on a selected sub-story card opens its panel, then the Edit dialog with Main story focused", async () => {
  const env = boardPage();
  select(env, env.cards.sub);
  key(env, env.body, "p");
  await env.flush(10);
  assert.deepEqual(env.clicked, ["28"], "the card is opened as Enter opens it");
  assert.equal(env.dialog.open, true, "the Edit dialog opens");
  assert.equal(env.active, env.parent, "Main story is focused");
  assert.equal(posts(env).length, 0);
});

test("p on a main story's card: the one-level toast; no panel, no dialog, nothing posted", async () => {
  const env = boardPage();
  select(env, env.cards.main);
  key(env, env.body, "p");
  await env.flush(10);
  toast(env, /^#27 is a main story: a sub-story can't have its own \(one level only\)$/);
  assert.deepEqual(env.clicked, []);
  assert.equal(env.dialog.open, false);
  assert.equal(env.fetches.length, 0);
});

test("p while typing in an input or with a dialog open does nothing; once both are gone it acts", async () => {
  const env = boardPage();
  select(env, env.cards.sub);
  env.input.focus();
  key(env, env.input, "p");
  await env.flush(10);
  const other = env.h("dialog", { "data-shortcuts": "" });
  env.body.append(other);
  other.showModal();
  env.input.blur();
  key(env, env.body, "p");
  await env.flush(10);
  assert.deepEqual([env.clicked, env.dialog.open, env.toasts.length], [[], false, 0]);
  other.close();
  key(env, env.body, "p");
  await env.flush(10);
  assert.deepEqual(env.clicked, ["28"], "the same key acts once nothing is typed and no dialog is open");
});

test("Add: the input takes the focus; Enter posts { title } to the subs route and toasts `Added #<id>`", async () => {
  const env = subsPage();
  env.add.click();
  await env.flush();
  const input = env.section.querySelector('input[name="title"]');
  assert.ok(input, "Add turns into an input");
  assert.equal(env.active, input);
  type(env, input, "Alpha extra");
  key(env, input, "Enter");
  await env.flush(10);
  assert.deepEqual(posts(env).map((call) => [call.url, call.body.title]), [["/api/stories/27/subs", "Alpha extra"]]);
  assert.equal(posts(env)[0].headers["x-trickster-token"], "t");
  toast(env, /^Added #35$/);
});

test("Add on a full main story: the toast is the warning text", async () => {
  const env = subsPage();
  env.answer = { id: 36, stage: "inbox", warning: "#27: 4/4 open; queued in the Inbox" };
  env.add.click();
  await env.flush();
  const input = env.section.querySelector('input[name="title"]');
  assert.ok(input, "Add turns into an input");
  type(env, input, "One too many");
  key(env, input, "Enter");
  await env.flush(10);
  toast(env, /^#27: 4\/4 open; queued in the Inbox$/);
});

test("Add: Esc cancels; nothing posted", async () => {
  const env = subsPage();
  env.add.click();
  await env.flush();
  const input = env.section.querySelector('input[name="title"]');
  assert.ok(input, "Add turns into an input");
  type(env, input, "Never sent");
  key(env, input, "Escape");
  await env.flush(10);
  assert.equal(posts(env).length, 0);
  assert.equal(input.closest("form").hidden, true, "the form goes away");
});

test("Link existing: the filter takes the focus; Enter takes the first matching row and posts part 4's Edit { fields: { parent }, expect }", async () => {
  const env = subsPage();
  env.link.click();
  await env.flush();
  const filter = env.section.querySelector("input[data-link-filter]");
  assert.ok(filter, "Link existing shows its filter");
  assert.equal(env.active, filter);
  type(env, filter, "loose");
  key(env, filter, "Enter");
  await env.flush(10);
  assert.deepEqual(posts(env).map((call) => [call.url, call.body]), [["/api/stories/34/edit", { fields: { parent: 27 }, expect: "2026-11-27T09:00:34.000Z" }]]);
  assert.equal(toast(env, /^#34 saved$/).action?.label, "Undo");
});
