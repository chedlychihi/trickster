// Rules of docs/specs/two-projects-on-one-pc-each-get-a-dashbo.md (#1065): R1 startPort and R2 choosePorts (pure, scripts/dashboard/ports.js),
// the config default null, the narrowed ui.files, and the guards that must hold before and after: the fact-guard still refuses the
// pid file and the key file, the key still gates a POST, /api/ping without the key shows no pid.
// Required inside each test: a module not built yet fails its own tests, never the whole file.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project } = require("../helpers/project");
const { serve, ask, json, TOKEN } = require("../helpers/dashboard-live");

const ports = () => require(path.join(ROOT, "scripts", "dashboard", "ports.js"));
const OPTS = { base: 20000, span: 1000, tries: 20 };
const choose = (more = {}) => ports().choosePorts({ opts: {}, config: { dashboard: { port: null } }, record: null, root: ROOT, ...OPTS, ...more });

test("startPort: the same root gives the same port, inside base to base + span", { timeout: 30000 }, () => {
  const { startPort } = ports();
  const roots = [ROOT, path.join(ROOT, "scripts"), path.join(ROOT, "test"), path.join(ROOT, "hooks"), path.join(ROOT, "bin")];
  for (const root of roots) {
    const port = startPort(root, { base: 20000, span: 1000 });
    assert.equal(port, startPort(root, { base: 20000, span: 1000 }));
    assert.ok(Number.isInteger(port) && port >= 20000 && port < 21000, `${port}`);
  }
  assert.ok(new Set(roots.map((root) => startPort(root, { base: 20000, span: 1000 }))).size > 1, "different roots spread over the range");
});

test("startPort: base + the SHA-256 uint32 of the lower-cased real path, modulo span", { timeout: 30000 }, () => {
  const crypto = require("node:crypto");
  const real = fs.realpathSync.native(ROOT).toLowerCase();
  const n = crypto.createHash("sha256").update(real).digest().readUInt32BE(0);
  assert.equal(ports().startPort(ROOT, { base: 20000, span: 1000 }), 20000 + (n % 1000));
});

test("startPort: the case form of one root gives one port", { timeout: 30000, skip: process.platform === "win32" ? false : "case-insensitive file systems only" }, () => {
  const { startPort } = ports();
  assert.equal(startPort(ROOT.toUpperCase(), OPTS), startPort(ROOT.toLowerCase(), OPTS));
});

test("choosePorts: --port gives exactly that port, whatever the config and the record say", { timeout: 30000 }, () => {
  assert.deepEqual(choose({ opts: { port: 31000 }, config: { dashboard: { port: 32000 } }, record: { port: 33000 } }), [31000]);
});

test("choosePorts: dashboard.port gives exactly that port, not probed", { timeout: 30000 }, () => {
  assert.deepEqual(choose({ config: { dashboard: { port: 32000 } }, record: { port: 33000 } }), [32000]);
});

test("choosePorts: no explicit port gives the start port and the next ones, never null", { timeout: 30000 }, () => {
  const list = choose();
  const first = ports().startPort(ROOT, OPTS);
  assert.equal(list.length, 20);
  assert.equal(list[0], first);
  list.forEach((port, at) => assert.equal(port, 20000 + ((first - 20000 + at) % 1000), `entry ${at}`));
  assert.ok(list.every((port) => Number.isInteger(port)), "no null reaches listen");
});

test("choosePorts: the live record's port comes first, then the derived ones", { timeout: 30000 }, () => {
  const list = choose({ record: { port: 29999 } });
  assert.equal(list[0], 29999);
  assert.deepEqual(list.slice(1, 3), choose().slice(0, 2));
});

test("choosePorts: the env knobs set the default base and span", { timeout: 30000 }, () => {
  const code = `const p = require(${JSON.stringify(path.join(ROOT, "scripts", "dashboard", "ports.js"))}); process.stdout.write(JSON.stringify(p.choosePorts({ opts: {}, config: { dashboard: { port: null } }, record: null, root: process.cwd() })));`;
  const done = spawnSync(process.execPath, ["-e", code], { cwd: ROOT, encoding: "utf8", windowsHide: true, env: { ...process.env, TRICKSTER_DASHBOARD_PORT_BASE: "41000", TRICKSTER_DASHBOARD_PORT_SPAN: "50" } });
  const list = JSON.parse(done.stdout || "[]");
  assert.ok(list.length > 0 && list.every((port) => port >= 41000 && port < 41050), `${done.stdout} ${done.stderr}`);
});

test("config: dashboard.port defaults to null, so the derived port is chosen", { timeout: 30000 }, () => {
  assert.equal(require(path.join(ROOT, "scripts", "lib", "config.js")).withDefaults({}).dashboard.port, null);
});

// Rule: a file under scripts/dashboard (assets aside, they are listed whole) that holds HTML or SVG markup in a string or template draws a
// screen, so a change to it must pass isScreenChange against the REAL ui.files. A file with markup that is no screen goes into EXEMPT with its
// reason; a new markup file fails here until someone decides, so the list cannot drift from the code.
const MARKUP = /<(svg|symbol|use|path|div|section|span|p|a|b|i|h[1-6]|ul|ol|li|button|table|thead|tbody|tr|td|th|nav|header|main|form|input|label|img|code|strong|em|pre|details|summary)[\s>/]/;
const EXEMPT = { "server.js": "routes and the API; its 404 and 500 page markup is a one-line fallback inside page(), the page itself is drawn in new/page.js" };

test("trickster.config.json: ui.files covers every dashboard file that draws markup, and not the server code (a scan, no second hand-made list)", { timeout: 30000 }, () => {
  const { isScreenChange } = require(path.join(ROOT, "scripts", "lib", "ui-targets.js"));
  const config = { ui: { files: JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8")).ui.files } };
  assert.ok(!config.ui.files.includes("scripts/dashboard/**"), config.ui.files.join(", "));
  const base = path.join(ROOT, "scripts", "dashboard");
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((one) => one.isDirectory() ? (one.name === "assets" ? [] : walk(path.join(dir, one.name))) : /\.js$/.test(one.name) ? [path.join(dir, one.name)] : []);
  const drawn = walk(base).map((one) => path.relative(base, one).replace(/\\/g, "/")).filter((rel) => MARKUP.test(fs.readFileSync(path.join(base, rel), "utf8")));
  assert.ok(drawn.length >= 4, "the scan finds the renderers: " + drawn.join(", "));
  for (const rel of drawn) {
    const screen = isScreenChange(["scripts/dashboard/" + rel], config);
    if (EXEMPT[rel]) assert.ok(!screen, rel + " is exempt (" + EXEMPT[rel] + "), so it must not be listed too");
    else assert.ok(screen, "scripts/dashboard/" + rel + " draws markup but is not in ui.files: list it, or name it in EXEMPT with the reason");
  }
  for (const code of ["launch.js", "ensure.js", "ports.js", "port-owner.js", "key-cli.js", "server.js"]) assert.ok(!isScreenChange(["scripts/dashboard/" + code], config), code + " is server code");
});

test("createDashboard without a port throws: null never reaches listen", { timeout: 30000 }, (t) => {
  const p = project(t);
  const { createDashboard } = require(path.join(ROOT, "scripts", "dashboard", "server.js"));
  assert.throws(() => createDashboard({ root: p.main }), /needs the port/);
  assert.throws(() => createDashboard({ root: p.main, port: null }), /needs the port/);
});

// ---------- guards: pass before and after

test("guard: the fact-guard refuses a subagent the pid file and the key file, and lets `dashboard --address` run", { timeout: 30000 }, () => {
  const { refusal } = require(path.join(ROOT, "scripts", "hooks", "fact-guard.js"));
  assert.match(refusal("cat .trickster/dashboard.json"), /start token is the owner's/);
  assert.match(refusal("type .trickster\\dashboard-key"), /start token is the owner's/);
  assert.match(refusal("trickster dashboard --link --print"), /start token is the owner's/);
  assert.equal(refusal("trickster dashboard --address"), null);
});

test("guard: a POST without the key is refused, and /api/ping without the key shows no pid", { timeout: 60000 }, async (t) => {
  const p = project(t);
  const dashboard = await serve(t, p.main);
  const post = await ask(dashboard, "/api/stories", { method: "POST", body: {} });
  assert.equal(post.status, 403);
  assert.equal(json(post).code, "key");
  const ping = json(await ask(dashboard, "/api/ping?n=abc"));
  assert.equal(ping.app, "trickster-dashboard");
  assert.ok(!("pid" in ping) && !("main" in ping), "no pid or main without the key");
  assert.ok(json(await ask(dashboard, "/api/ping?n=abc", { token: TOKEN })).pid > 0, "the key shows it");
});

test("the ping proof is bound to the port: a relay on another port forwarding a nonce does not prove", { timeout: 60000 }, async (t) => {
  const http = require("node:http");
  const p = project(t);
  const dashboard = await serve(t, p.main);
  const real = dashboard.address().port;
  const relay = http.createServer((req, res) => {
    http.get({ host: "127.0.0.1", port: real, path: req.url, headers: { ...req.headers, host: `127.0.0.1:${real}` } }, (up) => { res.writeHead(up.statusCode); up.pipe(res); }).on("error", () => res.end());
  });
  await new Promise((resolve) => relay.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => { relay.closeAllConnections?.(); relay.close(resolve); }));
  const { ping } = require(path.join(ROOT, "scripts", "dashboard", "launch.js"));
  assert.equal((await ping(relay.address().port, 3000, TOKEN)), null, "the relay's answer carries the proof of the other port");
  assert.ok((await ping(real, 3000, TOKEN))?.pid > 0, "the dashboard itself proves");
});
