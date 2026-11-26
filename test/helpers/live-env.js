// A fake browser for assets/live.js (dashboard part 2): a small document (parts, a dialog, the head's refresh button,
// the live dot, the toast host, form controls), an EventSource and a fetch the test drives, and timers on a manual
// clock. The contract the script is held to: a part is swapped by assigning its `outerHTML`; a toast is text (and one
// button) inside `#toast-host`; `window.trickster.toast(text, { label, run })` shows one. Unknown selectors give a
// tracked blank element, so a banner the script makes or finds anywhere is seen.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { ROOT } = require("./project");

const flush = () => new Promise((resolve) => setImmediate(resolve));

class El {
  constructor(env, tag = "div", dataset = {}) {
    Object.assign(this, { env, tagName: tag.toUpperCase(), dataset, hidden: false, removed: false, children: [], text: "", parent: null, listeners: {}, outerWrites: [], attrs: {} });
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
    this.style = {};
    env.all.push(this);
  }
  get textContent() { return this.text + this.children.filter((one) => !one.removed).map((one) => one.textContent).join(""); }
  set textContent(value) { this.text = String(value); this.children = []; }
  get innerHTML() { return this.text; }
  set innerHTML(value) { this.env.innerWrites.push(String(value)); this.text = String(value); this.children = []; }
  set outerHTML(value) { this.outerWrites.push(String(value)); }
  append(...nodes) { for (const node of nodes) { const one = typeof node === "string" ? Object.assign(new El(this.env, "#text"), { text: node }) : node; one.parent = this; one.removed = false; this.children.push(one); } }
  appendChild(node) { this.append(node); return node; }
  prepend(...nodes) { this.append(...nodes); }
  replaceChildren(...nodes) { this.children = []; this.text = ""; this.append(...nodes); }
  remove() { this.removed = true; if (this.parent) this.parent.children = this.parent.children.filter((one) => one !== this); }
  setAttribute(name, value) { this.attrs[name] = String(value); if (name === "hidden") this.hidden = true; }
  getAttribute(name) { return this.attrs[name] ?? null; }
  removeAttribute(name) { delete this.attrs[name]; if (name === "hidden") this.hidden = false; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener() {}
  click() { for (const fn of [...(this.listeners.click || []), ...(this.onclick ? [this.onclick] : [])]) fn({ type: "click", target: this, preventDefault() {} }); }
  querySelector(selector) { return this.env.find(selector, this); }
  querySelectorAll(selector) { return this.env.findAll(selector, this); }
  closest() { return null; }
  focus() {}
  contains() { return false; }
  descendants() { return this.children.flatMap((one) => [one, ...one.descendants()]); }
}

/** A part element of the page: data-part="<id>" */
const partIds = ["card-1", "col-todo", "head", "needs-you", "running", "nav-counts"];

function makeEnv({ version = "v1", boot = "b1", path: where = "/" } = {}) {
  const env = { all: [], innerWrites: [], fetches: [], reloads: 0, es: [], dialogOpen: false, controls: [], active: null, reply: {}, timers: [], clock: 0, next: 1 };
  const listeners = {};
  const known = {};
  const body = new El(env, "body", { version, boot, token: "t" });
  env.parts = partIds.map((id) => new El(env, "div", { part: id }));
  env.refresh = Object.assign(new El(env, "button"), { hidden: true });
  env.dot = new El(env, "span", { state: "on" });
  env.dot.text = "live";
  env.host = new El(env, "div");
  env.main = new El(env, "main");
  env.dialog = new El(env, "dialog");
  const byAttr = (selector) => {
    const exact = /^\[data-part="([^"]+)"\]$/.exec(selector);
    if (exact) return env.parts.filter((one) => !one.removed && one.dataset.part === exact[1]);
    if (/^\[data-part\]$/.test(selector)) return env.parts.filter((one) => !one.removed);
    const prefix = /^\[data-part\^="([^"]+)"\]$/.exec(selector);
    return prefix ? env.parts.filter((one) => !one.removed && one.dataset.part.startsWith(prefix[1])) : null;
  };
  env.findAll = (selector, from) => {
    if (/dialog\[open\]|dialog:modal|\[open\]/.test(selector)) return env.dialogOpen ? [env.dialog] : [];
    if (/input|textarea|select/.test(selector)) return env.controls;
    return byAttr(selector) || (from === env.document ? [] : []);
  };
  env.find = (selector) => {
    if (/^dialog\[open\]$|\[open\]/.test(selector)) return env.dialogOpen ? env.dialog : null;
    if (/data-refresh/.test(selector)) return env.refresh;
    if (/data-live/.test(selector)) return env.dot;
    if (/toast-host/.test(selector)) return env.host;
    if (selector === "main" || /\.main/.test(selector)) return env.main;
    if (/input|textarea|select/.test(selector)) return env.controls[0] || null;
    const found = byAttr(selector);
    if (found) return found[0] || null;
    return (known[selector] ||= new El(env, "div")); // a banner or hint the script looks for or makes
  };
  env.document = {
    body, activeElement: null,
    querySelector: (selector) => env.find(selector), querySelectorAll: (selector) => env.findAll(selector),
    getElementById: (id) => (id === "toast-host" ? env.host : null),
    createElement: (tag) => new El(env, tag),
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
    removeEventListener() {},
  };
  Object.defineProperty(env.document, "activeElement", { get: () => env.active });
  env.fire = (type) => { for (const fn of [...(listeners[type] || [])]) fn({ type, target: env.document, preventDefault() {} }); };
  env.control = (value, defaultValue = "") => { const one = { tagName: "TEXTAREA", value, defaultValue, checked: false, defaultChecked: false }; env.controls.push(one); return one; };

  class FakeEventSource {
    constructor(url) { this.url = url; this.readyState = 0; this.on = {}; env.es.push(this); }
    addEventListener(type, fn) { (this.on[type] ||= []).push(fn); }
    removeEventListener() {}
    close() { this.readyState = 2; }
    emit(type, data) {
      const event = { type, data: data === undefined ? "" : JSON.stringify(data) };
      for (const fn of [...(this.on[type] || []), ...(this[`on${type}`] ? [this[`on${type}`]] : [])]) fn(event);
    }
    open() { this.readyState = 1; this.emit("open"); }
    fail() { this.readyState = 0; this.emit("error"); }
  }
  const response = (status, payload) => ({ ok: status >= 200 && status < 300, status, text: async () => (typeof payload === "string" ? payload : JSON.stringify(payload)), json: async () => (typeof payload === "string" ? JSON.parse(payload) : payload) });
  env.fetchedParts = () => env.fetches.filter((one) => /^\/api\/part\//.test(one)).map((one) => decodeURIComponent(one.slice("/api/part/".length)));
  const fakeFetch = async (url) => {
    const target = String(url);
    env.fetches.push(target);
    if (env.reply[target]) return env.reply[target]();
    const id = /^\/api\/part\/(.*)$/.exec(target)?.[1];
    if (id) return response(200, `<div data-part="${decodeURIComponent(id)}">fresh</div>`);
    if (target.startsWith("/api/version")) return response(200, { version: env.version ?? version });
    return response(404, {});
  };

  const timers = env.timers;
  const timer = (every) => (fn, ms = 0) => { const entry = { id: env.next++, at: env.clock + Number(ms), every: every ? Number(ms) : 0, fn }; timers.push(entry); return entry.id; };
  const clear = (id) => { const at = timers.findIndex((one) => one.id === id); if (at >= 0) timers.splice(at, 1); };
  env.advance = async (ms) => {
    const end = env.clock + ms;
    for (;;) {
      const due = timers.filter((one) => one.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      env.clock = due.at;
      if (due.every) due.at += Math.max(due.every, 1); else timers.splice(timers.indexOf(due), 1);
      due.fn();
      await flush();
    }
    env.clock = end;
    await flush();
  };
  env.flush = flush;

  const window = { document: env.document, location: { pathname: where, search: "", href: `http://127.0.0.1${where}`, reload() { env.reloads += 1; } }, EventSource: FakeEventSource, fetch: fakeFetch,
    setTimeout: timer(false), setInterval: timer(true), clearTimeout: clear, clearInterval: clear, URL, URLSearchParams, console,
    addEventListener: (type, fn) => env.document.addEventListener(type, fn), removeEventListener() {}, alert() { env.alerted = true; } };
  window.window = window;
  window.history = { pushState() {} };
  env.window = window;
  env.context = vm.createContext(Object.assign(window, { globalThis: window }));
  env.load = () => { vm.runInContext(fs.readFileSync(path.join(ROOT, "scripts", "dashboard", "assets", "live.js"), "utf8"), env.context, { filename: "live.js" }); return env; };
  env.visible = (text) => env.all.some((one) => !one.removed && !one.hidden && one.text.includes(text) && !one.dataset.part);
  return env;
}

module.exports = { makeEnv, partIds, flush };
