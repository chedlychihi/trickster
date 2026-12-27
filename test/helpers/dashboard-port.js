// Helpers of the journeys dashboard-port (docs/specs/two-projects-on-one-pc-each-get-a-dashbo.md, #1065): real CLI runs of
// the dashboard command in temp clones on a test range (the env knob), never 7777-8776 (a preload tripwire), every child stopped.
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, project } = require("./project");

const CLI = path.join(ROOT, "bin", "trickster.js");

// node runs t.after hooks in the order registered, and project() registers the folder's removal. A stop registered later finds an
// emptied folder and stops nothing, so the helper owns the order: one stop hook per test, registered before its first clone.
const cleanups = new WeakMap();
function stopsOf(t) {
  let stops = cleanups.get(t);
  if (!stops) { cleanups.set(t, (stops = [])); t.after(async () => { for (const stop of stops.splice(0)) await stop(); }); }
  return stops;
}
/** Run `stop` before any clone of this test is removed */
const atCleanup = (t, stop) => { stopsOf(t).push(stop); };

/** A temp clone whose dashboards (ensured, detached, their story watch) are swept before its folder goes */
function clone(t, config) {
  let p;
  atCleanup(t, () => { if (p && fs.existsSync(p.dir)) try { require(path.join(ROOT, "scripts", "codex", "sweep.js")).sweep(p.dir); } catch { /* a later cleanup still runs */ } });
  p = project(t, { config });
  return p;
}
const TRIPWIRE = path.join(__dirname, "range-tripwire.js");
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const listening = (port) => new Promise((resolve, reject) => {
  const server = net.createServer().once("error", reject).listen(port, "127.0.0.1", () => resolve(server));
});
const closed = (server) => new Promise((resolve) => server.close(resolve));

/** A base port with `count` free ports after it (found, then released) */
async function freeBase(count = 30) {
  for (let tries = 0; tries < 50; tries += 1) {
    const base = randomBase();
    const held = [];
    try { for (let at = 0; at < count; at += 1) held.push(await listening(base + at)); return base; } catch { /* taken: another block */ } finally { await Promise.all(held.map(closed)); }
  }
  throw new Error("no free block of ports");
}

/** Hold these ports with plain servers (a foreign program) until the test ends; `seen` lists the requests they got */
async function hold(t, ports, { answer = () => "not a dashboard" } = {}) {
  const seen = [];
  const servers = [];
  const closeAll = () => Promise.all(servers.map((server) => { server.closeAllConnections?.(); return closed(server); }));
  try {
    for (const port of ports) {
      const server = http.createServer((req, res) => {
        seen.push({ port, url: req.url, token: req.headers["x-trickster-token"] });
        const body = answer(req);
        res.end(typeof body === "string" ? body : JSON.stringify(body));
      });
      await new Promise((resolve, reject) => server.once("error", reject).listen(port, "127.0.0.1", resolve));
      servers.push(server);
    }
  } catch (error) { await closeAll(); throw error; } // a server left listening keeps the test file from ending
  t.after(closeAll);
  return seen;
}

const randomBase = () => 20000 + Math.floor(Math.random() * 20000);

/** Hold `count` ports in a row and return the first: a taken one picks another block, so nothing can grab it in between */
async function holdFree(t, count = 1, { pick = randomBase, ...options } = {}) {
  for (let tries = 0; tries < 50; tries += 1) {
    const base = pick();
    try { await hold(t, Array.from({ length: count }, (_, at) => base + at), options); return base; }
    catch (error) { if (!["EADDRINUSE", "EACCES"].includes(error.code)) throw error; }
  }
  throw new Error("no free block of ports");
}

const env = ({ base, span = 1000, eacces = "" }) => ({ ...process.env, TRICKSTER_DASHBOARD_PORT_BASE: String(base), TRICKSTER_DASHBOARD_PORT_SPAN: String(span),
  NODE_OPTIONS: `--require "${TRIPWIRE.replace(/\\/g, "/")}"`, TEST_EACCES_PORT: String(eacces) });

const recordOf = (p) => { try { return JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", "dashboard.json"), "utf8")); } catch { return null; } };

async function until(check, what, ms = 30000) {
  for (const end = Date.now() + ms; Date.now() < end; await pause(100)) { const value = check(); if (value) return value; }
  throw new Error(`timed out waiting for ${what}`);
}

/** The dashboard command as a long-running child in clone `p`; stopped by the test's cleanup, or by `stop()` */
function start(t, p, args, range) {
  const child = spawn(process.execPath, [CLI, "dashboard", ...args], { cwd: p.main, env: env(range), windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let out = "", stdout = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => { out += chunk; });
  child.stdout.on("data", (chunk) => { stdout += chunk; });
  const exited = new Promise((resolve) => child.on("exit", (code) => resolve(code)));
  const stop = async () => { try { child.kill(); } catch { /* gone */ } await exited; };
  atCleanup(t, stop); // p came from clone(t), so this runs before its folder is removed
  const port = () => { const record = recordOf(p); return record?.pid === child.pid ? record.port : null; };
  let code = null;
  exited.then((status) => { code = status; });
  // a start that ended without a pid file fails at once with its output, never after a long wait
  const up = () => until(() => { const found = port(); if (!found && code !== null) throw new Error(`the dashboard exited (${code}) before its pid file: ${out.trim()}`); return found; }, "the dashboard's pid file");
  return { child, exited, stop, output: () => out, stdout: () => stdout, port, up };
}

/** One run to its end: { status, out (stdout then stderr), stdout } */
function run(p, args, range) {
  const done = spawnSync(process.execPath, [CLI, "dashboard", ...args], { cwd: p.main, env: env(range), encoding: "utf8", windowsHide: true, timeout: 90000 });
  return { status: done.status, out: `${done.stdout}${done.stderr}`, stdout: done.stdout };
}

module.exports = { CLI, freeBase, hold, holdFree, env, recordOf, until, start, run, clone, atCleanup, pause };
