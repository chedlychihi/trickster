// Dashboard part 2 (docs/specs/dashboard.md, "Spec values (part 2 ...)", story #70), the client: assets/live.js run in a
// vm context with a fake document, EventSource, fetch and a manual clock (test/helpers/live-env.js holds the contract).
// The script is read inside each test: a script not built yet fails its own tests.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeEnv, partIds } = require("./helpers/live-env");

const hello = (env, boot = "b1") => env.es[0].emit("hello", { version: "v1", boot });
/** A page with the stream open and hello received */
async function started(options) {
  const env = makeEnv(options).load();
  assert.equal(env.es.length, 1, "live.js opens one EventSource");
  assert.match(env.es[0].url, /\/api\/events$/);
  env.es[0].open();
  hello(env);
  await env.flush();
  return env;
}
const changed = async (env, parts = ["card-1", "col-todo"]) => { env.es[0].emit("changed", { parts, version: "v2" }); await env.flush(); };
const swaps = (env) => env.parts.filter((one) => one.outerWrites.length).map((one) => one.dataset.part);

test("a changed event swaps the named parts that are on the page, and only those", async () => {
  const env = await started();
  await changed(env, ["card-1", "head", "card-99"]);
  assert.deepEqual(env.fetchedParts().sort(), ["card-1", "head"]);
  assert.deepEqual(swaps(env).sort(), ["card-1", "head"]);
  assert.match(env.parts[0].outerWrites[0], /data-part="card-1"/);
  assert.equal(env.reloads, 0);
});

test("a part that is 404 is removed from the page", async () => {
  const env = await started();
  env.reply["/api/part/card-1"] = async () => ({ ok: false, status: 404, text: async () => "", json: async () => ({}) });
  await changed(env, ["card-1"]);
  assert.equal(env.parts[0].removed, true);
});

test("an open dialog: the hint shows, nothing swaps; close swaps and hides the hint", async () => {
  const env = await started();
  env.dialogOpen = true;
  await changed(env);
  assert.equal(env.fetchedParts().length, 0);
  assert.deepEqual(swaps(env), []);
  assert.equal(env.refresh.hidden, false, "the changed: refresh button shows");
  env.dialogOpen = false;
  env.fire("close");
  await env.flush();
  assert.deepEqual(swaps(env).sort(), ["card-1", "col-todo"]);
  assert.equal(env.refresh.hidden, true);
});

test("typed text in the to-do form: the hint shows, nothing swaps; Refresh swaps now; emptied, focusout swaps", async () => {
  const env = await started();
  env.control("buy milk");
  await changed(env);
  assert.deepEqual(swaps(env), []);
  assert.equal(env.refresh.hidden, false);
  env.refresh.click();
  await env.flush();
  assert.deepEqual(swaps(env).sort(), ["card-1", "col-todo"]);
  const again = await started();
  again.control("draft");
  again.active = { tagName: "TEXTAREA" };
  await changed(again, ["head"]);
  assert.deepEqual(swaps(again), []);
  again.controls[0].value = again.controls[0].defaultValue;
  again.active = null;
  again.fire("focusout");
  await again.flush();
  assert.deepEqual(swaps(again), ["head"]);
});

test("a dropped stream shows the banner after 5 s; on reconnect every part is fetched once and the banner goes", async () => {
  const env = await started();
  env.es[0].fail();
  assert.equal(env.dot.dataset.state, "off");
  assert.match(env.dot.textContent, /reconnecting/);
  await env.advance(4900);
  assert.equal(env.visible("Connection lost: reconnecting…"), false, "not before 5 s");
  await env.advance(200);
  assert.equal(env.visible("Connection lost: reconnecting…"), true);
  const before = env.fetches.length;
  env.es[0].open();
  hello(env);
  await env.flush();
  assert.deepEqual(env.fetches.slice(before).filter((one) => one.startsWith("/api/part/")).map((one) => decodeURIComponent(one.slice(10))).sort(), [...partIds].sort());
  assert.equal(env.visible("Connection lost: reconnecting…"), false);
  assert.equal(env.dot.dataset.state, "on");
  assert.match(env.dot.textContent, /live/);
});

test("a new boot reloads once; the same boot never", async () => {
  const env = await started();
  assert.equal(env.reloads, 0);
  hello(env, "b2");
  hello(env, "b2");
  await env.flush();
  assert.equal(env.reloads, 1);
});

test("with the stream open there is no /api/version fetch; without it for 30 s, one that sees a new version refreshes every part", async () => {
  const env = await started();
  await env.advance(3000);
  assert.equal(env.fetches.some((one) => one.startsWith("/api/version")), false);
  await env.advance(40000);
  assert.equal(env.fetches.some((one) => one.startsWith("/api/version")), false, "an open stream needs no fallback");
  env.es[0].fail();
  env.version = "v9";
  await env.advance(65000);
  assert.ok(env.fetches.some((one) => one.startsWith("/api/version")), "the fallback polls");
  assert.deepEqual([...new Set(env.fetchedParts())].sort(), [...partIds].sort());
});

test("toasts: text only, one at a time, one button; 6 s plain, 8 s with Undo; the newest keeps its own time", async () => {
  const env = await started();
  const { toast } = env.window.trickster;
  const hostile = '#1 <img src=x onerror=alert(1)> moved to spec';
  toast(hostile);
  assert.ok(env.host.textContent.includes(hostile), "shown as text");
  assert.equal(env.innerWrites.some((one) => /<img/.test(one)), false, "never written as HTML");
  assert.equal(env.host.descendants().some((one) => one.tagName === "IMG"), false);
  await env.advance(5900);
  assert.ok(env.host.textContent.includes("moved to spec"));
  await env.advance(200);
  assert.equal(env.host.textContent, "", "gone after 6 s");
  let undone = 0;
  toast("first");
  await env.advance(5000);
  toast("#2 moved to spec", { label: "Undo", run: () => { undone += 1; } });
  assert.equal(env.host.textContent.includes("first"), false, "the newest replaces the last");
  await env.advance(2000);
  assert.ok(env.host.textContent.includes("#2 moved to spec"), "the first toast's timer left the newest alone");
  const buttons = env.host.descendants().filter((one) => one.tagName === "BUTTON");
  assert.equal(buttons.length, 1);
  assert.equal(buttons[0].textContent, "Undo");
  buttons[0].click();
  assert.equal(undone, 1);
});

test("an Undo toast stays 8 s", async () => {
  const env = await started();
  env.window.trickster.toast("#3 moved to hold", { label: "Undo", run() {} });
  await env.advance(7900);
  assert.ok(env.host.textContent.includes("#3 moved to hold"));
  await env.advance(200);
  assert.equal(env.host.textContent, "");
});
