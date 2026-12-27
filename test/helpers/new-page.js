// A page without a browser for the new dashboard (docs/specs/new-dashboard.md, Test plan; copied from the trial of #929). It asks the
// dashboard for an address, reads the served page, loads each of its scripts from the same dashboard and runs them in a vm context over
// test/helpers/fake-dom.js. The page's world is ours: fetch and EventSource go to the real dashboard (every request is recorded, one to
// another host is refused and recorded), timers run on a clock the test moves (`advance`), `until` polls with a deadline for what the real
// socket delivers, `storage` is the browser's local storage (one Map a test may keep for the next page, as a browser does), and `hold`
// keeps one address waiting until the test lets it go; `page.fail` (paths) answers 500; nothing is in view until
// the test says so with `page.see(element)` (the IntersectionObservers of that element or one inside it are told); a ResizeObserver hears only of `page.resize()`; `clipboard` is the browser's (none: a copy is refused). THE CONTRACT the built file is held to:
//   - a classic script (no import or export) that finds `#app` and draws into it; it needs only what is made here;
//   - data through `fetch("/api/state")` and `new EventSource("/api/events")` (events `hello`, `rows`, `changed`, and `error`);
//   - time through `Date.now()`, `setTimeout` and `setInterval` only; keeps through `localStorage` only.
const http = require("node:http");
const vm = require("node:vm");
const { Document, Node, Element, Text, Comment, DocumentFragment, FakeEvent } = require("./fake-dom");
const { ask } = require("./dashboard-live");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const flush = async () => { for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setImmediate(resolve)); };
const inner = (html, tag) => new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i").exec(html)?.[1] ?? "";

/** The page at an address ("/new"): { status, type, html, scripts: [src], styles: [href] } */
async function servedPage(dashboard, name) {
  const answer = await ask(dashboard, name);
  const attr = (tag, key) => [...answer.body.matchAll(new RegExp(`<${tag}\\b[^>]*\\s${key}="([^"]*)"`, "gi"))].map((m) => m[1]);
  return { status: answer.status, type: answer.type, html: answer.body, scripts: attr("script", "src"), styles: attr("link", "href") };
}

/** Runs the page: { doc, $, $, until, advance, requests, outside, events, lastEventAt, errors, drop(n), close() }; `port` pins the dashboard's address across a restart;
 *  `storage` is a Map the page's localStorage reads and writes; `hold` is { "/api/state": promise }: that fetch answers after the promise */
async function openPage(t, dashboard, name, { port = dashboard.address().port, storage = new Map(), hold = {}, clipboard, reducedMotion = false } = {}) {
  const served = await servedPage(dashboard, name);
  if (served.status !== 200) throw new Error(`GET ${name} answered ${served.status}: the address does not exist yet`);
  const clock = { t: Date.now(), timers: [], next: 1 };
  const page = { served, clock, storage, requests: [], outside: [], events: [], errors: [], es: [], lastEventAt: null, dropRows: 0, closed: false, fail: new Set() };
  const observers = new Set(), sizes = new Set();
  const doc = new Document();
  doc.head.innerHTML = inner(served.html, "head");
  doc.body.innerHTML = inner(served.html, "body");
  page.doc = doc;
  const own = `http://127.0.0.1:${port}`;
  const record = (method, url, kind, extra = {}) => {
    const u = new URL(String(url), `${own}${name}`);
    const entry = { method, path: u.pathname + u.search, kind, ...extra };
    page.requests.push(entry);
    if (u.origin !== own) page.outside.push(String(url));
    return u;
  };
  const timer = (repeat) => (fn, ms = 0, ...args) => { const id = clock.next++; clock.timers.push({ id, at: clock.t + Math.max(0, Number(ms) || 0), fn: () => fn(...args), every: repeat ? Math.max(1, Number(ms) || 0) : 0 }); return id; };
  const untimer = (id) => { clock.timers = clock.timers.filter((one) => one.id !== id); };
  let pending = 0;
  const fetchFake = async (url, options = {}) => {
    const method = String(options.method || "GET").toUpperCase();
    const body = options.body ? JSON.parse(options.body) : undefined;
    const u = record(method, url, "fetch", { body, keepalive: Boolean(options.keepalive) });
    if (u.origin !== own) throw new TypeError(`fetch failed: ${u.origin} is not this dashboard`);
    pending += 1;
    try {
      if (hold[u.pathname]) await hold[u.pathname];
      if (page.fail.has(u.pathname)) return { ok: false, status: 500, headers: { get: () => "application/json" }, json: async () => ({ error: "refused by the test" }), text: async () => "" };
      // a browser sends its own origin and fetch site with a change, and the page's header carries the key the page holds
      const token = Object.entries(options.headers || {}).find(([key]) => /token/i.test(key))?.[1];
      const answer = await ask({ address: () => ({ port }) }, u.pathname + u.search, { method, body, token, origin: method === "GET" ? undefined : own, headers: { "sec-fetch-site": "same-origin" } }).catch(() => { throw new TypeError("fetch failed"); });
      return { ok: answer.status < 400, status: answer.status, headers: { get: (k) => (k.toLowerCase() === "content-type" ? answer.type : null) }, json: async () => JSON.parse(answer.body), text: async () => answer.body };
    } finally { pending -= 1; }
  };
  class EventSource {
    constructor(url) { Object.assign(this, { url: String(url), readyState: 0, listeners: {}, closed: false }); this.withCredentials = false; page.es.push(this); this.connect(); }
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
    removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); }
    emit(type, init = {}) {
      const event = Object.assign(new FakeEvent(type), init);
      for (const fn of [...(this.listeners[type] || []), ...(typeof this[`on${type}`] === "function" ? [this[`on${type}`]] : [])]) fn.call(this, event);
    }
    connect() {
      const u = record("GET", this.url, "eventsource");
      if (u.origin !== own || this.closed) return;
      let buffer = "";
      const lost = () => {
        if (this.closed || this.req !== req) return;
        this.req = null;
        this.readyState = 0;
        this.emit("error");
        setTimeoutFake(() => this.connect(), 1000); // a browser tries again by itself
      };
      const req = http.get({ host: "127.0.0.1", port, path: u.pathname + u.search, agent: false, headers: { host: `127.0.0.1:${port}`, accept: "text/event-stream" } }, (res) => {
        if (res.statusCode !== 200) { res.resume(); return lost(); }
        this.readyState = 1;
        this.emit("open");
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          buffer += chunk;
          for (let end = buffer.indexOf("\n\n"); end >= 0; end = buffer.indexOf("\n\n")) {
            const block = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);
            const type = /^event: ?(.*)$/m.exec(block)?.[1];
            if (!type) continue; // a ": ping" line is no event in a browser
            if (type === "rows" && page.dropRows > 0) { page.dropRows -= 1; continue; } // this message never reached the page
            page.lastEventAt = clock.t;
            page.events.push(type);
            this.emit(type === "message" ? "message" : type, { data: /^data: ?(.*)$/m.exec(block)?.[1] ?? "", lastEventId: "" });
          }
        });
        res.on("end", lost);
        res.on("close", lost);
        res.on("error", () => {});
      });
      this.req = req;
      req.on("error", lost);
    }
    close() { this.closed = true; this.readyState = 2; this.req?.destroy(); }
  }
  const setTimeoutFake = timer(false);
  const noop = class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
  const memory = (m) => { return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() }; };
  class FDate extends Date { constructor(...args) { if (args.length) super(...args); else super(clock.t); } static now() { return clock.t; } }
  const start = new URL(name, own);
  const windowListeners = {};
  // the address bar: a page that writes its search or its place into history changes `location`, as a browser's
  const goTo = (url) => { const u = new URL(String(url), `${own}${sandbox.location.pathname}`); Object.assign(sandbox.location, { pathname: u.pathname, search: u.search, hash: u.hash, href: u.href }); };
  class InView {
    constructor(tell) { this.tell = tell; this.seen = new Set(); observers.add(this); }
    observe(el) { this.seen.add(el); }
    unobserve(el) { this.seen.delete(el); }
    disconnect() { this.seen.clear(); }
    takeRecords() { return []; }
  }
  class Sized extends InView {
    constructor(tell) { super(tell); observers.delete(this); sizes.add(this); }
  }
  const sandbox = {
    document: doc, Node, Element, HTMLElement: Element, SVGElement: Element, Text, Comment, DocumentFragment, HTMLTemplateElement: Element,
    Event: FakeEvent, CustomEvent: FakeEvent, KeyboardEvent: FakeEvent, MouseEvent: FakeEvent, EventSource, fetch: fetchFake, Date: FDate,
    setTimeout: setTimeoutFake, setInterval: timer(true), clearTimeout: untimer, clearInterval: untimer,
    requestAnimationFrame: (fn) => setImmediate(() => fn(clock.t)), cancelAnimationFrame: () => {}, queueMicrotask,
    performance: { now: () => clock.t, mark() {}, measure() {} }, console: { ...console, error: (...a) => page.errors.push(a.map(String).join(" ")), warn() {} },
    URL, URLSearchParams, TextEncoder, TextDecoder, AbortController, structuredClone,
    navigator: { userAgent: "fake page", language: "en", platform: "fake", ...(clipboard ? { clipboard } : {}) },
    history: { pushState: (_s, _t, url) => goTo(url), replaceState: (_s, _t, url) => goTo(url) },
    location: { href: `${own}${name}`, origin: own, pathname: start.pathname, search: start.search, hash: "", host: `127.0.0.1:${port}`, hostname: "127.0.0.1", port: String(port), protocol: "http:" },
    addEventListener: (type, fn) => { (windowListeners[type] ||= []).push(fn); }, removeEventListener: (type, fn) => { windowListeners[type] = (windowListeners[type] || []).filter((f) => f !== fn); },
    dispatchEvent: (event) => { for (const fn of [...(windowListeners[event.type] || [])]) fn.call(sandbox, event); return true; },
    getComputedStyle: () => ({ getPropertyValue: () => "" }), matchMedia: (query) => ({ matches: reducedMotion && /reduced-motion:\s*reduce/.test(query), addEventListener() {}, removeEventListener() {}, addListener() {} }),
    customElements: { get: () => undefined, define() {} }, ResizeObserver: Sized, IntersectionObserver: InView, MutationObserver: noop, localStorage: memory(storage), sessionStorage: memory(new Map()),
    innerWidth: 1600, innerHeight: 1000, devicePixelRatio: 1, CSS: { supports: () => false, escape: (s) => s },
  };
  sandbox.window = sandbox.self = sandbox;
  doc.defaultView = sandbox;
  vm.createContext(sandbox);
  const addressOf = (src) => new URL(src, `${own}${name}`);
  for (const src of served.scripts) {
    const u = addressOf(src);
    if (u.origin !== own) { page.outside.push(src); continue; }
    const file = await ask({ address: () => ({ port }) }, u.pathname);
    if (file.status !== 200) throw new Error(`${u.pathname} answered ${file.status}: the built file is missing (scripts/dashboard/assets${u.pathname.replace(/^\/assets/, "")}) or not served`);
    record("GET", src, "script");
    new vm.Script(file.body, { filename: u.pathname }).runInContext(sandbox); // a syntax error here: the file is not a classic script
  }
  page.$ = (sel) => doc.querySelector(sel);
  page.$$ = (sel) => doc.querySelectorAll(sel);
  /** Polls until check() is true, with a deadline in real time (a page that redraws without end makes each turn slow); the page's own microtasks run in between */
  page.until = async (check, ms = 6000, what = "the page to change") => {
    for (const end = Date.now() + ms; ; await sleep(10)) { await flush(); if (check()) return; if (Date.now() >= end) break; }
    throw new Error(`gave up waiting for ${what} after ${ms} ms; page errors: ${page.errors.join(" | ") || "none"}`);
  };
  /** Moves the page's clock by ms: runs the timers that fall due, in order */
  page.advance = async (ms) => {
    const end = clock.t + ms;
    for (;;) {
      const due = clock.timers.filter((one) => one.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!due) break;
      clock.t = Math.max(clock.t, due.at);
      if (due.every) due.at += due.every; else clock.timers = clock.timers.filter((one) => one !== due);
      due.fn();
      await flush();
    }
    clock.t = end;
    await flush();
  };
  /** Like until, and moves the page's clock a second at a time: for what waits on the page's own timers (a browser's retry of a lost stream) */
  page.untilAdvancing = async (check, tries = 40, what = "the page to catch up", step = 1000) => {
    for (let i = 0; i < tries && !check(); i += 1) { await page.advance(step); await page.until(() => true); await sleep(25); }
    if (!check()) throw new Error(`gave up waiting for ${what}; page errors: ${page.errors.join(" | ") || "none"}`);
  };
  /** True when a change since `doc.log` was cleared touched this node or anything under it */
  page.touched = (el) => doc.log.some((node) => el.contains(node));
  page.see = (el) => {
    for (const one of observers) for (const target of one.seen) if (el.contains(target) || target.contains(el)) one.tell([{ target, isIntersecting: true, intersectionRatio: 1 }], one);
  };
  /** Tells every ResizeObserver that what it watches may have a new size */
  page.resize = () => {
    for (const one of sizes) {
      const entries = [...one.seen].map((target) => { const box = target.getBoundingClientRect(); return { target, contentRect: box, borderBoxSize: [{ blockSize: box.height, inlineSize: box.width }] }; });
      if (entries.length) one.tell(entries, one);
    }
  };
  page.drop = (count = 1) => { page.dropRows = count; };
  page.pending = () => pending;
  /** The address bar now: path and search (what a person could copy) */
  page.url = () => `${sandbox.location.pathname}${sandbox.location.search}`;
  /** A window event the browser fires (`pagehide` when the page closes, `hashchange`, `popstate`) */
  page.fire = (type) => sandbox.dispatchEvent(new FakeEvent(type));
  /** The writes the page sent: every request that is not a read */
  page.writes = (path) => page.requests.filter((one) => one.method !== "GET" && (!path || one.path === path));
  page.close = () => { page.closed = true; for (const es of page.es) es.close(); clock.timers = []; };
  t.after(page.close);
  await flush();
  return page;
}

module.exports = { openPage, servedPage };
