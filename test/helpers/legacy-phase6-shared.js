// Phase 6 (docs/specs/trickster.md, Order 6): the dashboard. The server on 127.0.0.1 with its page registry; the
// journey safety's dashboard part (a foreign Host or Origin → 403, a POST without the start token → 403, no approval
// route); story text escaped in every page; the extension registry (a stage after its core stage, one replacing a core
// stage refused, a broken page extension named while the core pages still serve); each core page rendered from a
// fixture state. The crash log and the CLI's start: test/phase6-launch.test.js. Servers start on port 0 and are closed
// by each test.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { legacyMove } = require("./stage-moves");
const http = require("node:http");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("./project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: one missing module fails its tests only
const CLI = path.join(ROOT, "bin", "trickster.js");
const { KEY: TOKEN, writeKey } = require("./dashboard-key"); // the clone's key (#900), read from <state>/dashboard-key
const EVIL = "<img src=x onerror=alert(1)>";

/** A project with stories in several stages, an agent at work, two check results and a session hand-off */
function fixture(t, extra = {}) {
  const where = project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" }, ...extra }) });
  const { openStore } = lib("story", "store.js");
  const { addStory, setStory, stepStory } = lib("story", "stories.js");
  const store = openStore(where.main);
  const add = (fields) => store.change((list) => addStory(list, fields, { by: "you" })).item;
  const set = (id, fields) => assert.equal(store.change((list) => setStory(list, String(id), fields)).status, 200);
  add({ title: "Cart total", kind: "feature" }); // 1: Next
  add({ title: `${EVIL} title`, kind: "fix", details: "<script>alert(2)</script>", doneWhen: ["it works"] }); // 2: needs you
  set(2, { needs: "Answer <b>me</b>" });
  assert.equal(store.change((list) => stepStory(list, "2", { add: "<script>step()</script> done", type: "task", serves: 1 })).status, 200);
  add({ title: "Search page", kind: "feature" }); // 3: building, a builder on it
  set(3, { doneWhen: ["Search works"] }); // the stage is derived since #438: the moves below are the view and facts a branch and a PR leave
  legacyMove(store, 3, "building", { branch: "feature/a-3-search", agent: "builder" });
  add({ title: "Release notes page", kind: "docs" }); // 4: waiting merge
  set(4, { doneWhen: ["Notes shown"] });
  legacyMove(store, 4, "merge", { pr: 12, branch: "docs/a-4-notes" });
  add({ title: "Old release notes", kind: "docs" }); // 5: done
  legacyMove(store, 5, "done");
  const dir = store.dir;
  const since = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();
  fs.writeFileSync(path.join(dir, "agents-active.json"), JSON.stringify([
    { role: "builder", job: "#3 Search page", since: since(10), doing: "Edit: src/<search>.js" },
    { role: "test-writer", job: "#1 Cart total", since: since(13 * 60) }, // over 12 h: dropped
  ]));
  fs.mkdirSync(path.join(dir, "checks"));
  fs.writeFileSync(path.join(dir, "checks", "1000-old.json"), JSON.stringify({ at: since(120), lanes: [{ name: "unit", status: "red", seconds: 20, failCount: 3, attempts: [{}] }] }));
  fs.writeFileSync(path.join(dir, "checks", "2000-new.json"), JSON.stringify({ at: since(5), lanes: [
    { name: "unit", status: "green", seconds: 12.5, attempts: [{}, {}] },
    { name: "docs", status: "red", seconds: 3, failCount: 2, output: "<b>2 failed</b>", attempts: [{}] },
  ] }));
  lib("story", "handoffs.js").saveSession(dir, "Resume the <cart> story");
  return { ...where, store, dir };
}

/** A dashboard on 127.0.0.1, port 0, closed after the test */
async function serve(t, root, options = {}) {
  const { createDashboard } = lib("dashboard", "server.js");
  writeKey(root);
  const dashboard = createDashboard({ root, port: 0, user: "alice", rebuildGapMs: 0, ...options }); // the tests write files, then read
  await dashboard.listen();
  t.after(() => dashboard.close());
  return dashboard;
}

/** One request; host and origin default to the dashboard's own address → { status, type, body } */
function ask(dashboard, route, { method = "GET", host, origin, token, body, raw, type = "application/json" } = {}) {
  const port = dashboard.address().port;
  const data = raw ?? (body === undefined ? null : JSON.stringify(body));
  const headers = { host: host ?? `127.0.0.1:${port}`, ...(origin ? { origin } : {}), ...(token ? { "x-trickster-token": token } : {}), ...(data ? { "content-type": type, "content-length": Buffer.byteLength(data) } : {}) };
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: route, method, headers }, (res) => {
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

const html = async (dashboard, route) => {
  const answer = await ask(dashboard, route);
  assert.equal(answer.status, 200, `${route}: ${answer.body.slice(0, 300)}`);
  assert.match(answer.type, /text\/html/);
  return answer.body;
};

// ---------- The server and its safety (journey safety, dashboard part)

// ---------- The extension registry

// ---------- The core pages from a fixture state

// rewritten for #365 part 1: the pipeline builder is dead code (the head pipeline left with #342), its half went


module.exports = { test, assert, fs, http, path, spawnSync, ROOT, project, minimalConfig, lib, CLI, TOKEN, EVIL, fixture, serve, ask, html };
