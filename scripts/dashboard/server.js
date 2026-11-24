// The dashboard's web server (spec "Who can do what", "Screens"): plain Node http on 127.0.0.1 only (no auth: local
// only). Every request must name this server as its Host (127.0.0.1:<port> or localhost:<port>: a website cannot reach
// it through DNS rebinding), a request from another page's Origin is refused, and every POST carries the token made at
// this start (x-trickster-token) with a JSON body. 403 for each. The POSTs only add or move stories: no route approves a
// command or changes an approval (those are typed in the user's own terminal). Pages are drawn here from the state
// (data.js) and the page registry: the core pages and the project's extension pages. Tests: test/phase6-dashboard.test.js.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { loadConfig, withDefaults } = require("../lib/config");
const { ghAsync } = require("../lib/gh");
const { mainCheckout } = require("../lib/main-checkout");
const { addStory } = require("../story/stories");
const { typedSet } = require("../story/typed-set");
const { esc } = require("./html");
const { loadRegistry } = require("./registry");
const { readState, versionOf, RUN_ID } = require("./data");
const { shell } = require("./shell");
const { boardPage, storyPage } = require("./board");
const { todoPage, todayPage } = require("./lists");
const { checksPage, runsPage, runPage } = require("./checks");
const { runningPage } = require("./running");
const { codexPage, changesPage } = require("./codex");

const ASSETS = { "look.css": "text/css; charset=utf-8", "client.js": "text/javascript; charset=utf-8" };
const BODY_MAX = 16 * 1024;
const POST_ROUTES = ["/api/stories", "/api/stories/<id>/stage"];
const CORE_PAGES = { "": ["Board", boardPage], todo: ["To-do list", todoPage], today: ["Today", todayPage], checks: ["Checks", checksPage], runs: ["Runs", runsPage], running: ["Running now", runningPage], codex: ["Codex inbox", codexPage] };

/** This PC's GitHub login through gh's own login, or "" */
const ghLogin = (root) => ghAsync(["api", "user", "--jq", ".login"], { cwd: root }).then((out) => (out ?? "").trim());

const refusal = (status, message) => Object.assign(new Error(message), { status });

/** The JSON object of a POST; 413 past BODY_MAX (the rest is read and dropped, so the client gets the answer), 400 else */
function readBody(req) {
  return new Promise((resolve, reject) => {
    let text = "";
    let tooBig = false;
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      if (tooBig) return;
      text += chunk;
      if (text.length > BODY_MAX) { tooBig = true; text = ""; reject(refusal(413, "Body too large")); req.resume(); }
    });
    req.on("end", () => {
      if (tooBig) return;
      let body;
      try { body = text ? JSON.parse(text) : {}; } catch { return reject(refusal(400, "Not JSON")); }
      if (body === null || typeof body !== "object" || Array.isArray(body)) return reject(refusal(400, "A JSON object only"));
      resolve(body);
    });
    req.on("error", reject);
  });
}

function createDashboard({ root, port = null, host = "127.0.0.1", token = crypto.randomBytes(24).toString("hex"), user, now = Date.now } = {}) {
  const config = loadConfig(root) || withDefaults({});
  const registry = loadRegistry(root, config);
  const listenPort = port ?? config.dashboard.port;
  let login = user ?? "";
  let server = null;

  const send = (res, status, body, type = "application/json; charset=utf-8") => {
    res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff", "x-frame-options": "DENY",
      "content-security-policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'" });
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  };
  const page = (res, status, title, active, body, state) => send(res, status, shell({ title, active, body, registry, state, token, user: login }), "text/html; charset=utf-8");

  const own = () => [`127.0.0.1:${server.address().port}`, `localhost:${server.address().port}`];
  const sameHost = (req) => own().includes(String(req.headers.host || "").toLowerCase());
  const foreignOrigin = (req) => req.headers.origin !== undefined && !own().map((one) => `http://${one}`).includes(String(req.headers.origin).toLowerCase());
  const tokenOk = (req) => {
    const given = Buffer.from(String(req.headers["x-trickster-token"] || ""));
    const known = Buffer.from(token);
    return given.length === known.length && crypto.timingSafeEqual(given, known);
  };

  function get(req, res, parts) {
    const [name, id, more] = parts;
    if (name === "assets" && Object.hasOwn(ASSETS, id ?? "") && !more) return send(res, 200, fs.readFileSync(path.join(__dirname, "assets", id), "utf8"), ASSETS[id]);
    // pid and main checkout: a launcher trusts (or stops) only the dashboard its own pid file names
    if (name === "api" && id === "ping" && !more) return send(res, 200, { app: "trickster-dashboard", pid: process.pid, main: mainCheckout(root) });
    const state = readState(root, { now: now() });
    if (name === "api" && id === "version" && !more) return send(res, 200, { version: versionOf(state.store.dir) });
    if (parts.length <= 1 && Object.hasOwn(CORE_PAGES, name ?? "")) {
      const [title, draw] = CORE_PAGES[name ?? ""];
      return page(res, 200, title, `/${name ?? ""}`, draw(state, registry), state);
    }
    if (name === "story" && /^\d+$/.test(id || "") && !more) {
      const panel = storyPage(state, registry, Number(id));
      // the Board stays; the story is a panel over it (Close is a plain link, so it works without script)
      const body = panel && `${CORE_PAGES[""][1](state, registry)}<aside class="story-panel" data-story-panel="${id}" aria-label="Story #${id}"><a class="panel-close" href="/" data-panel-close>Close</a>${panel}</aside>`;
      return body ? page(res, 200, `#${id}`, "/", body, state) : page(res, 404, "Not found", "", `<p class="empty">No story #${esc(id)}.</p>`, state);
    }
    if (name === "codex" && /^\d+$/.test(id || "") && more === "changes" && parts.length === 3) {
      const body = changesPage(state, Number(id));
      return page(res, body ? 200 : 404, `Codex changes #${id}`, "/codex", body || '<p class="empty">No such Codex job.</p>', state);
    }
    if (name === "runs" && RUN_ID.test(id || "") && !more) {
      const body = runPage(state, id);
      return body ? page(res, 200, `Run ${id}`, "/runs", body, state) : page(res, 404, "Not found", "/runs", `<p class="empty">No run ${esc(id)}.</p>`, state);
    }
    const extension = name === "x" && !more ? registry.pages.find((one) => one.slug === id && !one.problem) : null;
    if (extension) {
      try {
        return page(res, 200, extension.name, `/x/${extension.slug}`, String(extension.render({ state, stories: state.list.items, config, root, esc }) ?? ""), state);
      } catch (error) {
        return page(res, 500, extension.name, `/x/${extension.slug}`, `<section class="card problems"><p>The page extension ${esc(extension.name)} failed: ${esc(String(error?.message || error).split("\n")[0])}</p></section>`, state);
      }
    }
    return page(res, 404, "Not found", "", '<p class="empty">No such page.</p>', state);
  }

  async function post(req, res, parts) {
    if (!tokenOk(req)) return send(res, 403, { error: "This button needs the dashboard's start token: reload the page" });
    if (!/^application\/json\b/i.test(String(req.headers["content-type"] || ""))) return send(res, 415, { error: "A JSON body only" });
    const body = await readBody(req);
    const store = readState(root, { now: now() }).store;
    let result = null;
    if (parts.join("/") === "api/stories") result = store.change((list) => addStory(list, { text: String(body.text ?? ""), stage: "inbox" }, { by: "you", now: now() }));
    else if (parts[0] === "api" && parts[1] === "stories" && /^\d+$/.test(parts[2] || "") && parts[3] === "stage" && parts.length === 4) {
      // the same gate as `trickster story set` (a fact-decided stage refused, the story rules); no force from a page
      result = typedSet(store, parts[2], { stage: String(body.stage ?? "") }, { by: "you", now: now() });
    }
    if (!result) return send(res, 404, { error: "Not found" });
    return send(res, result.status, result.error ? { error: result.error } : { status: result.status, item: { id: result.item.id, stage: result.item.stage } });
  }

  async function route(req, res) {
    let parts;
    try { parts = new URL(req.url, "http://dashboard").pathname.split("/").filter(Boolean).map(decodeURIComponent); } catch { return send(res, 400, { error: "Bad path" }); }
    if (!sameHost(req)) return send(res, 403, { error: "Open the dashboard at its own address (127.0.0.1 or localhost)" });
    if (foreignOrigin(req)) return send(res, 403, { error: "Requests from another page are refused" });
    if (req.method === "GET" || req.method === "HEAD") return get(req, res, parts);
    if (req.method === "POST") return post(req, res, parts);
    return send(res, 405, { error: "Method not allowed" });
  }

  return {
    token, postRoutes: POST_ROUTES, registry,
    listen() {
      return new Promise((resolve, reject) => {
        server = http.createServer((req, res) => route(req, res).catch((error) => { if (!res.headersSent) send(res, error.status || 500, { error: error.message }); }));
        server.once("error", reject);
        server.listen(listenPort, host, () => {
          if (user === undefined) ghLogin(root).then((found) => { login = found; });
          resolve(`http://${host}:${server.address().port}/`);
        });
      });
    },
    address: () => server?.address() || null,
    get url() { return server ? `http://${host}:${server.address().port}/` : null; },
    close() {
      return new Promise((resolve) => { if (!server) return resolve(); server.closeAllConnections?.(); server.close(() => resolve()); });
    },
  };
}

module.exports = { createDashboard };
