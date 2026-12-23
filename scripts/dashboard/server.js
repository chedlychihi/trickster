// Loopback dashboard server. Enforce Host and Origin on every request and the clone key on every keyed write.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { loadConfig, withDefaults } = require("../lib/config");
const { mainCheckout, stateDir } = require("../lib/main-checkout");
const { logTo } = require("./crash-log");
const { idea } = require("../story/inbox");
const { typedSet } = require("../story/typed-set");
const { openStore } = require("../story/store");
const { ensureKey, writeKey, proofOf, same, createCodes, fresh, SHAPE } = require("./key");
const { esc } = require("./html");
const { loadRegistry } = require("./registry");
const { readState, unparented } = require("./data");
const { GAP_MS, createStateCache, versionIn } = require("./state-cache");
const { newPage } = require("./new/page");
const { boardExtras } = require("./new/state");
const { createParts } = require("./parts");
const { createEvents } = require("./events");
const { action, askHold } = require("./actions");
const { createPrs } = require("./prs");
const { panelAction, bodyCap, pictureFile } = require("./actions-panel");
const { readReport } = require("./reports");
const { renderMarkdown } = require("./markdown");
const { ROUTES, rightOf } = require("./routes");
const { stateData } = require("./rows");
const { newState } = require("./numbers");
const { storyData } = require("./story-data");
const { fileDiff } = require("./story-codex");

const ASSETS = { "app.js": "text/javascript; charset=utf-8", "app.css": "text/css; charset=utf-8", "rows.js": "text/javascript; charset=utf-8" };
const REDIRECTS = { "/todo": "/", "/changes": "/", "/runs": "/checks", "/sweep": "/", "/inbox": "/", "/new/inbox": "/", "/codex": "/?f=codex" };
const BODY_MAX = 16 * 1024;
const POST_ROUTES = ROUTES.filter((one) => one.method === "POST").map((one) => one.path); // the table of addresses (routes.js)

const refusal = (status, message) => Object.assign(new Error(message), { status });

/** The JSON object of a POST; 413 past max (the rest is read and dropped, so the client gets the answer), 400 else */
function readBody(req, max = BODY_MAX) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooBig = false;
    req.on("data", (chunk) => {
      if (tooBig) return;
      chunks.push(chunk);
      size += chunk.length;
      if (size > max) { tooBig = true; chunks.length = 0; reject(refusal(413, "Body too large")); req.resume(); }
    });
    req.on("end", () => {
      if (tooBig) return;
      const text = Buffer.concat(chunks).toString("utf8");
      let body;
      try { body = text ? JSON.parse(text) : {}; } catch { return reject(refusal(400, "Not JSON")); }
      if (body === null || typeof body !== "object" || Array.isArray(body)) return reject(refusal(400, "A JSON object only"));
      resolve(body);
    });
    req.on("error", reject);
  });
}

function createDashboard({ root, port = null, host = "127.0.0.1", now = Date.now, tickMs = 1000, pingMs = 15000, prsEveryMs = 60000, rebuildGapMs = GAP_MS, sha = null } = {}) {
  const config = loadConfig(root) || withDefaults({});
  const registry = loadRegistry(root, config);
  if (!Number.isInteger(port)) throw new Error("createDashboard needs the port to listen on (scripts/dashboard/ports.js chooses it, never null)");
  let server = null;
  // The open PRs' CI state (GitHub PR read): read at start, then every 60 s only while a stream is open
  const prs = createPrs({ root, everyMs: prsEveryMs, now });
  // One state per change (state-cache.js); a copy per request, as the query and the PR list differ. A new PR read starts a new drawn Map.
  const cache = createStateCache({ root, now, gapMs: rebuildGapMs, build: () => readState(root, { now: now() }) });
  const read = (options) => {
    const entry = cache.get(options), list = prs.list();
    if (entry.prs !== list) { entry.prs = list; entry.drawn = new Map(); }
    return Object.assign({}, entry.state, { prs: list, drawn: entry.drawn });
  };
  const parts = createParts({ root, config, registry });
  const dir = stateDir(root, { config });
  let key = dir ? ensureKey(dir) : fresh(); // a folder that is no checkout: a key of this run only
  const codes = createCodes({ now });
  const boot = crypto.randomBytes(8).toString("hex"); // the page and the stream's id of this start: a new one tells an open page to reload
  const log = dir ? logTo({ file: path.join(dir, "logs", "dashboard.log") }) : () => {};
  // Read once; the tag names the version, so a browser keeps its copy until another version (or another asset) answers
  const assets = new Map(Object.keys(ASSETS).map((name) => {
    const body = fs.readFileSync(path.join(__dirname, ...(name === "rows.js" ? [] : ["assets"]), name), "utf8"); // rows.js is read by the server and the page
    return [name, { body, etag: `"${require("../../package.json").version}-${crypto.createHash("sha256").update(body).digest("hex").slice(0, 16)}"` }];
  }));
  const events = createEvents({ read, snapshot: parts.snapshot, version: versionIn, boot, tickMs, pingMs, onOpen: prs.open, onIdle: prs.idle });

  const send = (res, status, body, type = "application/json; charset=utf-8", headers = {}) => {
    res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff", "x-frame-options": "DENY",
      "content-security-policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'", ...headers });
    res.end(typeof body === "string" ? body : JSON.stringify(body));
  };
  const page = (res, status, title, active, body, state) => {
    const html = newPage({ title, active, body, registry, state, boot });
    if (status === 200 && state.pageKey) state.drawn.set(state.pageKey, html); // the next request for this page and state is served as drawn
    send(res, status, html, "text/html; charset=utf-8");
  };

  // a page address nobody serves: a browser gets the menu and a way back, an API address stays JSON
  const missing = (req, res, url) => /text\/html/.test(String(req.headers.accept || "")) && !url.pathname.startsWith("/api/")
    ? page(res, 404, "Not found", "", '<section class="empty" data-not-found><b>No such page</b><p>This address shows nothing here.</p><a class="btn" href="/">Back to the Board</a></section>', read())
    : send(res, 404, { error: "Not found" });

  const own = () => [`127.0.0.1:${server.address().port}`, `localhost:${server.address().port}`];
  const sameHost = (req) => own().includes(String(req.headers.host || "").toLowerCase());
  const foreignOrigin = (req) => req.headers.origin !== undefined && !own().map((one) => `http://${one}`).includes(String(req.headers.origin).toLowerCase());
  const tokenOk = (req) => {
    const given = Buffer.from(String(req.headers["x-trickster-token"] || ""));
    return same(given, key);
  };

  function get(req, res, route, url) {
    const [name, id, more] = route;
    if (name === "assets" && assets.has(id) && !more) {
      const { body, etag } = assets.get(id), same = req.headers["if-none-match"] === etag;
      return send(res, same ? 304 : 200, same ? "" : body, ASSETS[id], { "cache-control": "no-cache", etag });
    }
    const destination = REDIRECTS[`/${route.join("/")}`];
    if (destination) return send(res, 302, "", "text/plain", { location: destination });
    // Ping reveals identity only after proof of the clone key.
    if (name === "api" && id === "ping" && !more) {
      const nonce = url.searchParams.get("n");
      if (!tokenOk(req)) return send(res, 200, nonce === null ? { app: "trickster-dashboard" } : { app: "trickster-dashboard", proof: proofOf(key, `${nonce}:${server.address().port}`) });
      return send(res, 200, { app: "trickster-dashboard", pid: process.pid, main: mainCheckout(root), version: require("../../package.json").version, code: path.join(__dirname, "..", ".."), sha });
    }
    if (name === "api" && id === "events" && !more) return events.subscribe(req, res);
    if (name === "api" && id === "checks" && route.length === 5 && route[3] === "log") { const piece = require("./check-log").logPiece(dir, more, route[4], url.searchParams.get("from")); return send(res, piece.status, piece.body); } // #947: no state read
    const state = read();
    state.query = url.searchParams;
    if (name === "api" && id === "plan" && !more) {
      const { planData, trackStories } = require("./status-band");
      const body = url.searchParams.has("track") ? trackStories(state, url.searchParams.get("track"), url.searchParams.get("from") ?? "0") : planData(state, { full: true });
      return send(res, body ? 200 : 404, body || { error: "Not found" });
    }
    if (name === "api" && id === "codex" && route.length === 4 && route[3] === "diff") { const result = fileDiff(state, more, url.searchParams); return send(res, result.status, result.body); }
    const story = name === "story" && route.length === 2 || name === "codex" && route.length === 3 && more === "changes";
    if (story && (!/^[1-9]\d*$/.test(id) || !state.list.items.some((one) => String(one.id) === id))) return missing(req, res, url);
    if (name === "runs" && route.length === 2) return state.checks.some((one) => one.id === id)
      ? send(res, 302, "", "text/plain", { location: `/checks?run=${encodeURIComponent(id)}` }) : missing(req, res, url);
    if (!name || name === "new" || name === "checks" || story) return send(res, 200, newPage({ state, registry, boot, checks: name === "checks" || name === "new" && id === "checks" }), "text/html; charset=utf-8");
    if (name === "api" && id === "state" && !more) return send(res, 200, { boot, seq: events.rowsNow(state), ...boardExtras(state, registry, newState(state, stateData(unparented(state), new Date(now()).toISOString(), { allChecks: url.searchParams.get("checks") === "all", since: Number(url.searchParams.get("since")) || 0 }))) }); // the pages' state as data, no key (a read)
    if (name === "api" && (id === "done" || id === "find") && !more) return send(res, 200, require("./done")[id](state, url.searchParams)); // finished stories, on request (#1175)
    if (name === "api" && id === "state" && more === "story" && route.length === 4) { // the long texts of one opened story
      const item = state.list.items.find((one) => String(one.id) === route[3]);
      return item ? send(res, 200, storyData(state, item)) : send(res, 404, { error: "Not found" });
    }
    if (name === "api" && id === "reports" && route.length === 2) {
      const body = require("./documents").listDocuments(state, url.searchParams);
      return send(res, body ? 200 : 404, body || { error: "Not found" });
    }
    if (name === "api" && id === "reports" && route.length === 4) {
      const report = readReport(root, state.config, more, route[3]);
      if (report.status !== 200 || url.searchParams.has("file")) return send(res, 404, { error: "Not found" });
      const { name: title, at, size, text, truncated } = report;
      // `?text`: the Plan's read-only window shows the file as written (dash-31)
      return send(res, 200, { name: title, at, size, ...(url.searchParams.has("text") ? { text } : { html: renderMarkdown(text) }), truncated });
    }
    if (name === "api" && id === "pictures" && route.length === 3) {
      const found = pictureFile(state.store, more);
      if (!found) return send(res, 404, { error: "Not found" });
      res.writeHead(200, { "content-type": found.type, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff", "x-frame-options": "DENY" });
      return res.end(found.bytes);
    }
    if (name === "api" && id === "version" && !more) return send(res, 200, { version: versionIn(state) });
    if (name === "api" && id === "part" && route.length === 3) {
      const key = more === "main" ? `main?path=${url.searchParams.get("path") || ""}` : more;
      const body = parts.drawPart(key, state, url.searchParams.get("path") || "/");
      return body === null ? send(res, 404, { error: "No such part" }) : send(res, 200, body, "text/html; charset=utf-8");
    }
    const pageKey = `page|${url.pathname}|${url.search}`;
    if (state.drawn.has(pageKey)) return send(res, 200, state.drawn.get(pageKey), "text/html; charset=utf-8");
    state.pageKey = pageKey;
    let drawn;
    try { drawn = parts.drawBody(`/${route.join("/")}`, state); }
    catch (error) { return page(res, 500, "Page failed", "", `<section class="card problems"><p>The page extension failed: ${esc(String(error?.message || error).split("\n")[0])}</p></section>`, state); }
    if (drawn) return page(res, drawn.status || 200, drawn.title, drawn.active, drawn.body, state);
    return page(res, 404, "Not found", "", '<p class="empty">No such page.</p>', state);
  }

  async function post(req, res, parts) {
    if (parts.join("/") === "api/key") { // a link's code for the key (Spec value 2): the one POST without the key
      if (!/^application\/json\b/i.test(String(req.headers["content-type"] || ""))) return send(res, 415, { error: "A JSON body only" });
      const given = await readBody(req, 1024);
      return codes.use(given.code) ? send(res, 200, { key }) : send(res, 403, { error: "This link was used or is too old. Run: trickster dashboard --link" });
    }
    if (parts.join("/") === "api/key/code") return send(res, 200, { code: codes.mint() });
    if (parts.join("/") === "api/key/new") { // `--new-key` writes the file first, then tells us: from now on the old key is refused, and so is every link made before
      const next = String((await readBody(req, 1024)).key ?? "");
      if (!SHAPE.test(next)) return send(res, 400, { error: "Not a key" });
      key = next;
      codes.clear();
      return send(res, 200, { ok: true });
    }
    // Look answers also require same-origin browser headers; the key remains the authentication.
    if (parts[0] === "api" && ["story", "stories"].includes(parts[1]) && parts[3] === "look" && (req.headers["sec-fetch-site"] !== "same-origin" || !req.headers.origin))
      return send(res, 403, { error: `Look OK and Needs changes is the owner's: from the dashboard page only` });
    if (!/^application\/json\b/i.test(String(req.headers["content-type"] || ""))) return send(res, 415, { error: "A JSON body only" });
    const body = await readBody(req, bodyCap(parts) ?? BODY_MAX);
    const store = openStore(root); // not a whole state read: the write drops the kept state (route)
    const acted = panelAction(store, parts, body, now()) || action(store, parts, body, now(), { ownerBar: req.headers["sec-fetch-site"] === "same-origin" && Boolean(req.headers.origin) }); // a round-cap answer is the owner's ruling: action() checks the bar under the store lock (#84 Part 0)
    if (acted) return send(res, acted.status, acted.body);
    let result = null;
    if (parts.join("/") === "api/stories") result = store.change((list) => idea(list, String(body.text ?? ""), { by: "you", now: now(), config: store.config }));
    else if (parts[0] === "api" && parts[1] === "stories" && /^\d+$/.test(parts[2] || "") && parts[3] === "stage" && parts.length === 4) {
      // the same gate as `trickster story set` (a fact-decided stage refused, the story rules); no force from a page
      result = body.stage === "hold" ? askHold(store, Number(parts[2]), body.expect, now())
        : typedSet(store, parts[2], { stage: String(body.stage ?? "") }, { by: "you", agent: false, now: now(), expect: body.expect });
    }
    if (!result) return send(res, 404, { error: "Not found" });
    return send(res, result.status, result.error ? { error: result.error, ...(result.code ? { code: result.code } : {}) }
      : { status: result.status, item: { id: result.item.id, stage: result.item.stage }, from: result.from, updatedAt: result.item.updatedAt });
  }

  async function route(req, res) {
    let parts, url;
    try { url = new URL(req.url, "http://dashboard"); parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent); } catch { return send(res, 400, { error: "Bad path" }); }
    if (!sameHost(req)) return send(res, 403, { error: "Open the dashboard at its own address (127.0.0.1 or localhost)" });
    // the key belongs to one address (Spec value 10): localhost is sent on to 127.0.0.1, path and query kept
    if (String(req.headers.host).toLowerCase().startsWith("localhost:")) return send(res, 307, "", "text/plain", { location: `http://127.0.0.1:${server.address().port}${req.url}` });
    if (dir && !fs.existsSync(path.join(dir, "dashboard-key"))) try { writeKey(dir, key); } catch (error) { log(`the key file was not written again (the next request tries): ${error.message}`); } // the file was removed: the same key, so the browsers go on
    if (foreignOrigin(req)) return send(res, 403, { error: "Requests from another page are refused" });
    if (!["GET", "HEAD", "POST"].includes(req.method)) return send(res, 405, { error: "Method not allowed" });
    const right = rightOf(req.method, url.pathname); // the one table of addresses: none, not served; the key check reads the right from it
    if (right === null) return req.method === "POST" ? send(res, 404, { error: "Not found" }) : missing(req, res, url);
    if (right === "key" && !tokenOk(req)) return send(res, 403, { error: "This browser can only look. To make changes, run: trickster dashboard --link", code: "key" });
    if (req.method === "GET" || req.method === "HEAD") return get(req, res, parts, url);
    if (req.method === "POST") { cache.drop(); try { return await post(req, res, parts); } finally { cache.drop(); } } // never a kept state across a write
    return send(res, 405, { error: "Method not allowed" });
  }

  return {
    postRoutes: POST_ROUTES, registry, streams: events.streams,
    listen() {
      return new Promise((resolve, reject) => {
        server = http.createServer((req, res) => {
          const from = performance.now();
          route(req, res).catch((error) => { if (!res.headersSent) send(res, error.status || 500, { error: error.message }); })
            // the handler's time; the path without its query (a search is the owner's text)
            .finally(() => log(`${req.method} ${String(req.url).split("?")[0].slice(0, 200)} ${res.statusCode} ${Math.round(performance.now() - from)} ms`));
        });
        server.once("error", reject);
        server.listen(port, host, () => {
          prs.start();
          resolve(`http://${host}:${server.address().port}/`);
        });
      });
    },
    address: () => server?.address() || null,
    get url() { return server ? `http://${host}:${server.address().port}/` : null; },
    close() {
      events.close();
      return new Promise((resolve) => { if (!server) return resolve(); server.closeAllConnections?.(); server.close(() => resolve()); });
    },
  };
}

module.exports = { createDashboard };
