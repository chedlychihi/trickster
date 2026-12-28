// Dashboard lifecycle for this clone: verify identity, start or restart, and watch the pinned package.
const fs = require("node:fs");
const crypto = require("node:crypto");
const http = require("node:http");
const path = require("node:path");
const { loadConfig, withDefaults } = require("../lib/config");
const { stateDir, mainCheckout } = require("../lib/main-checkout");
const { readJson, writeJson } = require("../lib/artifacts");
const { pidAlive } = require("../lib/parent-watch");
const { createDashboard } = require("./server");
const { installCrashLog } = require("./crash-log");
const { ownsPort, provenOurs } = require("./port-owner");
const { choosePorts, lookupPorts, firstFound, noFree } = require("./ports");
const { scaled } = require("../lib/load-factor");
const { readKey, proofOf, same } = require("./key");

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function options(args) {
  const found = { restart: false, ensure: false, watcher: false, link: false, print: false, newKey: false, address: false, port: null };
  for (let at = 0; at < args.length; at += 1) {
    if (args[at] === "--restart") found.restart = true;
    else if (args[at] === "--watcher") found.watcher = true;
    else if (args[at] === "--ensure") found.ensure = true;
    else if (args[at] === "--link") found.link = true;
    else if (args[at] === "--print") found.print = true;
    else if (args[at] === "--new-key") found.newKey = true;
    else if (args[at] === "--address") found.address = true;
    else if (args[at] === "--port" && /^\d+$/.test(args[at + 1] || "") && Number(args[at + 1]) <= 65535) found.port = Number(args[++at]);
    else throw new Error(`unknown or incomplete option ${args[at]} (dashboard [--port N] [--restart | --ensure | --link [--print] | --new-key | --address])`);
  }
  if (found.print && !found.link) throw new Error("--print goes with --link (dashboard --link --print)");
  if (found.ensure && found.port !== null) throw new Error("--port goes with a start, not --ensure");
  if (found.address && (found.restart || found.ensure || found.link || found.newKey || found.watcher || found.port !== null)) throw new Error("--address goes alone (dashboard --address)");
  return found;
}

const getJson = (port, route, timeoutMs, headers = {}) => new Promise((resolve) => {
  const req = http.get({ host: "127.0.0.1", port, path: route, headers: { host: `127.0.0.1:${port}`, ...headers }, timeout: timeoutMs }, (res) => {
    let text = "";
    res.on("data", (chunk) => { text += chunk; });
    res.on("end", () => { try { resolve(JSON.parse(text)); } catch { resolve(null); } });
  });
  req.on("error", () => resolve(null));
  req.on("timeout", () => { req.destroy(); resolve(null); });
});

/**
 * The trickster dashboard answering on that port: { pid, main (its main checkout), version, code, sha, proven }, or null; `proven` is true
 * only on the HMAC path (the key was sent), false for an older dashboard that answered in full. The key goes only to a
 * port that proved it holds it (the HMAC of a fresh nonce under `key`, Spec value 7); a dashboard older than the key answers in full
 * at once and is sent nothing; one that cannot prove (a foreign server, no key yet) is null: not ours, never stopped.
 */
async function ping(port, timeoutMs = 1500, key = null) {
  const nonce = crypto.randomBytes(8).toString("hex");
  let answer = await getJson(port, `/api/ping?n=${nonce}`, timeoutMs);
  if (answer?.app !== "trickster-dashboard") return null;
  const proven = answer.pid === undefined;
  if (proven) {
    if (!key || typeof answer.proof !== "string" || !same(answer.proof, proofOf(key, `${nonce}:${port}`))) return null;
    answer = await getJson(port, `/api/ping?n=${nonce}`, timeoutMs, { "x-trickster-token": key });
    if (answer?.app !== "trickster-dashboard" || answer.pid === undefined) return null;
  }
  return { pid: answer.pid, main: answer.main ?? null, version: answer.version ?? null, code: answer.code ?? null, sha: answer.sha ?? null, proven };
}

const samePath = (a, b) => {
  const real = (file) => { try { return fs.realpathSync.native(file).toLowerCase(); } catch { return null; } };
  return Boolean(a && b) && real(a) !== null && real(a) === real(b);
};

/**
 * This clone's running dashboard: { pid, port, url, proven, stopWhy() } or null. The first of `ports` (ports.js lookup order, all asked
 * at once) whose answer names this main checkout; another clone's or a foreign answer is skipped, and so is one that did not prove the key
 * (the HMAC path) unless it is on a `loose` port (the record's or the explicit one) and `needProof` is off. Found is not yet stoppable: `stopWhy()` (port-owner.js, the one decision) is null only for a valid
 * pid that owns the listening socket, the answer being self-reported.
 */
async function findOurs({ record, lookup, main, key = null, wait = 1500, needProof = false }) {
  return firstFound(lookup.ports, async (at) => {
    const answer = await ping(at, at === record?.port ? wait : Math.min(wait, scaled(500)), key);
    if (!answer?.pid || answer.pid === process.pid || (!answer.proven && (needProof || !lookup.loose.has(at)))) return null;
    const proof = provenOurs(answer, { pid: answer.pid, port: at, main, same: samePath, owns: ownsPort });
    return proof.ours ? { pid: answer.pid, port: at, url: `http://127.0.0.1:${at}`, sha: answer.sha, stopWhy: proof.stopWhy, proven: answer.proven === true } : null;
  });
}

async function main(args, cwd = process.cwd()) {
  const opts = options(args);
  const root = require("../../hooks/pinned.js").gitPaths(cwd)?.top || cwd;
  const config = loadConfig(root) || withDefaults({});
  const wm = require("../lib/workflow-mode");
  const mode = opts.ensure ? wm.currentMode(root, config) : null;
  // --restart: Away on, or its time ran out unseen (#448); --ensure (session start) runs during Away, held only after it ran out
  const held = opts.restart ? wm.awayHold(root, config, "restart") : opts.ensure && mode !== "Away" && wm.awayHold(root, config, "restart");
  if (held) throw new Error(held);
  const dir = stateDir(root, { config });
  if (!dir) throw new Error(`not in a git checkout: ${root}`);
  if (opts.ensure) {
    const done = await require("./ensure").ensureDashboard({ main: mainCheckout(root), state: dir, mode, code: require("../../hooks/pinned.js").inspect(mainCheckout(root)), port: config.dashboard.port });
    console.log(done.line);
    return done.action === "failed" ? 1 : 0;
  }
  const pidFile = path.join(dir, "dashboard.json");
  const running = readJson(pidFile, null, { warn: () => {} });
  const where = { opts, config, record: running?.pid && pidAlive(running.pid) ? running : null, root: mainCheckout(root) }; // a dead pid file names no port
  // a late answer is waited for as orchestrate.js does; only --address needs the key proved
  let found = await findOurs({ record: where.record, lookup: lookupPorts(where), main: where.root, key: readKey(dir), wait: opts.link || opts.newKey ? 20000 : 1500, needProof: opts.address });
  if (opts.address) {
    console.log(found ? `http://127.0.0.1:${found.port}/` : "trickster dashboard: no dashboard of this clone is running");
    return found ? 0 : 1;
  }
  if (opts.link || opts.newKey) return require("./key-cli")[opts.link ? "link" : "newKey"]({ dir, found, print: opts.print, record: running });
  // #1208: a start from the verified pinned copy takes over a dashboard still on another pin, never one on this pin
  const mine = found?.sha && !opts.restart ? require("./self-update").runningSha(where.root) : null;
  const takeOver = Boolean(mine && found.sha !== mine && !wm.awayHold(root, config, "restart") && !(await found.stopWhy()));
  if (found && opts.restart) {
    const why = await found.stopWhy();
    if (why) { process.stderr.write(`dashboard: the one answering on port ${found.port} is not stopped: ${why}\n`); return 1; }
  }
  if (found) {
    if (!opts.restart && !takeOver) {
      console.log(`trickster dashboard: already running at ${found.url} (pid ${found.pid})\n  --restart replaces it; --link opens it in your browser with the key`);
      return 0;
    }
    try { process.kill(found.pid); } catch (error) { if (error.code !== "ESRCH") throw error; }
    for (const end = Date.now() + 10000; pidAlive(found.pid); await pause(100)) {
      if (Date.now() > end) throw new Error(`the running dashboard (pid ${found.pid}) did not stop`);
    }
  }
  const log = installCrashLog({ file: path.join(dir, "logs", "dashboard.log") });
  const sha = opts.watcher ? require("./self-update").runningSha(mainCheckout(root)) : null;
  // --port or dashboard.port alone, else this clone's own port and the next ones (ports.js); a taken or reserved port goes to the next
  const list = choosePorts({ ...where, record: found });
  let dashboard, url;
  for (const at of list) {
    dashboard = createDashboard({ root, port: at, sha });
    try { url = await dashboard.listen(); break; } catch (error) {
      await dashboard.close();
      if (list.length === 1 && ["EADDRINUSE", "EACCES"].includes(error.code)) {
        const why = `port ${at} ${error.code === "EACCES" ? "is reserved or not allowed on this PC" : "is taken by another program"}: --port <N> or dashboard.port in trickster.config.json`;
        log(`not started: ${why}`);
        process.stderr.write(`trickster dashboard: ${why}\n`);
        return 1;
      }
      if (list.length === 1 || !["EADDRINUSE", "EACCES"].includes(error.code)) throw error;
    }
  }
  if (!url) {
    log(`not started: ${noFree(list)}`);
    process.stderr.write(`${noFree(list)}\n`);
    return 1;
  }
  const port = dashboard.address().port;
  writeJson(pidFile, { pid: process.pid, port, url, startedAt: new Date().toISOString() });
  // The pid file goes with this process, unless a restart already wrote its own
  const ours = () => readJson(pidFile, null, { warn: () => {} })?.pid === process.pid;
  process.on("exit", () => { try { if (ours()) fs.rmSync(pidFile, { force: true }); } catch { /* exiting: nothing left to tell */ } });
  let stopWatcher = () => {}, stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    try { await stopWatcher(); } finally { await dashboard.close(); process.exitCode = 0; }
  };
  for (const signal of ["SIGINT", "SIGTERM", "SIGBREAK"]) process.on(signal, stop);
  if (opts.watcher) { stopWatcher = await startWatcher(root, mainCheckout(root), sha); if (stopping) await stopWatcher(); }
  console.log(`trickster dashboard: ${url}\n  Ctrl+C stops it; trickster dashboard --restart replaces it; trickster dashboard --link opens it so this browser can make changes`);
  return 0;
}

/** `story watch` as this dashboard's child (it ends when this process is gone: pid or start changed), and the pin followed */
async function startWatcher(root, main, sha) {
  // dashboard and watcher both stay at normal priority: below normal on a busy PC the dashboard neither started within
  // 90 s nor answered its ping in time (ensure keeps or replaces by that ping), and the watcher never claimed its pid file (#452)
  const { PARENT_ENV } = require("../lib/parent-watch");
  const env = { ...require("../lib/background").backgroundEnv(), [PARENT_ENV]: String(process.pid), TRICKSTER_PARENT_START: await require("../lib/process-start").ownStart() };
  const child = require("node:child_process").spawn(process.execPath, [path.join(__dirname, "..", "..", "bin", "trickster.js"), "story", "watch"], { cwd: root, env, stdio: "ignore", windowsHide: true });
  let closed = false;
  child.once("close", () => { closed = true; });
  child.on("error", () => {});
  require("../lib/background").atNormal(child);
  child.unref();
  const timer = require("./self-update").watchPin({ main, running: sha });
  return () => {
    clearInterval(timer);
    if (closed || child.exitCode !== null || child.signalCode !== null) return;
    return new Promise((resolve) => { child.once("close", resolve); child.kill(); });
  };
}

module.exports = { main, options, ping };
