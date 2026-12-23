// One table lists every address of the dashboard with its right (docs/specs/dashboard-base.md, Spec value 2; takes in #842):
// scripts/dashboard/routes.js ROUTES [{ method, path, right }] and rightOf(method, pathname) -> "read" | "key" | "open" | null.
// "read": any program on this PC, no key (the host check still holds); "key": the clone's key; "open": a POST without the key
// (the link code). A <word> in a path is one segment. The test compares the table with what a real server answers.
const test = require("node:test");
const assert = require("node:assert/strict");
const { fixture, serve, ask, json, lib } = require("../helpers/dashboard-live");

const routes = () => lib("dashboard", "routes.js");
const concrete = (route) => route.path.replace(/<[a-z]+>/g, "1");

test("the table names the addresses of today and the new data addresses, each with its right", { timeout: 120000 }, () => {
  const { rightOf } = routes();
  const reads = ["/", "/todo", "/changes", "/runs", "/sweep", "/codex", "/checks", "/new/checks", "/inbox", "/new", "/new/inbox", "/story/1", "/x/throws", "/api/state", "/api/state/story/1", "/api/done", "/api/find", "/api/events", "/api/ping", "/api/version", "/api/part/main", "/api/reports", "/api/reports/a/b", "/api/codex/1/diff", "/api/pictures/1", "/assets/live.js"];
  assert.deepEqual(reads.map((one) => rightOf("GET", one)), reads.map(() => "read"));
  assert.equal(rightOf("POST", "/api/stories/3/stage"), "key");
  assert.equal(rightOf("POST", "/api/stories/3/not-doing"), "key");
  assert.equal(rightOf("POST", "/api/key/new"), "key");
  assert.equal(rightOf("POST", "/api/key"), "open");
  assert.equal(rightOf("POST", "/api/state"), null, "the data address is a read only");
  assert.equal(rightOf("DELETE", "/api/state"), null);
  assert.equal(rightOf("GET", "/old"), null);
});

test("every POST address the server lists is in the table with the key, and the table lists no other", { timeout: 120000 }, async (t) => {
  const where = fixture(t, { bare: true });
  const dashboard = await serve(t, where.main);
  const posts = routes().ROUTES.filter((route) => route.method === "POST").map((route) => route.path).sort();
  assert.deepEqual([...dashboard.postRoutes].sort(), posts);
});

test("what the server answers matches the table: reads need no key, keyed addresses refuse without it, another host is refused everywhere", { timeout: 120000 }, async (t) => {
  const where = fixture(t, { bare: true });
  const dashboard = await serve(t, where.main);
  const origin = `http://127.0.0.1:${dashboard.address().port}`;
  for (const route of routes().ROUTES) {
    const where_ = `${route.method} ${route.path}`;
    assert.ok(["read", "key", "open"].includes(route.right), `${where_}: a known right`);
    assert.equal((await ask(dashboard, concrete(route), { method: route.method, host: "evil.example:80", ...(route.method === "POST" ? { origin, body: {} } : {}) })).status, 403, `${where_}: another host name is refused`);
    if (route.method === "GET" && route.path !== "/api/events") assert.notEqual((await ask(dashboard, concrete(route))).status, 403, `${where_}: a read needs no key`);
    if (route.method === "POST" && route.right === "key") {
      const refused = await ask(dashboard, concrete(route), { method: "POST", origin, body: {} });
      assert.deepEqual([refused.status, json(refused).code], [403, "key"], `${where_}: refused without the key`);
    }
    if (route.right === "open") assert.notEqual(json(await ask(dashboard, concrete(route), { method: "POST", origin, body: { code: "nope" } })).code, "key", `${where_}: asks no key`);
  }
});

test("an address that is in no row is no address", { timeout: 120000 }, async (t) => {
  const { rightOf } = routes();
  assert.equal(rightOf("GET", "/api/nothing-here"), null);
  assert.equal(rightOf("POST", "/api/stories/3/approve"), null);
  const where = fixture(t, { bare: true });
  const dashboard = await serve(t, where.main);
  assert.equal((await ask(dashboard, "/api/nothing-here")).status, 404);
});
