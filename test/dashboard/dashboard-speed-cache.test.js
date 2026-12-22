// State cache rules (#659, kept by #943) for state-cache.js and server.js: two requests with no change read the state
// once; a changed facts file or checks folder rebuilds; a POST drops the cache. Counts calls of data.readState.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const data = require("../../scripts/dashboard/data");

// server.js takes readState at require time: wrap it before the helper loads the server
let reads = 0;
const real = data.readState;
data.readState = (...args) => { reads += 1; return real(...args); };
const { fixture, serve, ask, json, TOKEN } = require("../helpers/dashboard-live");

const live = async (t, options = { rebuildGapMs: 0 }) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main, options);
  await ask(dashboard, "/api/version");
  reads = 0;
  return { where, dashboard };
};

test("two requests with no change read the state once, parts and versions share it", { timeout: 60000 }, async (t) => {
  const where = fixture(t);
  const dashboard = await serve(t, where.main);
  reads = 0;
  for (const route of ["/", "/", "/api/version", "/api/state"]) assert.equal((await ask(dashboard, route)).status, 200, route);
  assert.equal(reads, 1);
});

test("a changed facts file rebuilds the state once; a changed modified time alone does too", { timeout: 60000 }, async (t) => {
  const { where, dashboard } = await live(t);
  await ask(dashboard, "/api/version");
  assert.equal(reads, 0, "unchanged: served from the cache");
  const fact = { ts: new Date().toISOString(), story: `${where.store.clone()}-1`, kind: "agent-started", by: "claude", data: { role: "builder" } };
  fs.appendFileSync(where.store.factsFile, `${JSON.stringify(fact)}\n`);
  await ask(dashboard, "/api/version");
  await ask(dashboard, "/api/version");
  assert.equal(reads, 1);
  const later = new Date(Date.now() + 60000);
  fs.utimesSync(where.store.factsFile, later, later);
  await ask(dashboard, "/api/version");
  assert.equal(reads, 2);
});

test("a changed checks folder listing rebuilds the state", { timeout: 60000 }, async (t) => {
  const { where, dashboard } = await live(t);
  await ask(dashboard, "/api/version");
  assert.equal(reads, 0);
  fs.writeFileSync(path.join(where.store.dir, "checks", "3000-more.json"), JSON.stringify({ at: new Date().toISOString(), lanes: [{ name: "unit", status: "green", seconds: 1 }] }));
  await ask(dashboard, "/api/version");
  assert.equal(reads, 1);
});

test("a POST drops the cache: the next read rebuilds although no file time changed", { timeout: 60000 }, async (t) => {
  const { where, dashboard } = await live(t);
  const dir = where.store.dir;
  const names = ["stories.json", "facts.jsonl"].map((name) => path.join(dir, name));
  const origin = `http://127.0.0.1:${dashboard.address().port}`;
  const before = names.map((file) => fs.existsSync(file) && fs.statSync(file));
  const answer = json(await ask(dashboard, "/api/stories", { method: "POST", origin, token: TOKEN, body: { text: "A new idea" } }));
  assert.ok(!answer.error, answer.error);
  names.forEach((file, at) => { if (before[at]) fs.utimesSync(file, before[at].atime, before[at].mtime); });
  reads = 0;
  await ask(dashboard, "/api/version");
  assert.equal(reads, 1, "the read after a POST rebuilt");
});

test("drop() forces the next get to build even when no file changed", { timeout: 60000 }, (t) => {
  const where = fixture(t);
  const { createStateCache } = require("../../scripts/dashboard/state-cache");
  let built = 0;
  const cache = createStateCache({ root: where.main, build: () => { built += 1; return real(where.main); } });
  cache.get();
  cache.get();
  assert.equal(built, 1);
  cache.drop();
  cache.get();
  assert.equal(built, 2);
});
