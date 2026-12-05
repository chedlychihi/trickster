// #406 part 6 (docs/specs/dashboard-components.md, Test plan, Part 10 journey line "the In flight fold state survives a swap (row 3,
// part 6's test, in this file)"; keep-list row 3): assets/board-keys.js in a vm context (helpers/panel-env.js, as in dashboard-part2/3 client
// tests), with the localStorage a browser keeps. The DOM contract the test relies on, the smallest that holds it: the In flight fold is
// `details[data-ui="fold"][data-inflight]` inside the swapped part `[data-part="inflight"]`; the user's fold is a `toggle` event on it
// after `open` changes; a live swap replaces the part's children by the server's markup and calls `window.trickster.boardSwapped(id)`.
// The Part 10 dialog journeys (Esc, Ctrl Enter, dirty fields, Stop's confirm) are part 10's, not written here.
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
