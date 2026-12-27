// A small DOM for the new dashboard's pages (docs/specs/new-dashboard.md, Test plan: the built file runs in a page without a
// browser; copied from the trial of #929). No package: the classes of a browser that Preact touches (nodes with prototype getters,
// elements, text, comments, fragments, <template> with an innerHTML parser, events that bubble), the two default actions a person's
// click has (a summary opens its <details>, a disabled control does nothing) and a log of every change, so a test can say "this
// part was not touched". Not a browser: a built file that needs more says so in its own failure, and the missing call is added here.
const { inspect } = require("node:util");

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");

class FakeEvent {
  constructor(type, init = {}) { Object.assign(this, { type, bubbles: Boolean(init.bubbles), cancelable: Boolean(init.cancelable), detail: init.detail, target: null, currentTarget: null, defaultPrevented: false, stopped: false }); }
  preventDefault() { this.defaultPrevented = true; }
  stopPropagation() { this.stopped = true; }
  stopImmediatePropagation() { this.stopped = true; }
  composedPath() { const out = []; for (let n = this.target; n; n = n.parentNode) out.push(n); return out; }
}

// A failed `assert.equal(element, null)` prints the element as its diff, to any depth and past any custom print form: a node's parent and
// child links made that walk the whole page, many times over (gigabytes). So a node's own fields are not enumerable, neither are the ones
// Preact hangs on it, and all a print finds is its short name.
const tuck = (node) => { for (const key of Object.keys(node)) Object.defineProperty(node, key, { enumerable: false }); };
const PREACT = ["__k", "__e", "__a", "__x", "__c", "__l", "__u", "l"];

class Node {
  constructor(doc, nodeType, nodeName) { Object.assign(this, { ownerDocument: doc, nodeType, nodeName, parentNode: null, kids: [], listeners: {} }); tuck(this); }
  [inspect.custom]() { return this.short; }
  get short() { return this.nodeName; }
  get childNodes() { return this.kids; }
  get firstChild() { return this.kids[0] ?? null; }
  get lastChild() { return this.kids.at(-1) ?? null; }
  get nextSibling() { const k = this.parentNode?.kids; return k ? (k[k.indexOf(this) + 1] ?? null) : null; }
  get previousSibling() { const k = this.parentNode?.kids; return k ? (k[k.indexOf(this) - 1] ?? null) : null; }
  get parentElement() { return this.parentNode?.nodeType === 1 ? this.parentNode : null; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === this.ownerDocument; }
  get nodeValue() { return this.nodeType === 3 || this.nodeType === 8 ? this.data : null; }
  set nodeValue(v) { this.data = v; }
  touched() { this.ownerDocument.log.push(this); }
  insertBefore(node, ref) {
    if (node.nodeType === 11) { for (const k of [...node.kids]) this.insertBefore(k, ref); return node; }
    node.parentNode?.removeChild(node);
    const at = ref ? this.kids.indexOf(ref) : this.kids.length;
    if (at < 0) throw new Error("insertBefore: the reference is not a child");
    this.kids.splice(at, 0, node);
    node.parentNode = this;
    this.touched();
    return node;
  }
  appendChild(node) { return this.insertBefore(node, null); }
  append(...nodes) { for (const n of nodes) this.appendChild(typeof n === "string" ? this.ownerDocument.createTextNode(n) : n); }
  prepend(...nodes) { for (const n of nodes.reverse()) this.insertBefore(n, this.firstChild); }
  removeChild(node) {
    const at = this.kids.indexOf(node);
    if (at < 0) throw new Error("removeChild: not a child");
    this.kids.splice(at, 1);
    node.parentNode = null;
    this.touched();
    return node;
  }
  replaceChild(node, old) { this.insertBefore(node, old); return this.removeChild(old); }
  remove() { this.parentNode?.removeChild(this); }
  before(...nodes) { if (!this.parentNode) return; /* a node with no parent: no-op, as in a browser (Svelte 5 builds new each-items at such an anchor) */ for (const n of nodes) this.parentNode.insertBefore(typeof n === "string" ? this.ownerDocument.createTextNode(n) : n, this); }
  after(...nodes) { if (!this.parentNode) return; const next = this.nextSibling; for (const n of nodes) this.parentNode.insertBefore(typeof n === "string" ? this.ownerDocument.createTextNode(n) : n, next); }
  replaceWith(...nodes) { this.before(...nodes); this.remove(); }
  /** 2: `other` comes before this node in the document, 4: after it */
  compareDocumentPosition(other) {
    const path = (node) => { const out = []; for (let n = node; n.parentNode; n = n.parentNode) out.unshift(n.parentNode.kids.indexOf(n)); return out; };
    const a = path(this), b = path(other), at = a.findIndex((index, depth) => index !== b[depth]);
    return other === this ? 0 : (at < 0 ? b.length > a.length : b[at] > a[at]) ? 4 : 2;
  }
  contains(node) { for (let n = node; n; n = n.parentNode) if (n === this) return true; return false; }
  hasChildNodes() { return this.kids.length > 0; }
  get textContent() { return this.nodeType === 3 || this.nodeType === 8 ? this.data : this.kids.filter((k) => k.nodeType !== 8).map((k) => k.textContent).join(""); }
  set textContent(v) {
    if (this.nodeType === 3 || this.nodeType === 8) { this.data = String(v); return; }
    for (const k of [...this.kids]) this.removeChild(k);
    if (v !== "" && v != null) this.appendChild(this.ownerDocument.createTextNode(String(v)));
  }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); }
  dispatchEvent(event) {
    event.target = this;
    for (let n = this; n && !event.stopped; n = n.parentNode) {
      event.currentTarget = n;
      for (const fn of [...(n.listeners[event.type] || [])]) { if (typeof fn === "function") fn.call(n, event); else fn.handleEvent(event); }
      if (!event.bubbles) break;
    }
    return !event.defaultPrevented;
  }
  click() {
    if (this.hasAttribute?.("disabled")) return false;
    const go = this.dispatchEvent(new FakeEvent("click", { bubbles: true, cancelable: true }));
    if (go && this.localName === "input" && this.getAttribute("type") === "checkbox") {
      this.checked = !this.checked;
      this.dispatchEvent(new FakeEvent("change", { bubbles: true }));
    }
    const box = this.localName === "summary" ? this.parentElement : null;
    if (go && box?.localName === "details") { box.toggleAttribute("open"); box.dispatchEvent(new FakeEvent("toggle")); } // a browser's own default; "toggle" does not bubble
    return go;
  }
}

class Text extends Node {
  constructor(doc, data, type = 3) { super(doc, type, type === 3 ? "#text" : "#comment"); this._data = String(data); tuck(this); }
  get data() { return this._data; }
  set data(v) { this._data = String(v); this.touched(); }
  get length() { return this._data.length; }
  cloneNode() { return new this.constructor(this.ownerDocument, this._data, this.nodeType); }
  get outerHTML() { return this.nodeType === 3 ? esc(this._data) : `<!--${this._data}-->`; }
}
class Comment extends Text { constructor(doc, data) { super(doc, data, 8); } }
class DocumentFragment extends Node {
  constructor(doc) { super(doc, 11, "#document-fragment"); }
  cloneNode(deep) { const f = new DocumentFragment(this.ownerDocument); if (deep) for (const k of this.kids) f.appendChild(k.cloneNode(true)); return f; }
  querySelectorAll(sel) { return this.kids.flatMap((k) => (k.nodeType === 1 ? [...(matches(k, sel) ? [k] : []), ...k.querySelectorAll(sel)] : [])); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
}

/** One compound selector (tag#id.class[attr][attr="v"][attr^="v"]) against an element; a list with "," and a descendant with a space */
function matches(el, selector) {
  return selector.split(",").some((one) => {
    const parts = one.trim().replace(/\s*>\s*/g, " > ").split(/\s+(?![^\[]*\])/); // a ">" stands between two compounds: the parent, not any ancestor
    const compound = (node, text) => {
      const re = /([a-zA-Z][\w-]*|\*)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:(\^?)=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g;
      for (const m of text.matchAll(re)) {
        if (m[1] && m[1] !== "*" && node.localName !== m[1].toLowerCase()) return false;
        if (m[2] && node.getAttribute("id") !== m[2]) return false;
        if (m[3] && !node.classList.contains(m[3])) return false;
        if (m[4]) { const v = node.getAttribute(m[4]); const want = m[6] ?? m[7] ?? m[8]; if (v === null || (want !== undefined && !(m[5] ? v.startsWith(want) : v === want))) return false; }
      }
      return true;
    };
    let node = el;
    if (!compound(node, parts.at(-1))) return false;
    for (let i = parts.length - 2; i >= 0; i -= 1) {
      node = node.parentElement;
      if (parts[i] === ">") { i -= 1; if (!node || !compound(node, parts[i])) return false; continue; } // the parent itself
      while (node && !compound(node, parts[i])) node = node.parentElement;
      if (!node) return false;
    }
    return true;
  });
}

class Element extends Node {
  constructor(doc, name, ns) {
    super(doc, 1, ns ? name : name.toUpperCase());
    Object.assign(this, { localName: ns ? name : name.toLowerCase(), tagName: ns ? name : name.toUpperCase(), namespaceURI: ns || "http://www.w3.org/1999/xhtml", attrs: {} });
    if (this.localName === "input") this.checked = false;
    this.style = { cssText: "", setProperty: (k, v) => { this.style[k] = v; this.touched(); }, removeProperty: (k) => { delete this.style[k]; this.touched(); } };
    const self = this;
    this.classList = {
      contains: (c) => (self.getAttribute("class") || "").split(/\s+/).includes(c),
      add: (...cs) => self.setAttribute("class", [...new Set([...(self.getAttribute("class") || "").split(/\s+/).filter(Boolean), ...cs])].join(" ")),
      remove: (...cs) => self.setAttribute("class", (self.getAttribute("class") || "").split(/\s+/).filter((c) => c && !cs.includes(c)).join(" ")),
      toggle: (c, force) => { const on = force ?? !self.classList.contains(c); self.classList[on ? "add" : "remove"](c); return on; },
    };
    if (this.localName === "template") this.content = new DocumentFragment(doc);
    tuck(this);
    Object.defineProperty(this, "is", { enumerable: true, get: () => this.short });
  }
  /** `<div.card#965>`: the tag, its classes, the story or id it stands for */
  get short() {
    const classes = (this.getAttribute("class") || "").split(/\s+/).filter(Boolean).map((one) => `.${one}`).join("");
    const id = this.getAttribute("data-card") ?? this.getAttribute("data-line") ?? this.getAttribute("id");
    return `<${this.localName}${classes}${id ? `#${id}` : ""}>`;
  }
  get open() { return this.hasAttribute("open"); }
  set open(v) { this.toggleAttribute("open", Boolean(v)); }
  get disabled() { return this.hasAttribute("disabled"); }
  get className() { return this.getAttribute("class") ?? ""; }
  set className(v) { this.setAttribute("class", v); }
  get id() { return this.getAttribute("id") ?? ""; }
  set id(v) { this.setAttribute("id", v); }
  get children() { return this.kids.filter((k) => k.nodeType === 1); }
  get firstElementChild() { return this.children[0] ?? null; }
  get nextElementSibling() { const all = this.parentNode?.children || []; return all[all.indexOf(this) + 1] ?? null; }
  get previousElementSibling() { const all = this.parentNode?.children || []; return all[all.indexOf(this) - 1] ?? null; }
  get attributes() { return Object.entries(this.attrs).map(([name, value]) => ({ name, value })); }
  get dataset() { return new Proxy({}, { get: (_, k) => this.getAttribute(`data-${String(k).replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`) ?? undefined }); }
  setAttribute(name, value) { this.attrs[name] = String(value); this.touched(); }
  getAttribute(name) { return Object.hasOwn(this.attrs, name) ? this.attrs[name] : null; }
  hasAttribute(name) { return Object.hasOwn(this.attrs, name); }
  removeAttribute(name) { delete this.attrs[name]; this.touched(); }
  toggleAttribute(name, force) { const on = force ?? !this.hasAttribute(name); if (on) this.setAttribute(name, ""); else this.removeAttribute(name); return on; }
  matches(sel) { return matches(this, sel); }
  closest(sel) { for (let n = this; n?.nodeType === 1; n = n.parentNode) if (matches(n, sel)) return n; return null; }
  querySelectorAll(sel) { return this.kids.flatMap((k) => (k.nodeType === 1 ? [...(matches(k, sel) ? [k] : []), ...k.querySelectorAll(sel)] : [])); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
  cloneNode(deep) {
    const c = new Element(this.ownerDocument, this.localName, this.namespaceURI === "http://www.w3.org/1999/xhtml" ? null : this.namespaceURI);
    Object.assign(c.attrs, this.attrs);
    if (this.content) c.content = this.content.cloneNode(true);
    if (deep) for (const k of this.kids) c.appendChild(k.cloneNode(true));
    return c;
  }
  get innerHTML() { return this.kids.map((k) => k.outerHTML).join(""); }
  set innerHTML(html) {
    this.ownerDocument.log.push(this);
    const into = this.content || this;
    for (const k of [...into.kids]) into.removeChild(k);
    const stack = [into];
    const doc = this.ownerDocument;
    const re = /<!--([\s\S]*?)-->|<!>|<\/([\w-]+)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+|<)/g;
    for (const m of String(html).matchAll(re)) {
      const top = stack.at(-1);
      if (m[1] !== undefined) top.appendChild(new Comment(doc, m[1]));
      else if (m[0] === "<!>") top.appendChild(new Comment(doc, ""));
      else if (m[2]) { const at = stack.findLastIndex((n) => n.localName === m[2].toLowerCase()); if (at > 0) stack.length = at; }
      else if (m[3]) {
        const el = new Element(doc, m[3], /^(svg|path|circle|g|rect|line|polyline|defs|use)$/.test(m[3]) ? "http://www.w3.org/2000/svg" : null);
        for (const a of m[4].matchAll(/([^\s=>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) el.attrs[a[1]] = unesc(a[2] ?? a[3] ?? a[4] ?? "");
        top.appendChild(el);
        if (!m[5] && !VOID.has(el.localName)) stack.push(el);
      } else top.appendChild(new Text(doc, unesc(m[6])));
    }
  }
  get outerHTML() {
    const attrs = Object.entries(this.attrs).map(([k, v]) => ` ${k}="${esc(v).replace(/"/g, "&quot;")}"`).join("");
    return VOID.has(this.localName) ? `<${this.localName}${attrs}>` : `<${this.localName}${attrs}>${this.innerHTML}</${this.localName}>`;
  }
  focus() {}
  blur() {}
  scrollTo() {}
  scrollIntoView() { this.ownerDocument.scrolledTo = this; } // the test asks where the page was scrolled to
  getBoundingClientRect() { return { x: 0, y: 0, top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0 }; }
}

class Document extends Node {
  constructor() {
    super(null, 9, "#document");
    this.ownerDocument = this;
    this.log = []; // every node a change touched (the parent for a child added or removed): the test asks which card was left alone
    this.documentElement = this.createElement("html");
    this.head = this.createElement("head");
    this.body = this.createElement("body");
    this.documentElement.append(this.head, this.body);
    this.appendChild(this.documentElement);
    this.log.length = 0;
    Object.assign(this, { readyState: "complete", activeElement: this.body });
    tuck(this);
  }
  createElement(tag) { return new Element(this, tag); }
  createElementNS(ns, tag) { return new Element(this, tag, ns === "http://www.w3.org/1999/xhtml" ? null : ns); }
  createTextNode(data) { return new Text(this, data); }
  createComment(data) { return new Comment(this, data); }
  createDocumentFragment() { return new DocumentFragment(this); }
  importNode(node, deep) { return node.cloneNode(deep); }
  createEvent() { return new FakeEvent(""); }
  getElementById(id) { return this.querySelector(`#${id}`); }
  querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
}

for (const name of PREACT) Object.defineProperty(Node.prototype, name, { configurable: true, get: () => undefined,
  set(value) { Object.defineProperty(this, name, { value, writable: true, configurable: true, enumerable: false }); } });

module.exports = { Document, Node, Element, Text, Comment, DocumentFragment, FakeEvent };
