// Helpers of the dashboard part 2 tests (docs/features/screens.md, Part 2): a small project with
// stories, a failing page extension, a red check and a Codex job; a dashboard on port 0 stopped by the test; plain
// requests; an event-stream reader; the outerHTML of a data-part element in a page.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { ROOT, project, minimalConfig } = require("./project");
const { legacyMove } = require("./stage-moves");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const { KEY: TOKEN, writeKey } = require("./dashboard-key"); // the clone's key (#900): every dashboard a test starts reads it from <state>/dashboard-key
const EVIL = "<img src=x onerror=alert(1)>";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Stories: 1 Cart total (Next), 2 EVIL title (needs you), 3 Search (building), 4 Notes (merge); one agent, a check with a
 * red lane, a page extension that throws, Codex on with one running job (extra: more config) */
function fixture(t, { extra = {}, bare = false } = {}) {
  const where = project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" }, ui: { lookStep: true, uxReviewer: false }, ...extra }) });
  const { openStore } = lib("story", "store.js");
  const { addStory, setStory } = lib("story", "stories.js");
  const store = openStore(where.main);
  const add = (fields) => store.change((list) => addStory(list, { doneWhen: ["x"], ...fields }, { by: "you" }), { placement: { agent: false } }).item; // an owner filing: no tracks yet, so no General
  const set = (id, fields) => assert.equal(store.change((list) => setStory(list, String(id), fields)).status, 200);
  add({ title: "Cart total", kind: "feature" });
  add({ title: bare ? "Plain idea" : `${EVIL} title`, kind: "fix" });
  if (bare) return { ...where, store, dir: store.dir };
  set(2, { needs: "Answer me" });
  add({ title: "Search page", kind: "feature" });
  legacyMove(store, 3, "building", { branch: "feature/a-3-search", agent: "builder" });
  add({ title: "Release notes", kind: "docs" });
  legacyMove(store, 4, "merge", { pr: 12, branch: "docs/a-4-notes" });
  const since = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();
  fs.writeFileSync(path.join(store.dir, "agents-active.json"), JSON.stringify([{ role: "builder", job: "#3 Search page", agentId: "a3", since: since(10) }]));
  fs.mkdirSync(path.join(store.dir, "checks"), { recursive: true });
  fs.writeFileSync(path.join(store.dir, "checks", "2000-new.json"), JSON.stringify({ at: since(5), lanes: [{ name: "unit", status: "green", seconds: 1 }, { name: "docs", status: "red", seconds: 3 }] }));
  fs.mkdirSync(path.join(store.dir, "codex"), { recursive: true });
  fs.writeFileSync(path.join(store.dir, "codex", "1.json"), JSON.stringify({ id: 1, branch: "feature/a-1-cart", worktree: "wt", state: "running" }));
  fs.mkdirSync(path.join(where.main, "tools"));
  fs.writeFileSync(path.join(where.main, "tools", "throws-page.js"), "module.exports = { render: () => { throw new Error('broken on render'); } };\n");
  return { ...where, store, dir: store.dir };
}
/** A stretch: `ids` first in the list, in this order, with the line under them (`line`: goal, name, at); joins nothing */
function drawLine(store, ids, line) {
  const result = store.change((list) => {
    const rank = (one) => { const at = ids.indexOf(one.id); return at < 0 ? ids.length + 1 + (one.order || one.id) : at + 1; };
    return { status: 200, lineMoved: true, list: { ...list, items: list.items.map((one) => (one.inbox ? one : { ...one, order: rank(one) })), line: { order: ids.length + 0.5, ...line } } };
  });
  assert.equal(result.status, 200, `fixture: the line: ${result.error}`);
}
/** One track "Shop" and the line under every open story: a project with a track and a plan has no upkeep gap, so the Needs-you list holds only what the test sets up */
function placeAll(where) {
  where.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.details ? one : { ...one, details: "Why and what" })) } })); // described stories: no "no description" drift row
  const tracks = lib("story", "tracks.js");
  const ids = where.store.read().items.filter((one) => one.stage !== "done").map((one) => one.id);
  const done = tracks.write(where.store, (plan, list) => tracks.VERBS.add({ words: ["Shop", ...ids], direction: "go", now: Date.now() }, plan, list));
  assert.ok(!done.error && !done.stateError, `fixture: track Shop: ${done.error}`);
  drawLine(where.store, ids, { name: "Shop night", goal: "Ship it", at: new Date().toISOString() });
}
const withExtensions = { codex: { enabled: true }, extensions: [{ kind: "page", name: "Throws", module: "tools/throws-page.js" }] };

/** A dashboard on port 0 (small tick and ping), stopped after the test; `now` is one fixed instant and `ticks.n` counts its calls */
async function serve(t, root, options = {}) {
  const ticks = { n: 0 };
  const at = Date.now();
  writeKey(root);
  const dashboard = lib("dashboard", "server.js").createDashboard({ root, port: 0, user: "alice", tickMs: 40, pingMs: 90, rebuildGapMs: 0, now: () => { ticks.n += 1; return at; }, ...options });
  await dashboard.listen();
  t.after(() => dashboard.close());
  return Object.assign(dashboard, { ticks });
}

/** One request; the host and origin default to the dashboard's own → { status, type, body } */
function ask(dashboard, route, { method = "GET", host, origin, token, body, headers: more = {} } = {}) {
  const port = dashboard.address().port;
  const data = body === undefined ? null : JSON.stringify(body);
  const headers = { ...more, host: host ?? `127.0.0.1:${port}`, ...(origin ? { origin } : {}), ...(token ? { "x-trickster-token": token } : {}), ...(data ? { "content-type": "application/json", "content-length": Buffer.byteLength(data) } : {}) };
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: route, method, headers, agent: false }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { text += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, type: String(res.headers["content-type"] || ""), body: text }));
    });
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });
}
const json = (answer) => { try { return JSON.parse(answer.body); } catch { return {}; } };
const move = (dashboard, id, body) => ask(dashboard, `/api/stories/${id}/stage`, { method: "POST", origin: `http://127.0.0.1:${dashboard.address().port}`, token: TOKEN, body });

/** An open /api/events stream → { status, type, events: [{ event, data }], pings, waitFor(test), close() }; stopped after the test */
function stream(t, dashboard, { host, origin } = {}) {
  const port = dashboard.address().port;
  return new Promise((resolve, reject) => {
    const reader = { events: [], pings: 0, status: 0, type: "" };
    let buffer = "";
    const req = http.get({ host: "127.0.0.1", port, path: "/api/events", agent: false, headers: { host: host ?? `127.0.0.1:${port}`, ...(origin ? { origin } : {}) } }, (res) => {
      Object.assign(reader, { status: res.statusCode, type: String(res.headers["content-type"] || "") });
      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        buffer += chunk;
        for (let end = buffer.indexOf("\n\n"); end >= 0; end = buffer.indexOf("\n\n")) {
          const block = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          if (/^:/m.test(block) && !/^event:/m.test(block)) { reader.pings += 1; continue; }
          const data = /^data: ?(.*)$/m.exec(block)?.[1];
          reader.events.push({ event: /^event: ?(.*)$/m.exec(block)?.[1] ?? "message", data: data === undefined ? null : JSON.parse(data) });
        }
      });
      res.on("error", () => {});
      resolve(reader);
    });
    req.on("error", reject);
    reader.close = () => req.destroy();
    reader.waitFor = async (test, ms = 4000) => {
      for (let waited = 0; waited < ms; waited += 10) { if (test(reader)) return; await sleep(10); }
      throw new Error(`no such event in ${ms} ms: ${JSON.stringify(reader.events).slice(0, 300)}`);
    };
    t.after(() => req.destroy());
  });
}

/** Resolves once `check()` is true, polling with a deadline */
async function until(check, ms = 4000) {
  for (let waited = 0; waited < ms; waited += 10) { if (check()) return; await sleep(10); }
  throw new Error(`condition not met in ${ms} ms`);
}

/** A dashboard of its own with one open stream: its `ticks.n` is a clock that does not depend on the dashboard under test */
async function clock(t, root) {
  const dashboard = await serve(t, root);
  await stream(t, dashboard);
  return (count = 5) => { const from = dashboard.ticks.n; return until(() => dashboard.ticks.n >= from + count); };
}

/** The outerHTML of the element with data-part="<id>" in a page (balanced divs), or null */
function partOf(html, id) {
  const open = new RegExp(`<div\\b[^>]*\\sdata-part="${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>`).exec(html);
  if (!open) return null;
  let depth = 0;
  const tags = /<div\b|<\/div>/g;
  tags.lastIndex = open.index;
  for (let tag = tags.exec(html); tag; tag = tags.exec(html)) {
    depth += tag[0] === "</div>" ? -1 : 1;
    if (!depth) return html.slice(open.index, tag.index + 6);
  }
  return null;
}

module.exports = { drawLine, lib, TOKEN, EVIL, sleep, fixture, placeAll, withExtensions, serve, ask, json, move, stream, partOf, until, clock, ROOT };
