// `trickster dashboard --link [--print]` and `--new-key` (docs/specs/dashboard-key.md, Spec values 3 and 8; story #900). Both talk only to
// the running dashboard that proved it holds the key (launch.js `findOurs`: `proven`, the HMAC path only); an older dashboard, a late or silent
// one and a missing key file change nothing and exit 1; neither command prints the key.
// The browser is opened by the system's opener, or by the node script named in TRICKSTER_OPEN with the link as its argument (tests only).
const http = require("node:http");
const { spawn } = require("node:child_process");
const { putBack } = require("../lib/own-temp"); // #920: the browser outlives this command
const { pidAlive } = require("../lib/parent-watch");
const { readKey, writeKey, fresh } = require("./key");

const NONE = "trickster dashboard: no dashboard of this clone is running (or none proved it holds this clone's key). Start it with: trickster dashboard";
const OLD = "trickster dashboard: an older dashboard is running: trickster dashboard --restart (nothing was changed)";
const UNPROVEN = "trickster dashboard: a dashboard is running but did not prove it holds this clone's key (it answers late, or the key file is missing): nothing was changed. Try again, or: trickster dashboard --restart";

/** Does something answer on `port` as the dashboard, or time out? (it may still be starting or busy) */
const answers = (port) => new Promise((resolve) => {
  const req = http.get({ host: "127.0.0.1", port, path: "/api/ping", headers: { host: `127.0.0.1:${port}` }, timeout: 20000 }, (res) => {
    let text = "";
    res.on("data", (chunk) => { text += chunk; });
    res.on("end", () => { try { resolve(JSON.parse(text).app === "trickster-dashboard"); } catch { resolve(false); } });
  });
  req.on("error", () => resolve(false));
  req.on("timeout", () => { req.destroy(); resolve(true); });
});
/** The line that stops a command: an older dashboard, or one that is there and not proven; null when the dashboard is proven or none runs */
async function stop({ found, record }) {
  if (found) return found.proven ? null : OLD;
  const alive = Boolean(record?.pid) && pidAlive(record.pid);
  return alive || (record?.port ? await answers(record.port) : false) ? UNPROVEN : null; // only the port its pid file names, never the configured one
}

/** One JSON POST to the dashboard on `port` with the key → { status, json } or null when nothing answers */
function postJson(port, route, body, key) {
  const data = JSON.stringify(body);
  return new Promise((resolve) => {
    const req = http.request({ host: "127.0.0.1", port, path: route, method: "POST", agent: false, timeout: 10000,
      headers: { host: `127.0.0.1:${port}`, "content-type": "application/json", "content-length": Buffer.byteLength(data), "x-trickster-token": key } }, (res) => {
      let text = "";
      res.on("data", (chunk) => { text += chunk; });
      res.on("end", () => { let json = null; try { json = JSON.parse(text); } catch { json = null; } resolve({ status: res.statusCode, json }); });
    });
    req.on("error", () => resolve(null));
    req.on("timeout", () => req.destroy());
    req.end(data);
  });
}

/** Opens `url` in the default browser (argument arrays, never a shell; the `#` and `&` of a link stay as they are) */
function openUrl(url, env = process.env) {
  const [file, args] = env.TRICKSTER_OPEN ? [process.execPath, [env.TRICKSTER_OPEN, url]]
    : process.platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]] : [process.platform === "darwin" ? "open" : "xdg-open", [url]];
  return new Promise((resolve) => {
    const child = spawn(file, args, { stdio: "ignore", windowsHide: true, detached: !env.TRICKSTER_OPEN, env: putBack({ ...env }) });
    child.on("error", () => resolve(false));
    child.on("close", (status) => resolve(status === 0));
    if (!env.TRICKSTER_OPEN) { child.unref(); setTimeout(() => resolve(true), 500); }
  });
}

async function link({ dir, found, print, record, port }) {
  const why = await stop({ found, record });
  if (why) { console.log(why); return 1; }
  if (!found) { console.log(NONE); return 1; }
  const key = readKey(dir);
  const made = key ? await postJson(found.port, "/api/key/code", {}, key) : null;
  if (made?.status !== 200 || !made.json?.code) { console.log("trickster dashboard: the running dashboard did not give a link (trickster dashboard --restart replaces it)"); return 1; }
  const url = `http://127.0.0.1:${found.port}/#code=${made.json.code}`;
  if (print) { console.log(url); return 0; }
  if (!(await openUrl(url))) { console.log("trickster dashboard: the browser did not open; print the link instead: trickster dashboard --link --print"); return 1; }
  console.log("Opened the dashboard in your browser");
  return 0;
}

async function newKey({ dir, found, record, port }) {
  const why = await stop({ found, record });
  if (why) { console.log(why); return 1; }
  const old = readKey(dir), next = fresh();
  writeKey(dir, next); // the file first; the old key is put back if the dashboard does not take the new one
  if (found && old) { // the running, proven dashboard is told with the old key: from then on the old key is refused
    const told = await postJson(found.port, "/api/key/new", { key: next }, old);
    if (told?.status !== 200) { writeKey(dir, old); console.log("trickster dashboard: the running dashboard did not take the new key; nothing was changed (trickster dashboard --restart replaces it)"); return 1; }
  }
  console.log(`A new dashboard key is written. Every browser needs the link again: trickster dashboard --link${found ? "" : " (once a dashboard runs)"}`);
  return 0;
}

module.exports = { link, newKey, openUrl };
