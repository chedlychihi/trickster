// Board part 2: the remembered Display choice (docs/specs/board-redesign-part2.md "Group by main"): every `assets/board-*.js` in a
// vm context (helpers/panel-env.js) with a localStorage kept across a reload. The page is the Board (`/`); a navigation is any
// set of location.search or location.href, or a call of location.assign or location.replace. A Board opened without `group`
// while "main" is stored goes to `?group=main`; "flat" stored, or a `group` already in the URL, changes nothing.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");
const { makeEnv } = require("./helpers/panel-env");

const ASSETS = path.join(ROOT, "scripts", "dashboard", "assets");
const boardScripts = () => fs.readdirSync(ASSETS).filter((name) => /^board-.*\.js$/.test(name)).sort();

/** The Board page with the stored Display choice and the URL's search; → the navigations the scripts made */
function open(stored, search = "") {
  const env = makeEnv();
  const storage = new Map(stored ? [["trickster:display", JSON.stringify(stored)]] : []);
  env.window.localStorage = { getItem: (key) => (storage.has(key) ? storage.get(key) : null), setItem: (key, value) => storage.set(key, String(value)), removeItem: (key) => storage.delete(key) };
  const went = [], location = env.window.location;
  location.pathname = "/";
  let query = search;
  Object.defineProperty(location, "search", { get: () => query, set: (value) => { query = value; went.push(String(value)); } });
  Object.defineProperty(location, "href", { get: () => `http://127.0.0.1:4545/${query}`, set: (value) => went.push(String(value)) });
  location.assign = (url) => went.push(String(url));
  location.replace = (url) => went.push(String(url));
  const { h } = env;
  env.body.append(h("div", { "data-display": "" }, h("input", { type: "radio", name: "group", value: "flat", checked: "" }), h("input", { type: "radio", name: "group", value: "main" })));
  env.load(...boardScripts());
  return went;
}

test("remembered Display: a Board opened without group while 'main' is stored goes to ?group=main", () => {
  const went = open("main");
  assert.ok(went.some((url) => /group=main/.test(url)), `navigated: ${JSON.stringify(went)}`);
});

test("remembered Display: a Board already at ?group=main does not navigate again", () => {
  assert.deepEqual(open("main", "?group=main"), []);
});

test("remembered Display: 'flat' stored, or nothing stored, stays on the Flat Board", () => {
  assert.deepEqual(open("flat"), []);
  assert.deepEqual(open(null), []);
});
