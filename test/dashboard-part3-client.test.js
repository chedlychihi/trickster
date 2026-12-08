// Dashboard part 3 (docs/specs/dashboard-part3.md, "Keys" and the Test plan's Client line): assets/board-keys.js and
// assets/live.js in a vm context with a fake document. The contract the scripts are held to (the spec names the
// behaviour, not the DOM calls; these are the smallest the tests rely on):
//  - keys: one `keydown` listener on the document; a card is `a.story-card[data-story]` and the selected one gets the class
//    `selected`; its column is `card.closest("[data-column]").dataset.column`; the column order is that of `[data-board-cols] [data-column]`;
//    Enter clicks the selected card (or sets location.href to /story/<id>); `a` clicks the `[data-answer]` button of the
//    card's `[data-need="<id>"]` row; `?` calls showModal() on `dialog[data-shortcuts]`; 1-5 navigate with location.href or
//    location.assign to /, /todo, /codex, /checks, /runs; nothing acts while a control has focus or a dialog is open.
//  - live.js: `/api/part/<id>` gets the page's `location.search` appended; after a swap of the part `head`, document.title
//    is `(n) Board · trickster` from the head's `data-needs-n` (no `(0)`).
// Not tested here for want of a named contract: the changed dot (the `trickster:opened` format) and the lane folding
// kept after a `lanes` swap (the `trickster:lanes` format and the swap hook).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { ROOT } = require("./helpers/project");
const { makeEnv } = require("./helpers/live-env");

const asset = (name) => fs.readFileSync(path.join(ROOT, "scripts", "dashboard", "assets", name), "utf8");

// ---------- live.js

const started = async (setup) => {
  const env = makeEnv();
  env.parts[0].dataset.part = "lanes";
  setup?.(env);
  env.load();
  env.es[0].open();
  env.es[0].emit("hello", { version: "v1", boot: "b1" });
  await env.flush();
  return env;
};

test("live.js: every part fetch carries the page's location.search", async () => {
  const env = await started((one) => { one.window.location.search = "?who=mine&main=2"; });
  env.es[0].emit("changed", { parts: ["lanes", "head"], version: "v2" });
  await env.flush();
  assert.deepEqual(env.fetchedParts().sort(), ["head?who=mine&main=2", "lanes?who=mine&main=2"]);
  const plain = await started();
  plain.es[0].emit("changed", { parts: ["lanes"], version: "v2" });
  await plain.flush();
  assert.deepEqual(plain.fetchedParts(), ["lanes"], "no query, no suffix");
});

test("live.js: a head swap sets the tab title from data-needs-n; zero leaves no (0)", async () => {
  const env = await started();
  const head = env.parts[2];
  Object.defineProperty(head, "outerHTML", { set(html) { this.outerWrites.push(html); this.dataset.needsN = /data-needs-n="(\d+)"/.exec(html)?.[1]; } });
  const reply = (n) => async () => ({ ok: true, status: 200, text: async () => `<div data-part="head" data-needs-n="${n}">x</div>`, json: async () => ({}) });
  env.reply["/api/part/head"] = reply(3);
  env.es[0].emit("changed", { parts: ["head"], version: "v2" });
  await env.flush();
  assert.equal(env.document.title, "(3) Board · trickster");
  env.reply["/api/part/head"] = reply(0);
  env.es[0].emit("changed", { parts: ["head"], version: "v3" });
  await env.flush();
  assert.equal(env.document.title, "Board · trickster");
});

// ---------- board-keys.js

function board({ column = ["todo", "todo", "spec", "building"], typing = false, dialog = false } = {}) {
  const log = { clicked: [], urls: [], modals: 0, answers: [] };
  const mark = () => { const set = new Set(); return { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c), toggle: (c, on) => (on ?? !set.has(c) ? set.add(c) : set.delete(c)) }; };
  const cards = [4, 11, 5, 6].map((id, index) => {
    const cell = { dataset: { column: column[index] } };
    return { tagName: "A", dataset: { story: String(id) }, classList: mark(), closest: (selector) => (/data-column/.test(selector) ? cell : null), scrollIntoView() {}, focus() {}, click() { log.clicked.push(id); } };
  });
  const heads = ["todo", "spec", "tests", "building", "checks", "look", "merge"].map((id) => ({ dataset: { column: id } }));
  const row = (id) => ({ querySelector: (selector) => (/data-answer/.test(selector) ? { click: () => log.answers.push(id), dataset: { answer: "" } } : null) });
  const sheet = { showModal: () => { log.modals += 1; }, close() {} };
  const listeners = {};
  const state = { active: null, dialog };
  const document = {
    body: { dataset: {}, tagName: "BODY" }, title: "Board", addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); }, removeEventListener() {},
    querySelectorAll: (selector) => (/story-card/.test(selector) ? cards : /data-board-cols/.test(selector) ? heads : []),
    querySelector: (selector) => (/dialog\[open\]/.test(selector) ? (state.dialog ? sheet : null) : /data-shortcuts/.test(selector) ? sheet : /data-need=/.test(selector) ? row(/data-need="?(\d+)/.exec(selector)[1]) : null),
    getElementById: () => null, createElement: () => ({ dataset: {}, classList: mark(), append() {}, setAttribute() {} }),
  };
  Object.defineProperty(document, "activeElement", { get: () => state.active });
  const location = { pathname: "/", search: "", set href(url) { log.urls.push(url); }, get href() { return "http://127.0.0.1/"; }, assign: (url) => log.urls.push(url), reload() {} };
  const window = { document, location, trickster: { toast() {} }, localStorage: { getItem: () => null, setItem() {} }, setTimeout, clearTimeout, console };
  window.window = window;
  vm.runInContext(asset("board-keys.js"), vm.createContext(Object.assign(window, { globalThis: window })), { filename: "board-keys.js" });
  const press = (key, extra = {}) => { for (const fn of listeners.keydown || []) fn({ key, target: state.active || document.body, ctrlKey: false, metaKey: false, altKey: false, preventDefault() {}, ...extra }); };
  if (typing) state.active = { tagName: "TEXTAREA" };
  const selected = () => cards.filter((card) => card.classList.contains("selected")).map((card) => Number(card.dataset.story));
  return { press, selected, log, state, cards };
}

test("board-keys.js: j and k move the selection through the cards in page order, h and l across columns", () => {
  const b = board();
  b.press("j");
  assert.deepEqual(b.selected(), [4], "the first j selects the first card");
  b.press("j"); b.press("j"); b.press("j");
  assert.deepEqual(b.selected(), [6], "across the columns, in document order");
  b.press("j");
  assert.deepEqual(b.selected(), [6], "no wrapping past the last");
  b.press("k");
  assert.deepEqual(b.selected(), [5]);
  const c = board();
  c.press("j");
  c.press("l");
  assert.deepEqual(c.selected(), [5], "the next column that has a card");
  c.press("h");
  assert.equal(c.cards.find((card) => card.classList.contains("selected")).closest("[data-column]").dataset.column, "todo");
});

test("board-keys.js: Enter opens the selected card; a opens the Answer box of its Needs-you row; ? opens the shortcuts sheet", () => {
  const b = board();
  b.press("Enter");
  assert.deepEqual([b.log.clicked, b.log.urls], [[], []], "nothing selected, nothing opened");
  b.press("j"); b.press("j");
  b.press("Enter");
  assert.ok(b.log.clicked.includes(11) || b.log.urls.includes("/story/11"), "opens #11");
  b.press("a");
  assert.deepEqual(b.log.answers, ["11"]);
  b.press("?");
  assert.equal(b.log.modals, 1);
});

test("board-keys.js: 1-5 go to the sidebar's pages in order", () => {
  const b = board();
  for (const key of ["1", "2", "3", "4", "5"]) b.press(key);
  assert.deepEqual(b.log.urls, ["/", "/todo", "/codex", "/checks", "/runs"]);
});

test("board-keys.js: no key acts while typing or with a dialog open, or with Ctrl held", () => {
  const typing = board({ typing: true });
  for (const key of ["j", "a", "?", "1", "Enter"]) typing.press(key);
  assert.deepEqual([typing.selected(), typing.log.urls, typing.log.modals, typing.log.answers], [[], [], 0, []]);
  const open = board({ dialog: true });
  for (const key of ["j", "?", "2"]) open.press(key);
  assert.deepEqual([open.selected(), open.log.urls, open.log.modals], [[], [], 0]);
  const held = board();
  held.press("j", { ctrlKey: true });
  held.press("1", { ctrlKey: true });
  assert.deepEqual([held.selected(), held.log.urls], [[], []]);
});
