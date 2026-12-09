// #680: the Board has no By main story view, so a Display choice kept from before navigates nowhere. Every
// `assets/board-*.js` runs in a vm context (helpers/panel-env.js); a navigation is any set of location.search or
// location.href, or a call of location.assign or location.replace.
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
  env.load(...boardScripts());
  return went;
}

test("a stored By main story choice no longer navigates", { timeout: 120000 }, () => {
  assert.deepEqual(open("main"), []);
});
