// #406 part 6 (docs/specs/dashboard-components.md, Test plan, Part 10 journey line "the In flight fold state survives a swap (row 3,
// part 6's test, in this file)"; keep-list row 3): assets/board-keys.js in a vm context (helpers/panel-env.js, as in dashboard-part2/3 client
// tests), with the localStorage a browser keeps. The DOM contract the test relies on, the smallest that holds it: the In flight fold is
// `details[data-ui="fold"][data-inflight]` inside the swapped part `[data-part="inflight"]`; the user's fold is a `toggle` event on it
// after `open` changes; a live swap replaces the part's children by the server's markup and calls `window.trickster.boardSwapped(id)`.
// Part 10's journey (at the end): the same vm browser over a served page (port 0): dialogs, Ctrl Enter, typed text, Stop's confirm.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeEnv } = require("./helpers/panel-env");

/** A page with the In flight part; `swap(open)` redraws the part as the server does (the fold drawn open) */
function inflightPage() {
  const env = makeEnv();
  const storage = new Map();
  env.window.localStorage = { getItem: (key) => (storage.has(key) ? storage.get(key) : null), setItem: (key, value) => storage.set(key, String(value)), removeItem: (key) => storage.delete(key) };
  const drawn = () => Object.assign(env.h("details", { "data-ui": "fold", "data-inflight": "" }, env.h("summary", {}, "In flight")), { open: true });
  const part = env.h("div", { "data-part": "inflight" }, drawn());
  env.body.append(part);
  env.load("board-keys.js");
  return {
    env,
    fold: () => part.querySelector("[data-inflight]"),
    swap() { part.children = []; part.append(drawn()); env.window.trickster.boardSwapped("inflight"); },
    set(open) { const one = part.querySelector("[data-inflight]"); one.open = open; env.dispatch(one, "toggle"); },
  };
}

test("a live swap keeps the In flight fold the way the user left it (shut)", () => {
  const page = inflightPage();
  page.set(false);
  page.swap();
  assert.equal(page.fold().open, false, "the swapped-in fold is shut again");
  page.swap();
  assert.equal(page.fold().open, false, "and after a second swap");
});

test("a live swap keeps the In flight fold the user shut and opened again (open), and leaves an untouched fold as drawn", () => {
  const touched = inflightPage();
  touched.set(false);
  touched.set(true);
  touched.swap();
  assert.equal(touched.fold().open, true, "shut, then opened: open after the swap");
  const untouched = inflightPage();
  untouched.swap();
  assert.equal(untouched.fold().open, true, "never touched: as the server drew it");
});

// ---------- #406 part 10: the dialogs and inline forms of a served page, in the vm browser
const panel4 = require("./helpers/panel4");

const VOID = new Set(["input", "img", "br", "meta", "link", "hr", "source"]);
const TEXT = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
const plain = (value) => value.replace(/&(amp|lt|gt|quot|#39);/g, (hit) => TEXT[hit]);
/** Server markup as the vm browser's elements, under `parent`; scripts and drawings are left out */
function parse(env, markup, parent) {
  const stack = [parent];
  const body = markup.replace(/<!doctype[^>]*>|<(script|style|svg)\b[\s\S]*?<\/\1>/g, "");
  for (const [, close, tag, rest, text] of body.matchAll(/<(\/?)([a-z][\w-]*)((?:"[^"]*"|[^">])*)>|([^<]+)/g)) {
    const at = stack.at(-1);
    if (text !== undefined) { if (text.trim()) at.append(plain(text)); continue; }
    if (close) { if (stack.length > 1) stack.pop(); continue; }
    const attrs = Object.fromEntries([...rest.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(([, name, value]) => [name, plain(value ?? "")]));
    const el = env.h(tag, attrs);
    el.hidden = "hidden" in attrs;
    if (tag === "option") el.defaultSelected = "selected" in attrs;
    at.append(el);
    if (!VOID.has(tag)) stack.push(el);
  }
  // a textarea's and a select's value comes from their content
  for (const area of parent.querySelectorAll("textarea")) area.value = area.defaultValue = area.textContent;
  for (const select of parent.querySelectorAll("select")) {
    const options = select.querySelectorAll("option");
    select.value = select.defaultValue = (options.find((one) => one.defaultSelected) || options[0])?.attrs.value ?? "";
  }
}

/** A served page (default the story panel's) in the vm browser with the page scripts loaded; env.parts: the live swap's fetches */
async function boardWith(t, route = `/story/${panel4.PANEL}`) {
  const where = panel4.panel4(t);
  const dashboard = await panel4.serve(t, where.main);
  const page = (await panel4.ask(dashboard, route)).body;
  const env = makeEnv();
  parse(env, /<body\b[^>]*>([\s\S]*)<\/body>/.exec(page)?.[1] ?? page, env.body);
  const main = env.body.querySelector("main"), panel = env.body.querySelector('[data-part^="panel-"]');
  if (panel && main?.contains(panel)) env.body.append(panel); // client.js hangs an opened panel on <body>
  env.reply = () => [200, { status: 200, id: panel4.PANEL, updatedAt: "2026-11-26T10:00:00.000Z", step: 6, was: null, from: "building", item: { id: 1 } }];
  if (env.body.querySelector("[data-palette]")) env.load("live.js", "client.js");
  env.load("board-actions.js", "panel.js", "panel-edit.js");
  env.window.trickster.toast = () => {}; // live.js draws toasts; this browser has no toast host to fill
  env.window.FormData = class { constructor(form) { return form.querySelectorAll("input, textarea, select").map((one) => [one.name, one.value]); } };
  env.posts = () => env.fetches.filter((call) => call.method === "POST");
  env.parts = () => env.fetches.filter((call) => call.url.startsWith("/api/part/"));
  return env;
}
const ctrlEnter = (env, el) => env.dispatch(el, "keydown", { key: "Enter", ctrlKey: true });
const typeIn = (env, el, value) => { assert.ok(el, "the field is drawn"); el.focus(); el.value = value; env.dispatch(el, "input"); };
const SLOW = { timeout: 60000 };

test("each dialog's close button closes it, and Esc with one open leaves the story panel to the dialog", SLOW, async (t) => {
  const env = await boardWith(t);
  for (const selector of ["[data-idea]", "[data-shortcuts]", "[data-edit]", "[data-picture-dialog]"]) {
    const dialog = env.body.querySelector(selector);
    assert.equal(dialog?.getAttribute("role"), "dialog", selector);
    dialog.showModal();
    const escape = env.dispatch(dialog, "keydown", { key: "Escape" });
    assert.equal(escape.defaultPrevented, false, `${selector}: the browser's own Esc closes it and returns focus`);
    assert.ok(env.body.querySelector("[data-story-panel]"), `${selector}: the panel stays`);
    dialog.querySelector("[data-dialog-close]").click();
    assert.equal(dialog.open, false, selector);
  }
  assert.equal(env.posts().length, 0, "closing writes nothing");
});

test("the picture dialog steps through the story's pictures with Previous and Next", SLOW, async (t) => {
  const env = await boardWith(t);
  const [first, second] = env.body.querySelectorAll("[data-picture-open]");
  const dialog = env.body.querySelector("[data-picture-dialog]"), title = () => dialog.querySelector("[data-picture-title]").textContent;
  first.click();
  assert.equal(title(), "#27 · picture 1 of 2");
  dialog.querySelector("[data-picture-next]").click();
  assert.equal(title(), "#27 · picture 2 of 2");
  assert.equal(dialog.querySelector("img").getAttribute("src"), second.dataset.pictureOpen);
  dialog.querySelector("[data-picture-next]").click();
  assert.equal(title(), "#27 · picture 1 of 2");
  dialog.querySelector("[data-picture-prev]").click();
  assert.equal(title(), "#27 · picture 2 of 2");
});

test("Ctrl Enter submits the note, step, stage move and answer forms", SLOW, async (t) => {
  const env = await boardWith(t);
  const send = async (selector, value) => {
    const field = env.body.querySelector(selector);
    assert.ok(field?.closest('[data-ui="form"]'), `${selector} is in an inline form`);
    if (value === undefined) field.focus(); else typeIn(env, field, value);
    ctrlEnter(env, field);
    await env.flush(10);
  };
  await send("[data-note] textarea", "Mind the colours");
  await send("[data-steps] [name=text]", "One more step");
  await send("[data-stage-form] select");
  await send("[data-asking] textarea", "Blue");
  assert.deepEqual(env.posts().map((call) => call.url.replace("/api/stories/27/", "")), ["note", "steps", "stage", "answer"]);
});

test("Ctrl Enter submits the Decline form and the triage still moves the story", SLOW, async (t) => {
  const env = await boardWith(t, "/api/part/inbox");
  const form = env.body.querySelector('[data-triage-form][data-exit="decline"]');
  env.body.querySelector('[data-triage="decline"]').click();
  assert.equal(form.hidden, false);
  typeIn(env, form.querySelector('[name="reason"]'), "Not needed");
  ctrlEnter(env, form.querySelector('[name="reason"]'));
  await env.flush(10);
  assert.deepEqual(env.posts().map((call) => [call.url, call.body.exit, call.body.reason]), [[`/api/inbox/${form.dataset.triageForm}/triage`, "decline", "Not needed"]]);
});

test("a main story's Link existing closes on Cancel and its Add sends with Ctrl Enter", SLOW, async (t) => {
  const env = await boardWith(t, "/story/2");
  const add = env.body.querySelector('[data-sub-form="add"]'), link = env.body.querySelector('[data-sub-form="link"]');
  assert.deepEqual([add?.hidden, link?.hidden], [true, true]);
  env.body.querySelector("[data-sub-link]").click();
  assert.equal(link.hidden, false);
  link.querySelector("[data-inline-cancel]").click();
  assert.equal(link.hidden, true);
  assert.ok(env.body.querySelector("[data-link-list]").hasAttribute("hidden"), "the picks go with their filter");
  env.body.querySelector("[data-sub-add]").click();
  typeIn(env, add.querySelector('input[name="title"]'), "A new part");
  ctrlEnter(env, add.querySelector('input[name="title"]'));
  await env.flush(10);
  assert.deepEqual(env.posts().map((call) => [call.url, call.body.title]), [["/api/stories/2/subs", "A new part"]]);
});

test("Stop's confirm is an inline form: Keep running closes it, Ctrl Enter sends nothing, Stop it stops", SLOW, async (t) => {
  const env = await boardWith(t, "/");
  const row = env.body.querySelector("[data-check-running] [data-stop]").closest("[data-check-running]"), box = row.querySelector("[data-stop-box]");
  assert.equal(box.getAttribute("data-ui"), "form");
  row.querySelector("[data-stop]").click();
  assert.equal(box.hidden, false);
  ctrlEnter(env, box.querySelector("[data-stop-send]"));
  box.querySelector("[data-stop-cancel]").click();
  assert.equal(box.hidden, true);
  await env.flush(10);
  assert.equal(env.posts().length, 0);
  row.querySelector("[data-stop]").click();
  box.querySelector("[data-stop-send]").click();
  await env.flush(10);
  assert.match(env.posts()[0].url, /^\/api\/checks\/[^/]+\/stop$/);
});

test("a live swap waits while a panel form holds typed text, and runs once the text is saved", SLOW, async (t) => {
  const env = await boardWith(t);
  const note = env.body.querySelector("[data-note] textarea");
  typeIn(env, note, "Typed, not saved yet");
  note.blur();
  env.window.trickster.refresh();
  await env.flush(10);
  assert.deepEqual(env.parts().filter((call) => call.url.includes("panel-27")), [], "the panel is not redrawn over the text");
  ctrlEnter(env, note);
  await env.flush(20);
  assert.equal(env.posts().length, 1);
  assert.ok(env.parts().some((call) => call.url.includes("panel-27")), "saved text no longer holds the swap");
});

for (const [way, pick] of [["Ctrl Enter", (env, input) => ctrlEnter(env, input)], ["a click on a pick", (env, input, row) => row.querySelector("button").click()]]) {
  test(`linking an existing story by ${way} closes the link form, so the live swap runs`, SLOW, async (t) => {
    const env = await boardWith(t, "/story/2");
    const link = env.body.querySelector('[data-sub-form="link"]'), input = link.querySelector("input"), row = env.body.querySelector("[data-link-pick]");
    env.body.querySelector("[data-sub-link]").click();
    typeIn(env, input, row.dataset.linkPick);
    pick(env, input, row);
    input.blur();
    await env.flush(20);
    assert.equal(env.posts().length, 1, "the story is linked");
    assert.equal(link.hidden, true);
    assert.ok(env.body.querySelector("[data-link-list]").hasAttribute("hidden"), "the picks go with their filter");
    assert.ok(env.parts().some((call) => call.url.includes("panel-2")), "no typed filter is left to hold the swap");
  });
}
