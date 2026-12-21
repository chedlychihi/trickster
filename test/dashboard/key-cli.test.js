// The dashboard's key, the CLI against a dashboard that is not proven (docs/specs/dashboard-key.md, Spec values 3, 7 and 8; story #900,
// fix round 1): `--link` and `--new-key` send the key only to a port that proved it holds it; an older dashboard that answers the
// plain ping in full, a late one and a missing key file change nothing and exit 1. Servers on port 0, every child stopped by its test.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { project, minimalConfig } = require("../helpers/project");
const K = require("../helpers/dashboard-key");

const where = (t) => project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" } }) });
/** `trickster dashboard <args>` in a project, asynchronous: the servers of these tests answer in this process */
function cli(t, cwd, args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [K.CLI, "dashboard", ...args], { cwd, windowsHide: true, env: { ...process.env, TRICKSTER_OPEN: path.join(cwd, "no-opener.js") } });
    t.after(() => { child.kill(); });
    let out = "";
    child.stdout.on("data", (chunk) => { out += chunk; });
    child.stderr.on("data", (chunk) => { out += chunk; });
    child.on("close", (status) => resolve({ status, out }));
  });
}
/** A server on port 0; answer(req, body) → { json, delay } ; `seen` holds each request's url, headers and body; the pid file names this process as the dashboard */
async function server(t, p, answer) {
  const seen = [];
  const one = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      seen.push({ url: req.url, method: req.method, headers: req.headers, body });
      const { json, delay = 0, status = 200 } = answer(req, body);
      setTimeout(() => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(json)); }, delay);
    });
  });
  await new Promise((resolve) => one.listen(0, "127.0.0.1", resolve));
  t.after(() => { one.closeAllConnections?.(); one.close(); });
  const port = one.address().port;
  fs.mkdirSync(K.stateOf(p.main), { recursive: true });
  fs.writeFileSync(path.join(K.stateOf(p.main), "dashboard.json"), JSON.stringify({ pid: process.pid, port, url: `http://127.0.0.1:${port}/` }));
  return { seen, port };
}
const full = (p) => ({ app: "trickster-dashboard", pid: process.pid, main: p.main, version: "0.0.1", code: "code", sha: "a".repeat(64) });
const nonceOf = (req) => new URL(req.url, "http://x").searchParams.get("n");
/** A dashboard of this version in miniature: the proof of the key, the full answer for the key, `delay` ms late; `told`: what /api/key/new does */
const proven = (p, { delay = 0, told = 200 } = {}) => (req) => {
  if (req.url.startsWith("/api/ping")) {
    const n = nonceOf(req);
    return req.headers["x-trickster-token"] === K.KEY ? { json: full(p), delay } : { json: { app: "trickster-dashboard", ...(n ? { proof: K.proofOf(K.KEY, n, req.socket.localPort) } : {}) }, delay };
  }
  if (req.url === "/api/key/new") return { json: { ok: told === 200 }, status: told };
  return { json: { code: "c".repeat(32) } };
};
const leaked = (seen) => seen.some((one) => JSON.stringify(one).includes(K.KEY));

test("key-cli: an older dashboard that answers the plain ping in full is sent no key by --link or --new-key", { timeout: 120000 }, async (t) => {
  const p = where(t);
  K.writeKey(p.main);
  const old = await server(t, p, () => ({ json: full(p) }));
  for (const args of [["--link", "--print"], ["--link"], ["--new-key"]]) {
    const done = await cli(t, p.main, args);
    assert.equal(done.status, 1, `${args}: ${done.out}`);
    assert.match(done.out, /an older dashboard is running: trickster dashboard --restart/);
    assert.ok(!/#code=/.test(done.out), "no link");
  }
  assert.equal(leaked(old.seen), false, "the key never went to a dashboard that did not prove it");
  assert.equal(K.readKey(p.main), K.KEY, "the key file is as it was");
});

test("key-cli: a dashboard that answers late is waited for: --new-key tells it, then the file holds the new key", { timeout: 120000 }, async (t) => {
  const p = where(t);
  K.writeKey(p.main);
  const late = await server(t, p, proven(p, { delay: 3000 }));
  const done = await cli(t, p.main, ["--new-key"]);
  assert.equal(done.status, 0, done.out);
  const told = late.seen.find((one) => one.url === "/api/key/new");
  assert.ok(told, "the dashboard was told");
  assert.equal(told.headers["x-trickster-token"], K.KEY, "with the old key");
  assert.equal(JSON.parse(told.body).key, K.readKey(p.main), "the file holds what it was told");
  assert.notEqual(K.readKey(p.main), K.KEY);
});

test("key-cli: a dashboard that is alive but proves nothing: nothing is changed, exit 1, no link", { timeout: 120000 }, async (t) => {
  const p = where(t);
  K.writeKey(p.main);
  const silent = await server(t, p, () => ({ json: { app: "trickster-dashboard" } }));
  for (const args of [["--new-key"], ["--link", "--print"]]) {
    const done = await cli(t, p.main, args);
    assert.equal(done.status, 1, `${args}: ${done.out}`);
    assert.match(done.out, /nothing was changed/);
    assert.ok(!/#code=/.test(done.out));
  }
  assert.equal(K.readKey(p.main), K.KEY);
  assert.equal(leaked(silent.seen), false);
});

test("key-cli: a missing key file while a dashboard runs: --new-key and --link change nothing and exit 1", { timeout: 180000 }, async (t) => {
  const p = where(t), run = K.spawnDashboard(t, p.main), rec = await run.record();
  const key = K.readKey(p.main);
  fs.rmSync(K.keyFile(p.main), { force: true });
  const done = await cli(t, p.main, ["--new-key"]);
  assert.equal(done.status, 1, done.out);
  assert.match(done.out, /nothing was changed/);
  await K.until(async () => K.readKey(p.main) === key, "the dashboard's own key written again by that ping", 20000);
  fs.rmSync(K.keyFile(p.main), { force: true });
  const again = await cli(t, p.main, ["--link", "--print"]);
  assert.equal(again.status, 1, again.out);
  await K.until(async () => K.readKey(p.main) === key, "the dashboard's own key written again", 20000);
  assert.equal((await K.post(rec.port, "/api/stories", { text: "Still the old key" }, { key })).status, 200);
});

test("key-cli: a dashboard that refuses the new key leaves the old key in the file", { timeout: 120000 }, async (t) => {
  const p = where(t);
  K.writeKey(p.main);
  await server(t, p, proven(p, { told: 500 }));
  const done = await cli(t, p.main, ["--new-key"]);
  assert.equal(done.status, 1, done.out);
  assert.equal(K.readKey(p.main), K.KEY, "the old key is back");
});
