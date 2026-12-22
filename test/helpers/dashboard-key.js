// The dashboard's key in tests (docs/specs/dashboard-key.md, story #900). One key per clone in <state>/dashboard-key (24
// random bytes as hex); a test that starts a dashboard on a project writes its own known key first (`writeKey`), so the
// page's buttons and the POST helpers send it. `fullPing` is the launcher's proof of identity (Spec value 7): a nonce,
// the HMAC-SHA256 of it under the key (hex), and only then the key in the x-trickster-token header. `fakeOpener` stands in
// for the browser: TRICKSTER_OPEN names a node script that logs the link it is given (never a real browser).
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT } = require("./project");

const KEY = "0123456789abcdef0123456789abcdef0123456789abcdef"; // trickster: allow-secret (a fixed test value, 24 bytes of hex)
const OTHER_KEY = "fedcba9876543210fedcba9876543210fedcba9876543210"; // trickster: allow-secret (a fixed test value)
const CLI = path.join(ROOT, "bin", "trickster.js");
const stateOf = (root) => require(path.join(ROOT, "scripts", "lib", "main-checkout.js")).stateDir(root);
const keyFile = (root) => path.join(stateOf(root), "dashboard-key");
function writeKey(root, key = KEY) {
  fs.mkdirSync(stateOf(root), { recursive: true });
  fs.writeFileSync(keyFile(root), `${key}\n`);
  return key;
}
const readKey = (root) => { try { return fs.readFileSync(keyFile(root), "utf8").trim(); } catch { return null; } };
const proofOf = (key, nonce, port) => crypto.createHmac("sha256", key).update(`${nonce}:${port}`).digest("hex"); // bound to the port that answers (#1065)

/** One GET on 127.0.0.1 → { status, headers, body, json } or null when nothing answers */
function get(port, route, headers = {}) {
  return new Promise((resolve) => {
    const req = http.get({ host: "127.0.0.1", port, path: route, headers: { host: `127.0.0.1:${port}`, ...headers }, timeout: 20000 }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { body += chunk; });
      res.on("end", () => { let json = null; try { json = JSON.parse(body); } catch { /* not JSON */ } resolve({ status: res.statusCode, headers: res.headers, body, json }); });
    });
    req.on("error", () => resolve(null));
    req.on("timeout", () => { req.destroy(); resolve(null); });
  });
}

/** One JSON POST as the page's own fetch makes it (own Host and Origin unless `origin` is given) → { status, json, body } */
function post(port, route, body, { key, origin = `http://127.0.0.1:${port}`, headers = {} } = {}) {
  const data = JSON.stringify(body ?? {});
  return new Promise((resolve, reject) => {
    const req = http.request({ host: "127.0.0.1", port, path: route, method: "POST", agent: false, timeout: 20000,
      headers: { host: `127.0.0.1:${port}`, origin, "content-type": "application/json", "content-length": Buffer.byteLength(data), "sec-fetch-site": "same-origin", ...(key ? { "x-trickster-token": key } : {}), ...headers } }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => { text += chunk; });
      res.on("end", () => { let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ } resolve({ status: res.statusCode, json, body: text }); });
    });
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("no answer")));
    req.end(data);
  });
}

/** The full ping the launcher gets: nonce, proof checked against `key`, then the key sent; null when the port does not prove it holds the key.
 * A dashboard older than this feature answers the plain ping in full (Spec value 9): that answer is taken as it is */
async function fullPing(port, key) {
  const nonce = crypto.randomBytes(8).toString("hex");
  const first = await get(port, `/api/ping?n=${nonce}`);
  if (first?.json?.app !== "trickster-dashboard") return null;
  if (first.json.pid !== undefined) return first.json;
  if (!key || first.json.proof !== proofOf(key, nonce, port)) return null;
  return (await get(port, `/api/ping?n=${nonce}`, { "x-trickster-token": key }))?.json ?? null;
}

/** The full ping of the dashboard on `port`, with the key of the clone `root` (read now: the dashboard may have written it just before) */
const pingOf = (port, root) => fullPing(port, readKey(root));

/** A fake browser: { env, urls() } where env names the opener script (it appends each link it is given to a log) */
function fakeOpener(dir) {
  const file = path.join(dir, "fake-opener.js"), log = path.join(dir, "fake-opener.log");
  fs.writeFileSync(file, `require("node:fs").appendFileSync(${JSON.stringify(log)}, process.argv.slice(2).join(" ") + "\\n");\n`);
  return { env: { TRICKSTER_OPEN: file }, urls: () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").split("\n").filter(Boolean) : []) };
}

/** `trickster dashboard <args>` in a project, never opening a real browser (the fake opener is always named) */
function cli(cwd, args, env = {}) {
  const run = spawnSync(process.execPath, [CLI, "dashboard", ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, TRICKSTER_OPEN: path.join(cwd, "no-opener.js"), ...env } });
  return { status: run.status, out: `${run.stdout}${run.stderr}`, stdout: run.stdout };
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Polls with a deadline: the first truthy value of check(), else throws naming what was waited for */
async function until(check, what, ms = 30000) {
  for (const end = Date.now() + ms; Date.now() < end; await pause(100)) { const value = await check(); if (value) return value; }
  throw new Error(`timed out waiting for ${what}`);
}

/** `trickster dashboard --port 0` in the background → { child, output(), exited, record }: record() waits for its pid file { pid, port }; killed after the test, also when it fails */
function spawnDashboard(t, main, args = []) {
  const child = spawn(process.execPath, [CLI, "dashboard", "--port", "0", ...args], { cwd: main, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  child.stdout.on("data", (chunk) => { out += chunk; });
  child.stderr.on("data", (chunk) => { out += chunk; });
  const exited = new Promise((resolve) => child.on("exit", (code) => resolve(code)));
  t.after(async () => { try { child.kill(); } catch { /* gone */ } if (child.exitCode === null && child.signalCode === null) await exited; });
  const file = path.join(stateOf(main), "dashboard.json");
  const record = () => until(() => { try { const now = JSON.parse(fs.readFileSync(file, "utf8")); return now.pid === child.pid ? now : null; } catch { return null; } }, "the dashboard's pid file");
  return { child, output: () => out, exited, record };
}

module.exports = { until, spawnDashboard, KEY, OTHER_KEY, CLI, stateOf, keyFile, writeKey, readKey, proofOf, get, post, fullPing, pingOf, fakeOpener, cli };
