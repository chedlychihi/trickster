// Board redesign part 1 (docs/specs/board-redesign.md, story #342, Test plan part 1 "Rules", the client and the style
// sheets): every `assets/board-*.js` in a vm context (helpers/panel-env.js, plus a localStorage kept across a reload
// and a FormData). The spec names the behaviour; the DOM contract these tests rely on is the smallest that holds it:
//  - peek: a card is `a.story-card[data-story]`; open = the card has `data-peek` (or the class `peek`); Space on the
//    focused card or a held pointer (pointerdown, its timer run) opens it, Esc closes it, one card open at a time;
//  - the Inbox drawer `[data-drawer]` (hidden until `i`) holds the item `[data-inbox-item="<id>"]` and today's triage
//    forms (`form[data-triage-form][data-exit]`, the fields inbox.js draws); 2, 3 and H open the duplicate, decline and
//    snooze field, Enter in it sends POST /api/inbox/<id>/triage with the fields actions.js `triageFields` accepts;
//  - folds: a panel `[data-panel="<id>"]` has a head `button[data-fold]` whose `aria-expanded` is its state; the
//    Display menu `[data-display]` has radios `input[name="group"]` (flat, main); both survive a reload (board-keys.js
//    `read`/`save`).
// The style sheets (look.css, board.css): reduced motion stops every animation, among them the running node's pulse
// and the console caret; "reconnecting" is never red; under 1100 px the stage tabs show.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");
const { makeEnv } = require("./helpers/panel-env");

const ASSETS = path.join(ROOT, "scripts", "dashboard", "assets");
const boardScripts = () => fs.readdirSync(ASSETS).filter((name) => /^board-.*\.js$/.test(name)).sort();
const U0 = "2026-11-29T10:00:00.000Z";

/** A page with the given children; `storage`: the browser's localStorage, shared across reloads */
function page(build, storage = new Map()) {
  const env = makeEnv();
  env.window.localStorage = { getItem: (key) => (storage.has(key) ? storage.get(key) : null), setItem: (key, value) => storage.set(key, String(value)), removeItem: (key) => storage.delete(key) };
  env.window.FormData = class { constructor(form) { return form.querySelectorAll("input, textarea, select").filter((one) => one.name).map((one) => [one.name, one.value]); } };
  env.body.append(...build(env.h));
  env.load(...boardScripts());
  env.storage = storage;
  env.key = (key, target = env.document.activeElement) => env.dispatch(target, "keydown", { key });
  return env;
}
const peeked = (card) => card.hasAttribute("data-peek") || card.classList.contains("peek");
const cards = (h) => [h("section", { "data-col": "todo", "data-column": "todo" },
  h("a", { class: "story story-card", "data-story": "4", "data-updated": U0, href: "/story/4" }, "Cart total"),
  h("a", { class: "story story-card", "data-story": "5", "data-updated": U0, href: "/story/5" }, "Pay form"))];

test("peek: Space on the focused card opens it in place; Esc closes it", () => {
  const env = page(cards);
  const card = env.document.querySelector('[data-story="4"]');
  card.focus();
  env.key(" ");
  assert.ok(peeked(card), "Space opens the peek");
  env.key("Escape");
  assert.ok(!peeked(card), "Esc closes it");
});

test("peek: opening a card draws its pictures from their data-src, once", () => {
  const env = page((h) => [h("a", { class: "story story-card", "data-story": "6", href: "/story/6" }, "Search box",
    h("span", { class: "peek-body", "data-peek-body": "" }, h("span", { class: "peek-shot", "data-src": "/api/pictures/after.png", "data-alt": "After" })))]);
  const card = env.document.querySelector('[data-story="6"]');
  card.focus(); env.key(" "); env.key("Escape"); env.key(" ");
  const imgs = card.querySelectorAll("img");
  assert.deepEqual(imgs.map((one) => [one.getAttribute("src"), one.getAttribute("alt"), one.getAttribute("loading")]), [["/api/pictures/after.png", "After", "lazy"]]);
});

test("peek: a #peek-<id> link opens that card's peek at load", () => {
  const env = makeEnv();
  env.window.location.hash = "#peek-5";
  env.body.append(...cards(env.h));
  env.load(...boardScripts());
  assert.ok(peeked(env.document.querySelector('[data-story="5"]')));
  assert.ok(!peeked(env.document.querySelector('[data-story="4"]')));
});

test("peek: Look OK posts the verdict to /api/story/<id>/look; Needs changes sends the typed note", async () => {
  const env = page((h) => [h("a", { class: "story story-card", "data-story": "8", href: "/story/8" }, "Admin review",
    h("span", { "data-peek-body": "" }, h("button", { type: "button", "data-look": "ok", "data-story-id": "8" }, "Look OK"), h("button", { type: "button", "data-look": "changes", "data-story-id": "8" }, "Needs changes")))]);
  env.window.prompt = () => "Close the gap";
  env.document.querySelector('[data-look="ok"]').click();
  env.document.querySelector('[data-look="changes"]').click();
  await env.flush();
  assert.deepEqual(env.fetches.filter((call) => call.url === "/api/story/8/look").map((call) => call.body), [{ verdict: "ok" }, { verdict: "changes", text: "Close the gap" }]);
});

test("peek: one card at a time; a second Space moves the peek", () => {
  const env = page(cards);
  const [first, second] = ["4", "5"].map((id) => env.document.querySelector(`[data-story="${id}"]`));
  first.focus(); env.key(" ");
  second.focus(); env.key(" ");
  assert.deepEqual([peeked(first), peeked(second)], [false, true]);
});

test("peek: a click held on a card opens it once its timer runs", () => {
  const env = page(cards);
  const card = env.document.querySelector('[data-story="5"]');
  env.dispatch(card, "pointerdown", { button: 0 });
  for (const timer of env.timers.filter((one) => one.ms > 50)) timer.fn();
  assert.ok(peeked(card), "held: open");
  env.key("Escape", env.body);
  assert.ok(!peeked(card));
});

/** The drawer with Inbox item 24 and today's four triage forms (the fields inbox.js draws) */
const drawer = (h) => {
  const form = (exit, ...fields) => h("form", { "data-triage-form": "24", "data-exit": exit, "data-expect": U0, hidden: "" }, ...fields, h("button", { class: "primary" }, "Send"));
  return [h("aside", { "data-drawer": "", hidden: "" }, h("div", { "data-inbox-item": "24", "data-updated": U0 }, "Fresh idea one",
    h("button", { "data-triage": "accept", class: "primary" }, "Accept"),
    form("accept", h("select", { name: "main" }), h("input", { name: "story", type: "number" })),
    form("duplicate", h("input", { name: "to", type: "number" })),
    form("decline", h("input", { name: "reason" })),
    form("snooze", h("input", { name: "until", type: "date" }), h("input", { name: "on", type: "number" }))))];
};
const shown = (el) => el.open || (el.hidden !== undefined ? el.hidden === false : !el.hasAttribute("hidden"));

for (const [key, exit, field, value] of [["2", "duplicate", "to", "4"], ["3", "decline", "reason", "Not needed"], ["h", "snooze", "until", "2099-01-01"]]) {
  test(`drawer: i opens it; ${key} opens the ${exit} field and Enter sends the fields actions.js needs`, async () => {
    const env = page(drawer);
    env.reply = () => [200, { status: 200, id: 24, exit }];
    env.key("i", env.body);
    assert.ok(shown(env.document.querySelector("[data-drawer]")), "i opens the drawer");
    env.key(key, env.body);
    const form = env.document.querySelector(`form[data-exit="${exit}"]`);
    assert.ok(shown(form), `${key} opens the ${exit} field`);
    const input = form.querySelector(`[name="${field}"]`);
    assert.equal(env.document.activeElement, input, "the field has the focus");
    input.value = value;
    env.dispatch(input, "keydown", { key: "Enter" });
    await env.flush();
    const sent = env.fetches.find((call) => call.url === "/api/inbox/24/triage");
    assert.ok(sent, "Enter sends it");
    assert.equal(sent.body.exit, exit);
    const { triageFields } = require(path.join(ROOT, "scripts", "dashboard", "actions.js"));
    assert.equal(triageFields(sent.body).error, undefined, JSON.stringify(sent.body));
  });
}

const panels = (h) => [h("section", { "data-panel": "agents" }, h("button", { "data-fold": "", "aria-expanded": "true" }, "Agents and last runs")),
  h("div", { "data-display": "" }, h("input", { type: "radio", name: "group", value: "flat", checked: "" }), h("input", { type: "radio", name: "group", value: "main" }))];

test("folds and the Display choice survive a reload", () => {
  const before = page(panels);
  before.document.querySelector("[data-fold]").click();
  assert.equal(before.document.querySelector("[data-fold]").getAttribute("aria-expanded"), "false", "a click folds the panel");
  const [flat, main] = before.document.querySelectorAll('input[name="group"]');
  flat.checked = false; main.checked = true;
  before.dispatch(main, "change");
  const after = page(panels, before.storage);
  assert.equal(after.document.querySelector("[data-fold]").getAttribute("aria-expanded"), "false", "the fold is back");
  assert.equal(after.document.querySelector('input[name="group"][value="main"]').checked, true, "By main story is back");
});

const doneSegs = (h) => [h("section", { "data-panel": "done" }, h("div", { "data-done-segs": "" },
  h("button", { "data-done-seg": "all", "aria-pressed": "true" }, "All 9"), h("button", { "data-done-seg": "pr", "aria-pressed": "false" }, "With PR 6"), h("button", { "data-done-seg": "closed", "aria-pressed": "false" }, "Closed without PR 3")))];

test("Done segments: a click picks the panel's view (all, pr, closed) and presses that segment alone", () => {
  const env = page(doneSegs);
  const panel = env.document.querySelector('[data-panel="done"]');
  const pressed = () => env.document.querySelectorAll("[data-done-seg]").filter((one) => one.getAttribute("aria-pressed") === "true").map((one) => one.dataset.doneSeg);
  env.document.querySelector('[data-done-seg="closed"]').click();
  assert.equal(panel.dataset.doneShow, "closed");
  assert.deepEqual(pressed(), ["closed"]);
  env.document.querySelector('[data-done-seg="pr"]').click();
  assert.equal(panel.dataset.doneShow, "pr");
  assert.deepEqual(pressed(), ["pr"]);
});

// ---------- The style sheets

const css = () => ["look.css", "board.css"].map((name) => fs.readFileSync(path.join(ASSETS, name), "utf8")).join("\n");
/** The bodies of the @media blocks whose condition matches */
function media(sheet, condition) {
  const found = [];
  for (const hit of sheet.matchAll(/@media\s*([^{]*)\{/g)) {
    if (!condition.test(hit[1])) continue;
    let depth = 1, at = hit.index + hit[0].length;
    for (; at < sheet.length && depth; at += 1) depth += sheet[at] === "{" ? 1 : sheet[at] === "}" ? -1 : 0;
    found.push(sheet.slice(hit.index + hit[0].length, at - 1));
  }
  return found;
}
const rules = (sheet) => [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({ selector: selector.trim(), body }));

test("reduced motion: the running node's pulse and the console caret animate, and stop under prefers-reduced-motion", () => {
  const sheet = css();
  const reduced = media(sheet, /prefers-reduced-motion:\s*reduce/).join("\n");
  const outside = rules(sheet.replace(/@media[^{]*prefers-reduced-motion[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, ""));
  const animated = outside.filter((rule) => /animation(-name)?\s*:\s*(?!none)/.test(rule.body)).map((rule) => rule.selector);
  assert.ok(animated.some((one) => /caret/.test(one)), `the caret animates: ${animated}`);
  assert.ok(animated.some((one) => /data-node|node/.test(one)), `the running node pulses: ${animated}`);
  const stopped = rules(reduced).filter((rule) => /animation\s*:\s*none/.test(rule.body)).map((rule) => rule.selector).join(",");
  for (const selector of animated) assert.ok(stopped.includes("*") || selector.split(",").every((one) => stopped.includes(one.trim())), `stopped under reduced motion: ${selector}`);
});

test("reconnecting is muted text, never red", () => {
  const off = rules(css()).filter((rule) => /data-state=("|')?off|\.reconnect|data-reconnect/.test(rule.selector));
  assert.ok(off.length, "the reconnecting state has its rule");
  for (const rule of off) assert.doesNotMatch(rule.body, /--red/, rule.selector);
});

test("under 1100 px the stage tabs show", () => {
  const narrow = media(css(), /max-width:\s*(1099|1100)px/).join("\n");
  assert.match(narrow, /stage-tab/);
});
