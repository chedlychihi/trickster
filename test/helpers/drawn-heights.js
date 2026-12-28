// Heights for the fake page (docs/features/screens.md, Test plan: "row heights are stubbed"): rows stack downwards, a box
// with a largest height clips, scrolling moves what is under it. The sizes are far from 51 on purpose. Change `size` for late content.
const { Element } = require("./fake-dom");

const has = (el, name) => el.classList.contains(name);
const headOf = (el) => el.hasAttribute("aria-expanded") && el.parentElement?.hasAttribute("data-opener");

/** The largest height the page's own style sheet gives a box of rows, which no fake page loads; 0: none */
const capOf = (el) => (has(el, "went-list") ? 204 : has(el, "lns") ? 176 : el.localName === "ul" && el.parentElement && has(el.parentElement, "pn") ? 212 : 0);

/** Installs the layout for one test → { size, narrow, heightOf(box) } */
function drawn(t) {
  const layout = { narrow: false, width: undefined, size: { row: 80, result: 80, kid: 40, open: 100, group: 30, note: 40 } };
  const sum = (el) => el.children.reduce((all, one) => all + height(one), 0);
  /** The largest height the box has: its own style, else what done.css gives it */
  const limit = (el) => {
    let css = el.style?.maxHeight;
    if (!css && (layout.narrow ? has(el, "done-pair") : el.hasAttribute("data-done-scroll"))) css = "var(--high)";
    if (!css && capOf(el)) css = `${capOf(el)}px`;
    const value = (name) => { for (let n = el; n?.style; n = n.parentElement) if (n.style[name] !== undefined) return n.style[name]; return undefined; };
    const found = String(css || "").replace(/var\((--[\w-]+)(?:,\s*([^)]*))?\)/g, (_, name, other) => value(name) ?? other ?? "").match(/-?[\d.]+(?=px)/g);
    return found ? found.reduce((all, one) => all + Number(one), 0) : Infinity;
  };
  function height(el) {
    const { size } = layout;
    if (el.hasAttribute("hidden")) return 0;
    if (size.grey && has(el, "sk")) return size.grey; // a grey waiting row, only for a test that sets it
    if (has(el, "op-body")) return sum(el) || size.open;
    if (headOf(el)) return size.row;
    if (has(el, "done-kid")) return size.kid;
    if (el.hasAttribute("data-of")) return size.result; // a story of a Done half
    if (size.rep && has(el, "rep")) return size.rep; // a report's row
    if (has(el, "prow") || (el.hasAttribute("data-agent") && !el.hasAttribute("data-opener"))) return size.row;
    if (size.job && el.localName === "li") return size.job; // a check's job
    if (size.line && has(el, "ln")) return size.line; // a log line
    if (size.went && has(el, "done-one")) return size.went; // a "not finished" story
    if (has(el, "gl")) return size.group;
    if (has(el, "p-refused")) return size.note;
    return Math.min(sum(el), limit(el));
  }
  const place = (el) => {
    let y = 0, moved = 0;
    for (let n = el; n.parentElement; n = n.parentElement) {
      for (let before = n.previousElementSibling; before; before = before.previousElementSibling) y += height(before);
      moved += n.parentElement.scrollTop || 0;
    }
    return { y, moved };
  };
  const real = Element.prototype.getBoundingClientRect;
  const made = {
    offsetTop() { return place(this).y; }, offsetHeight() { return height(this); }, clientHeight() { return height(this); },
    scrollHeight() { return Math.max(sum(this), height(this)); },
    offsetWidth() { return layout.width; }, clientWidth() { return layout.width; },
  };
  for (const [name, get] of Object.entries(made)) Object.defineProperty(Element.prototype, name, { configurable: true, get });
  Element.prototype.getBoundingClientRect = function rect() {
    const { y, moved } = place(this), top = y - moved, tall = height(this);
    return { x: 0, y: top, top, left: 0, width: layout.width ?? 100, right: layout.width ?? 100, height: tall, bottom: top + tall };
  };
  t.after(() => { Element.prototype.getBoundingClientRect = real; for (const name of Object.keys(made)) delete Element.prototype[name]; });
  return Object.assign(layout, { heightOf: limit });
}

/** The box that cuts the list this row stands in: the nearest one with a largest height */
function boxOf(el) {
  let box = el.parentElement;
  while (box && !box.style.maxHeight) box = box.parentElement;
  return box;
}

module.exports = { drawn, boxOf, capOf };
