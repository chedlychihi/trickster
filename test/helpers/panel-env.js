// A fake browser for the dashboard part 4 page scripts (assets/panel.js and assets/panel-edit.js, story #75): a small
// DOM (elements with attributes, a dataset that mirrors them, selectors: tag, .class, [attr], [attr="v"], ^= *= $=,
// :checked, :disabled, descendant and child combinators, lists), events that bubble from the target to the document and
// the window (a click on a submit button and an Enter in a form's input submit the form unless prevented), a fetch the
// test answers, a clipboard, a FileReader and toasts through `window.trickster.toast(text, { label, run })`.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { ROOT } = require("./project");

const flush = () => new Promise((resolve) => setImmediate(resolve));
const camel = (name) => name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function compound(part) {
  const tag = /^[a-zA-Z][\w-]*|^\*/.exec(part)?.[0];
  const tests = [];
  if (tag && tag !== "*") tests.push((el) => el.tagName === tag.toUpperCase());
  for (const [, cls] of part.matchAll(/\.([\w-]+)/g)) tests.push((el) => el.classList.contains(cls));
  for (const [, id] of part.matchAll(/#([\w-]+)/g)) tests.push((el) => el.attrs.id === id);
  for (const [, name, op, raw] of part.matchAll(/\[([\w-]+)(?:([\^*$~]?=)("[^"]*"|'[^']*'|[^\]]*))?\]/g)) {
    const want = raw?.replace(/^["']|["']$/g, "");
    tests.push((el) => {
      if (!(name in el.attrs)) return false;
      const have = el.attrs[name];
      return !op || (op === "=" ? have === want : op === "^=" ? have.startsWith(want) : op === "*=" ? have.includes(want) : op === "$=" ? have.endsWith(want) : have.split(/\s+/).includes(want));
    });
  }
  if (/:checked/.test(part)) tests.push((el) => el.checked);
  if (/:disabled/.test(part)) tests.push((el) => el.disabled);
  return (el) => tests.every((one) => one(el));
}
function matcher(selector) {
  const lists = selector.split(",").map((one) => one.trim().replace(/\s*>\s*/g, " ").split(/\s+/).map(compound));
  return (el) => lists.some((chain) => {
    if (!chain.at(-1)(el)) return false;
    let at = el.parent, index = chain.length - 2;
    for (; index >= 0 && at; at = at.parent) if (at.attrs && chain[index](at)) index -= 1;
    return index < 0;
  });
}

class El {
  constructor(env, tag, attrs = {}, children = []) {
    Object.assign(this, { env, tagName: tag.toUpperCase(), attrs: {}, children: [], parent: null, listeners: {}, text: "", open: false });
    for (const [key, value] of Object.entries(attrs)) this.attrs[key] = String(value);
    this.value = this.defaultValue = attrs.value ?? (tag === "textarea" ? String(attrs.text ?? "") : "");
    if (tag === "textarea") delete this.attrs.text;
    this.checked = this.defaultChecked = "checked" in attrs;
    this.disabled = "disabled" in attrs;
    this.type = attrs.type || (tag === "button" ? "submit" : "text");
    const self = this;
    this.dataset = new Proxy({}, { get: (_, key) => self.attrs[`data-${kebab(String(key))}`], set: (_, key, value) => { self.attrs[`data-${kebab(String(key))}`] = String(value); return true; },
      has: (_, key) => `data-${kebab(String(key))}` in self.attrs, deleteProperty: (_, key) => { delete self.attrs[`data-${kebab(String(key))}`]; return true; } });
    this.classList = { contains: (c) => (self.attrs.class || "").split(/\s+/).includes(c), add: (c) => { if (!self.classList.contains(c)) self.attrs.class = `${self.attrs.class || ""} ${c}`.trim(); },
      remove: (c) => { self.attrs.class = (self.attrs.class || "").split(/\s+/).filter((one) => one !== c).join(" "); }, toggle: (c, on) => ((on ?? !self.classList.contains(c)) ? self.classList.add(c) : self.classList.remove(c)) };
    this.style = {};
    for (const child of children) this.append(child);
  }
  get id() { return this.attrs.id || ""; }
  get className() { return this.attrs.class || ""; }
  set className(value) { this.attrs.class = String(value); }
  get name() { return this.attrs.name || ""; }
  get textContent() { return this.text + this.children.map((one) => one.textContent).join(""); }
  set textContent(value) { this.text = String(value); this.children = []; }
  get innerText() { return this.textContent; }
  get innerHTML() { return this.textContent; }
  set innerHTML(value) { this.text = String(value); this.children = []; }
  get isConnected() { let at = this; while (at.parent) at = at.parent; return at === this.env.root; }
  get form() { return this.closest("form"); }
  get elements() { const list = this.querySelectorAll("input, textarea, select, button"); for (const one of list) if (one.name) list[one.name] = one; return list; }
  get options() { return this.children.filter((one) => one.tagName === "OPTION"); }
  get selectedOptions() { return this.options.filter((one) => one.attrs.value === this.value); }
  append(...nodes) { for (const node of nodes) { const one = typeof node === "string" ? Object.assign(new El(this.env, "#text"), { text: node }) : node; one.remove?.(); one.parent = this; this.children.push(one); } }
  appendChild(node) { this.append(node); return node; }
  prepend(...nodes) { this.append(...nodes); }
  before() {}
  after() {}
  replaceWith(node) { if (this.parent) { const at = this.parent.children.indexOf(this); this.parent.children[at] = node; node.parent = this.parent; this.parent = null; } }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((one) => one !== this); this.parent = null; }
  setAttribute(name, value) { this.attrs[name] = String(value); if (name === "disabled") this.disabled = true; }
  getAttribute(name) { return this.attrs[name] ?? null; }
  hasAttribute(name) { return name in this.attrs; }
  removeAttribute(name) { delete this.attrs[name]; if (name === "disabled") this.disabled = false; }
  toggleAttribute(name, on) { if (on ?? !(name in this.attrs)) this.setAttribute(name, ""); else this.removeAttribute(name); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((one) => one !== fn); }
  descendants() { return this.children.flatMap((one) => [one, ...one.descendants()]); }
  matches(selector) { return matcher(selector)(this); }
  closest(selector) { const test = matcher(selector); for (let at = this; at && at.attrs; at = at.parent) if (test(at)) return at; return null; }
  querySelectorAll(selector) { const test = matcher(selector); return this.descendants().filter((one) => one.tagName !== "#TEXT" && test(one)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  contains(node) { for (let at = node; at; at = at.parent) if (at === this) return true; return false; }
  focus() { this.env.active = this; }
  blur() { if (this.env.active === this) this.env.active = null; }
  click() { this.env.dispatch(this, "click"); }
  showModal() { this.open = true; this.attrs.open = ""; }
  show() { this.showModal(); }
  close() { this.open = false; delete this.attrs.open; }
  reset() { for (const one of this.querySelectorAll("input, textarea, select")) { one.value = one.defaultValue; one.checked = one.defaultChecked; } }
  requestSubmit() { this.env.dispatch(this, "submit"); }
  submit() { this.env.dispatch(this, "submit"); }
  scrollIntoView() {}
  getBoundingClientRect() { return { top: 0, left: 0, width: 0, height: 0 }; }
}

/** env.h(tag, attrs, ...children) builds; env.load(...names) runs the assets; env.fetches, env.toasts, env.clipboard */
function makeEnv() {
  const env = { fetches: [], toasts: [], clipboard: [], active: null, reply: null, timers: [] };
  env.h = (tag, attrs = {}, ...children) => new El(env, tag, attrs, children);
  env.root = env.h("html");
  env.body = env.h("body"); // the page holds no key (#900): the browser keeps it in localStorage, `env.storage` here (set to "t" like a browser that was given the link)
  env.storage = new Map([["trickster-key", "t"]]);
  env.replaced = [];
  env.root.append(env.body);
  const docListeners = {}, winListeners = {};
  env.dispatch = (target, type, props = {}) => {
    let stopped = false;
    const event = { type, target, bubbles: true, defaultPrevented: false, key: "", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, button: 0, isComposing: false,
      preventDefault() { this.defaultPrevented = true; }, stopPropagation() { stopped = true; }, stopImmediatePropagation() { stopped = true; }, ...props };
    const chain = [];
    for (let at = target; at && at.attrs; at = at.parent) chain.push(at.listeners);
    for (const listeners of [...chain, docListeners, winListeners]) { for (const fn of [...(listeners[type] || [])]) { event.currentTarget = target; fn.call(target, event); } if (stopped) break; }
    if (type === "click" && !event.defaultPrevented && target.tagName === "BUTTON" && target.type === "submit" && target.form) env.dispatch(target.form, "submit");
    if (type === "keydown" && event.key === "Enter" && !event.ctrlKey && !event.metaKey && !event.defaultPrevented && target.tagName === "INPUT" && target.form) env.dispatch(target.form, "submit");
    return event;
  };
  env.document = {
    body: env.body, documentElement: env.root, title: "Board",
    querySelector: (s) => env.root.querySelector(s), querySelectorAll: (s) => env.root.querySelectorAll(s), getElementById: (id) => env.root.querySelector(`#${id}`),
    createElement: (tag) => env.h(tag), createTextNode: (text) => Object.assign(env.h("#text"), { text }),
    addEventListener: (type, fn) => { (docListeners[type] ||= []).push(fn); }, removeEventListener() {}, hasFocus: () => true,
  };
  Object.defineProperty(env.document, "activeElement", { get: () => env.active || env.body });
  const json = (status, payload) => ({ ok: status >= 200 && status < 300, status, json: async () => payload, text: async () => JSON.stringify(payload) });
  env.fetch = async (url, init = {}) => {
    const call = { url: String(url), method: init.method || "GET", headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : null };
    env.fetches.push(call);
    const [status, payload] = await (env.reply ? env.reply(call) : [200, {}]);
    return json(status, payload);
  };
  class FileReader {
    readAsDataURL(blob) { setImmediate(() => { if (blob.unreadable) { this.error = new Error("unreadable"); this.onerror?.({ target: this }); return; } this.result = `data:${blob.type};base64,${Buffer.from(blob.bytes).toString("base64")}`; this.onload?.({ target: this }); this.onloadend?.({ target: this }); (this.listeners?.load || []).forEach((fn) => fn({ target: this })); }); }
    readAsArrayBuffer(blob) { setImmediate(() => { this.result = new Uint8Array(blob.bytes).buffer; this.onload?.({ target: this }); this.onloadend?.({ target: this }); (this.listeners?.load || []).forEach((fn) => fn({ target: this })); }); }
    addEventListener(type, fn) { ((this.listeners ||= {})[type] ||= []).push(fn); }
  }
  env.file = (type, bytes) => ({ type, size: bytes.length, name: "pasted.png", bytes, arrayBuffer: async () => new Uint8Array(bytes).buffer, text: async () => bytes.toString("latin1") });
  const later = (fn, ms = 0) => { const id = env.timers.push({ fn, ms }); if (ms <= 50) setImmediate(fn); return id; };
  env.window = {
    document: env.document, fetch: env.fetch, FileReader, console, URL, URLSearchParams, JSON, Promise,
    location: { origin: "http://127.0.0.1:4545", host: "127.0.0.1:4545", pathname: "/story/27", search: "", hash: "", href: "http://127.0.0.1:4545/story/27", reload() { env.reloaded = true; }, assign() {} },
    navigator: { clipboard: { writeText: async (text) => { env.clipboard.push(String(text)); } } },
    history: { pushState() {}, replaceState: (state, title, url) => { env.replaced.push(String(url)); } },
    localStorage: { getItem: (name) => (env.storage.has(name) ? env.storage.get(name) : null), setItem: (name, value) => { env.storage.set(name, String(value)); }, removeItem: (name) => { env.storage.delete(name); } }, trickster: { toast: (text, action) => env.toasts.push({ text: String(text), action }), refresh() {} },
    setTimeout: later, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: (fn) => setImmediate(fn), queueMicrotask,
    btoa: (s) => Buffer.from(s, "latin1").toString("base64"), atob: (s) => Buffer.from(s, "base64").toString("latin1"), CSS: { escape: (s) => String(s) },
    addEventListener: (type, fn) => { (winListeners[type] ||= []).push(fn); }, removeEventListener() {}, getComputedStyle: () => ({}),
    Event: class { constructor(type) { this.type = type; } }, CustomEvent: class { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } },
  };
  env.window.window = env.window;
  env.window.self = env.window;
  env.context = vm.createContext(Object.assign(env.window, { globalThis: env.window }));
  env.load = (...names) => { // key.js (the browser's one place for the key) loads first, once, as the page's script order does
    if (names.includes("key.js")) env.keyLoaded = true;
    if (!env.keyLoaded && fs.existsSync(path.join(ROOT, "scripts", "dashboard", "assets", "key.js"))) { env.keyLoaded = true; names = ["key.js", ...names]; }
    for (const name of names) vm.runInContext(fs.readFileSync(path.join(ROOT, "scripts", "dashboard", "assets", name), "utf8"), env.context, { filename: name }); return env; };
  env.flush = async (n = 5) => { for (let i = 0; i < n; i += 1) await flush(); };
  return env;
}

const VOID = new Set(["input", "img", "br", "meta", "link", "hr", "source"]);
const TEXT = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
const plain = (value) => value.replace(/&(amp|lt|gt|quot|#39);/g, (hit) => TEXT[hit]);
/** Server markup as the vm browser's elements, under `parent`; scripts and drawings are left out */
function parse(env, markup, parent) {
  const stack = [parent];
  const body = markup.replace(/<!doctype[^>]*>|<(script|style|svg)\b[\s\S]*?<\/\1>/g, "");
  for (const [, close, tag, rest, text] of body.matchAll(/<(\/?)([a-z][\w-]*)((?:"[^"]*"|[^">])*)>|([^<]+)/g)) {
    const at = stack.at(-1);
    if (text !== undefined) { if (text.trim()) at.append(plain(text)); continue; }
    if (close) { if (stack.length > 1) stack.pop(); continue; }
    const attrs = Object.fromEntries([...rest.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(([, name, value]) => [name, plain(value ?? "")]));
    const el = env.h(tag, attrs);
    el.hidden = "hidden" in attrs;
    if (tag === "option") el.defaultSelected = "selected" in attrs;
    at.append(el);
    if (!VOID.has(tag)) stack.push(el);
  }
  // a textarea's and a select's value comes from their content
  for (const area of parent.querySelectorAll("textarea")) area.value = area.defaultValue = area.textContent;
  for (const select of parent.querySelectorAll("select")) {
    const options = select.querySelectorAll("option");
    select.value = select.defaultValue = (options.find((one) => one.defaultSelected) || options[0])?.attrs.value ?? "";
  }
}

module.exports = { makeEnv, flush, parse };
