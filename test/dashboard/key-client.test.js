// The dashboard's key in the browser (docs/specs/dashboard-key.md, Spec values 2 and 4; story #900): assets/key.js is the one
// place that holds the key (localStorage "trickster-key"); assets/panel.js posts with it. A vm browser (helpers/panel-env.js:
// its localStorage is env.storage, the address bar's rewrites are env.replaced). Contracts the tests fix where the spec leaves
// the shape open: the link's code is read from location.hash (#code=<code>) and sent as POST /api/key { code }, the answer is
// { key }; a refused key is a 403 with code "key"; key.js loads before the other page scripts (the helper loads it first).
// The scripts are read inside each test: a script not built yet fails its own tests.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeEnv } = require("../helpers/panel-env");

const LOOK = /This browser can only look\. To make changes, run: trickster dashboard --link/;
const STALE = /This link was used or is too old\. Run: trickster dashboard --link/;
const U0 = "2026-12-12T10:00:00.000Z";
const posts = (env) => env.fetches.filter((call) => call.method === "POST");
const said = (env, pattern) => env.toasts.some((one) => pattern.test(one.text)) || pattern.test(env.body.textContent);

/** A story panel with one step to tick and the add box; `stored`: what the browser keeps under trickster-key (none: a browser never given the link) */
function page({ stored = null, hash = "", reply = null } = {}) {
  const env = makeEnv();
  const { h } = env;
  if (stored === null) env.storage.delete("trickster-key"); else env.storage.set("trickster-key", stored);
  env.window.location.hash = hash;
  env.window.location.pathname = "/story/27";
  env.window.location.search = "?tab=1";
  env.reply = reply || (() => [200, { status: 200, updatedAt: U0 }]);
  env.box = h("input", { type: "checkbox", "data-step-tick": "" });
  env.add = h("input", { name: "text" });
  env.body.append(h("div", { "data-part": "panel-27" }, h("aside", { class: "story-panel", "data-story-panel": "27", "data-updated": U0 },
    h("section", { "data-steps": "" }, h("label", { class: "step-row", "data-step": "5" }, env.box),
      h("form", {}, h("select", { name: "type", value: "task" }), h("select", { name: "serves", value: "" }), env.add, h("button", {}, "Add"))))));
  return env;
}
const tick = (env) => { env.box.checked = true; env.dispatch(env.box, "click"); env.dispatch(env.box, "input"); env.dispatch(env.box, "change"); };

test("a link's code is swapped for the key, kept in localStorage, and the address bar is cleaned", { timeout: 30000 }, async () => {
  const env = page({ hash: "#code=abc123", reply: (call) => (call.url === "/api/key" ? [200, { key: "the-key" }] : [200, {}]) });
  env.load("key.js");
  await env.flush();
  const sent = posts(env);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, "/api/key");
  assert.deepEqual(sent[0].body, { code: "abc123" });
  assert.equal(env.storage.get("trickster-key"), "the-key");
  assert.ok(env.replaced.length >= 1 && env.replaced.every((url) => !url.includes("code")), `the address no longer holds the code: ${env.replaced}`);
  assert.equal(env.replaced.at(-1), "/story/27?tab=1", "path and query stay");
});

test("a used or old code is refused: the page says so and names the command, no key is kept", { timeout: 30000 }, async () => {
  const env = page({ hash: "#code=old", reply: () => [403, { error: "refused" }] });
  env.load("key.js");
  await env.flush();
  assert.ok(said(env, STALE), `the text: ${env.toasts.map((one) => one.text)}`);
  assert.equal(env.storage.has("trickster-key"), false);
  assert.ok(env.replaced.every((url) => !url.includes("code")), "the dead code is not left in the address");
});

test("a browser with no key looks only: a changing button shows the command, sends nothing and leaves the step open", { timeout: 30000 }, async () => {
  const env = page();
  env.load("panel.js");
  tick(env);
  await env.flush();
  assert.ok(env.toasts.some((one) => LOOK.test(one.text)), `the text: ${env.toasts.map((one) => one.text)}`);
  assert.deepEqual(posts(env), [], "no request is sent");
  assert.equal(env.box.checked, false, "the story is as before");
  env.add.value = "A step";
  env.dispatch(env.add, "keydown", { key: "Enter" });
  await env.flush();
  assert.deepEqual(posts(env), [], "the add box sends nothing either");
  assert.equal(env.toasts.filter((one) => LOOK.test(one.text)).length, 2);
});

test("a key the server refuses is dropped and the page then only looks", { timeout: 30000 }, async () => {
  const env = page({ stored: "stale-key", reply: () => [403, { error: "This button needs the dashboard's key", code: "key" }] });
  env.load("panel.js");
  tick(env);
  await env.flush();
  assert.equal(posts(env)[0].headers["x-trickster-token"], "stale-key", "the stored key was tried");
  assert.equal(env.storage.has("trickster-key"), false, "the refused key is dropped");
  assert.ok(env.toasts.some((one) => LOOK.test(one.text)), `the text: ${env.toasts.map((one) => one.text)}`);
});

test("a refusal that is not about the key keeps its own text and the key", { timeout: 30000 }, async () => {
  const own = "Look OK and Needs changes is the owner's: from the dashboard page only";
  const env = page({ stored: "good-key", reply: () => [403, { error: own }] });
  env.load("panel.js");
  tick(env);
  await env.flush();
  assert.equal(posts(env)[0].headers["x-trickster-token"], "good-key", "the stored key was sent");
  assert.ok(env.toasts.some((one) => one.text === own), `its own text: ${env.toasts.map((one) => one.text)}`);
  assert.ok(!env.toasts.some((one) => LOOK.test(one.text)));
  assert.equal(env.storage.get("trickster-key"), "good-key", "the key stays");
});
