// The dashboard's key, journey key-update (docs/specs/dashboard-key.md, Spec values 7 and 9; story #900): the launcher's real
// ping (ensure.js realLauncher) sends the key only to a port that proved it holds it (the HMAC of its nonce); a dashboard older
// than this feature answers the plain ping in full and is found and replaced as today; a foreign server that answers
// { app } is never sent the key and never stopped. The launcher's stop and start are spies; servers on port 0, closed by each test.
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const K = require("../helpers/dashboard-key");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const OLD = "a".repeat(64), NEW = "b".repeat(64);
const where = (t) => project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" } }) });

/** A server on port 0 that answers every request with answer(request); `seen` holds each request's url and headers */
async function server(t, answer) {
  const seen = [];
  const one = http.createServer((req, res) => { seen.push({ url: req.url, headers: req.headers }); res.setHeader("content-type", "application/json"); res.end(JSON.stringify(answer(req))); });
  await new Promise((resolve) => one.listen(0, "127.0.0.1", resolve));
  t.after(() => { one.closeAllConnections?.(); one.close(); });
  return { seen, port: one.address().port };
}
/** ensure.js with its real ping (the proof and the key) and spies for stopping and starting */
function ensure(p, port, { sha = NEW, mode = "Normal" } = {}) {
  const state = K.stateOf(p.main), calls = [];
  const launcher = { ...lib("dashboard", "ensure.js").realLauncher(state), alive: () => true, owns: async () => null,
    stop: async (pid) => { calls.push(["stop", pid]); }, start: async () => { calls.push(["start"]); return { pid: 777, port: 7777, url: "http://127.0.0.1:7777" }; } };
  return lib("dashboard", "ensure.js").ensureDashboard({ main: p.main, state, mode, code: { dir: "pinned copy", sha }, port, launcher }).then((done) => ({ done, calls }));
}
const leaked = (seen) => seen.some((one) => JSON.stringify(one).includes(K.KEY));

test("key-update: an old dashboard that answers the plain ping in full is found and replaced as today, and is sent no key", { timeout: 120000 }, async (t) => {
  const p = where(t);
  K.writeKey(p.main);
  const old = await server(t, () => ({ app: "trickster-dashboard", pid: 9191, main: p.main, version: "0.0.1", code: "old code", sha: OLD }));
  require("node:fs").writeFileSync(path.join(K.stateOf(p.main), "dashboard.json"), JSON.stringify({ pid: 9191, port: old.port, url: `http://127.0.0.1:${old.port}/` }));
  const { done, calls } = await ensure(p, old.port);
  assert.equal(done.action, "replaced", done.line);
  assert.deepEqual(calls, [["stop", 9191], ["start"]]);
  assert.equal(leaked(old.seen), false, "the key never goes to a dashboard that did not prove it has it");
});

test("key-update: a foreign server that answers { app } is never sent the key, never stopped", { timeout: 120000 }, async (t) => {
  const p = where(t);
  K.writeKey(p.main);
  const foreign = await server(t, () => ({ app: "trickster-dashboard" }));
  const { done, calls } = await ensure(p, foreign.port);
  assert.equal(done.action, "started", "not ours: its own dashboard starts");
  assert.deepEqual(calls, [["start"]], "the foreign server is not stopped");
  assert.ok(foreign.seen.length >= 1, "it was asked");
  assert.equal(leaked(foreign.seen), false, "the key was not sent to it");
  assert.ok(foreign.seen.every((one) => /[?&]n=[0-9a-f]+/.test(one.url)), "it was asked with a nonce");
});

test("key-update: a foreign server that answers a wrong proof is never sent the key either", { timeout: 120000 }, async (t) => {
  const p = where(t);
  K.writeKey(p.main);
  const liar = await server(t, () => ({ app: "trickster-dashboard", proof: "00".repeat(32) }));
  const { done, calls } = await ensure(p, liar.port);
  assert.equal(done.action, "started");
  assert.deepEqual(calls, [["start"]]);
  assert.equal(leaked(liar.seen), false);
  assert.ok(liar.seen.length >= 1 && liar.seen.every((one) => /[?&]n=[0-9a-f]+/.test(one.url)), "it was asked with a nonce");
});

test("key-update: a dashboard that proves the key is recognised: the same SHA is kept, nothing is stopped", { timeout: 120000 }, async (t) => {
  const p = where(t);
  const dashboard = lib("dashboard", "server.js").createDashboard({ root: p.main, port: 0, user: "alice", sha: NEW });
  await dashboard.listen();
  t.after(() => dashboard.close());
  const port = dashboard.address().port;
  assert.deepEqual((await K.get(port, "/api/ping")).json, { app: "trickster-dashboard" }, "the plain ping names no process");
  const { done, calls } = await ensure(p, port);
  assert.equal(done.action, "kept", done.line);
  assert.deepEqual(calls, []);
});
