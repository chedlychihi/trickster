// #1181 (docs/specs/design-polish.md, Spec value 2): `trickster shot --breaks`. The page measures (`collect`, run in the browser),
// a plain function judges (`judge`). A record is one thing the page found: { kind, path, text, w, h, intended? } plus the kind's facts.
// The alignment finds (#1322) are in shot-align.js.
// Page text is data only: cleaned and cut to 40 characters. Tests: test/unit/shot-breaks.test.js.

const { alignLines } = require("./shot-align");

const clean = (text, max) => [...String(text ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim()].slice(0, max).join("");

/** kind → "break", "note" or null (no fault) */
const RULES = {
  scrollbar: (r) => (!(r.room > 0) || r.style === "own" ? null : r.style === "none" ? "break" : "note"),
  "cut row": (r) => (!(r.hidden >= 3 && r.shown >= 3) ? null : ["hidden", "clip"].includes(r.overflow) ? "break" : ["auto", "scroll"].includes(r.overflow) ? "note" : null),
  "cut text": (r) => (!r.clipped ? null : r.full ? "note" : "break"),
  "nested scroll": (r) => (r.inScroll ? "note" : null),
  edge: () => "break", // #1228: left edges 1-6 px apart
  "out of line": (r) => {
    const starts = r.starts || [], usual = [...starts].sort((a, b) => starts.filter((x) => x === b).length - starts.filter((x) => x === a).length)[0];
    const off = starts.filter((one) => one !== usual);
    return starts.length >= 4 && off.length === 1 && Math.abs(off[0] - usual) > 6 && Math.abs(off[0] - usual) <= 40 ? "note" : null; // up to 6 px: edge
  },
};

/** #1187: elements of one `data-part` and state whose type size, weight, corner or inner space differ, themselves or a direct
 * child → one note a part and state, never a break. shortcut: children are paired by place, up to the shorter count */
function changedParts(records) {
  const groups = new Map();
  for (const record of records) {
    if (record.kind !== "part" || record.intended || record.w <= 2 || record.h <= 2) continue;
    const key = JSON.stringify([record.part, record.state]);
    groups.set(key, [...(groups.get(key) || []), record]);
  }
  const same = (one, other) => ["size", "weight", "corner", "space"].every((name) => one?.[name] === other?.[name]);
  const differs = (one, other) => !same(one.look, other.look) || one.kids.some((kid, at) => at < other.kids.length && !same(kid, other.kids[at]));
  return [...groups.values()].flatMap(([first, ...rest]) => {
    const odd = rest.find((one) => differs(first, one));
    return odd ? [`note: changed part "${clean(first.part, 40)}"${first.state ? ` (${clean(first.state, 40)})` : ""}: ${clean(odd.path, 160)} differs from ${clean(first.path, 160)}`] : [];
  });
}

/** The printed lines: one a find, then `breaks: <n>`. `known`: the lines of the Before picture, which come out as old: */
function judge(records, { known = [] } = {}) {
  const before = new Set(known.map((line) => line.trim().replace(/^old: /, "break: ")));
  const lines = new Set();
  for (const record of records) {
    const font = record.kind === "font"; // a font has no box and no path
    let level = font ? "break" : RULES[record.kind]?.(record);
    if (!level || (!font && (record.w <= 2 || record.h <= 2))) continue;
    if (record.intended) level = "note";
    let line = font ? `${level}: font not loaded "${clean(record.text, 40)}"` : `${level}: ${record.kind} ${clean(record.path, 160)} "${clean(record.text, 40)}"`;
    if (record.intended) line += ` (intended: ${clean(record.intended, 80)})`;
    lines.add(before.has(line) ? line.replace(/^\w+: /, "old: ") : line);
  }
  const align = alignLines(records, clean); // sign size wins over changed part
  for (const line of [...align.lines, ...changedParts(records.filter((r) => !align.roles.has([r.part, r.state].filter(Boolean).join(" "))))]) lines.add(before.has(line) ? line.replace(/^\w+: /, "old: ") : line);
  return [...lines, `breaks: ${[...lines].filter((line) => line.startsWith("break: ")).length}`];
}

/** Runs in the page (serialised with toString: no name from outside this function) → the records */
function collect() {
  const records = [], root = document.documentElement;
  const step = (el) => {
    const same = el.parentElement ? [...el.parentElement.children].filter((one) => one.tagName === el.tagName) : [];
    const cls = el.classList.length ? `.${el.classList[0]}` : "";
    return `${el.tagName.toLowerCase()}${cls}${same.length > 1 ? `:nth-of-type(${same.indexOf(el) + 1})` : ""}`;
  };
  const path = (el) => {
    const parts = [];
    for (let at = el; at && at !== document.body && at !== root && parts.length < 4; at = at.parentElement) {
      if (at.id) { parts.unshift(`${at.tagName.toLowerCase()}#${at.id}`); break; }
      parts.unshift(step(at));
    }
    return parts.join(">") || "body";
  };
  const add = (kind, el, text, facts, box = el.getBoundingClientRect()) => records.push({ kind, path: path(el), text: String(text || "").trim().slice(0, 200),
    w: Math.round(box.width), h: Math.round(box.height), intended: el.getAttribute("data-intended") || undefined, ...facts });
  const scrolls = (value) => value === "auto" || value === "scroll";
  const webkit = [];
  const read = (rules) => {
    for (const rule of rules) {
      if (rule.selectorText?.includes("::-webkit-scrollbar")) for (const one of rule.selectorText.split(",")) if (one.includes("::-webkit-scrollbar")) webkit.push(one.split("::-webkit-scrollbar")[0].trim() || "*");
      if (rule.cssRules) read(rule.cssRules);
    }
  };
  for (const sheet of document.styleSheets) { try { read(sheet.cssRules); } catch { continue; /* another origin's sheet cannot be read */ } }
  const ownBar = (el) => webkit.some((one) => { try { return el.matches(one); } catch { return false; /* a selector the page cannot match alone */ } });
  const styleOf = (el, css) => ((css.scrollbarWidth && css.scrollbarWidth !== "auto") || (css.scrollbarColor && css.scrollbarColor !== "auto") ? "standard" : ownBar(el) ? "own" : "none");
  const filled = (css) => !["rgba(0, 0, 0, 0)", "transparent"].includes(css.backgroundColor) || parseFloat(css.borderTopWidth) > 0 || parseFloat(css.borderBottomWidth) > 0;
  const textOf = (el) => [...el.childNodes].filter((node) => node.nodeType === 3 && node.textContent.trim());
  const full = (el, text) => { const named = el.closest("[title],[aria-label]"); return Boolean(named) && [named.getAttribute("title"), named.getAttribute("aria-label")].some((one) => one && one.includes(text.trim())); };
  if (window.innerWidth > root.clientWidth) add("scrollbar", root, document.title, { room: window.innerWidth - root.clientWidth, style: styleOf(root, getComputedStyle(root)) });
  const cutRows = new Set();
  /** the nearest ancestor that clips `el` in `axis` ("Y" or "X"), below the page; a fixed box escapes it. shortcut: an absolute box positioned outside its clipper still counts */
  const clipper = (el, axis) => {
    for (let at = el; at && at !== document.body && at !== root; at = at.parentElement) {
      if (at !== el && getComputedStyle(at)[`overflow${axis}`] !== "visible") return at;
      if (getComputedStyle(at).position === "fixed") return null;
    }
    return null;
  };
  /** the left edge the eye sees: a box's or picture's, else the first text's; null when not start-aligned or nothing is seen */
  const edgeOf = (el) => {
    const css = getComputedStyle(el), box = el.getBoundingClientRect();
    if (!box.width || !box.height || css.visibility === "hidden" || ["absolute", "fixed"].includes(css.position) || css.display === "inline"
      || css.direction === "rtl" || !["start", "left"].includes(css.textAlign) || (css.display.includes("flex") && /center|end|right/.test(css.justifyContent))) return null;
    if (["svg", "img", "input"].includes(el.tagName.toLowerCase()) || filled(css)) return { el, left: box.left, mid: box.left + box.width / 2 };
    for (const node of el.childNodes) {
      if (node.nodeType === 3 && node.textContent.trim()) {
        const range = document.createRange(); range.selectNodeContents(node);
        const first = range.getClientRects()[0];
        if (first) return { el, left: first.left };
      }
      if (node.nodeType === 1 && node.getBoundingClientRect().height) { const inner = edgeOf(node); return inner && { ...inner, el }; }
    }
    return null;
  };
  /** one find a column: edges a few px off the most common one; centred boxes (same middle) are none */
  const edges = (parent, cells) => {
    const sign = (cell) => !cell.textContent.trim() && (cell.matches("svg,img") || cell.querySelector("svg,img") || (cell.offsetWidth <= 32 && cell.offsetHeight <= 32)); // signs: "off axis" judges them
    const found = cells.filter((cell) => !sign(cell)).map(edgeOf).filter(Boolean), count = new Map();
    for (const one of found) count.set(Math.round(one.left), [(count.get(Math.round(one.left))?.[0] || 0) + 1, one]);
    const usual = [...count.values()].reduce((best, next) => (next[0] > best[0] ? next : best), [0])[1];
    const off = found.find((one) => { const gap = Math.abs(one.left - usual.left); return gap > 0.9 && gap < 6.1 && !(one.mid !== undefined && Math.abs(one.mid - usual.mid) <= 0.6); });
    const why = off?.el.closest("[data-intended]")?.getAttribute("data-intended");
    if (off) add("edge", parent, off.el.textContent, why ? { intended: why } : {});
  };
  /** siblings under each other, and in like rows (from 2) each column */
  const stacked = (parent) => {
    const kids = [...parent.children].filter((kid) => kid.getBoundingClientRect().height && !["absolute", "fixed"].includes(getComputedStyle(kid).position));
    if (kids.length < 2 || kids.some((kid, at) => at && kid.getBoundingClientRect().top < kids[at - 1].getBoundingClientRect().bottom - 1)) return;
    edges(parent, kids);
    const alike = {};
    for (const kid of kids) (alike[`${kid.tagName}.${kid.className}`] ||= []).push(kid);
    for (const rows of Object.values(alike)) {
      const columns = rows.length < 2 ? 0 : rows.reduce((least, row) => Math.min(least, row.children.length), Infinity);
      for (let at = 0; at < columns; at++) edges(parent, rows.map((row) => row.children[at]));
    }
  };
  if (document.body) stacked(document.body);
  const lookOf = (css) => ({ size: css.fontSize, weight: css.fontWeight, corner: css.borderRadius, space: css.padding });
  for (const el of document.body ? document.body.querySelectorAll("*") : []) {
    const css = getComputedStyle(el), box = el.getBoundingClientRect();
    if (css.visibility === "hidden" || !box.width || !box.height || el.checkVisibility?.() === false) continue; // a closed <details> still measures
    const label = el.textContent;
    const named = el.getAttribute("data-part")?.trim(); // first word the part, the rest its state
    if (named) { const [part, ...state] = named.split(/\s+/); add("part", el, label, { part, state: state.join(" "), look: lookOf(css), kids: [...el.children].map((kid) => lookOf(getComputedStyle(kid))) }); }
    const scroller = (scrolls(css.overflowY) && el.scrollHeight > el.clientHeight + 1) || (scrolls(css.overflowX) && el.scrollWidth > el.clientWidth + 1);
    const barY = el.offsetWidth - el.clientWidth - parseFloat(css.borderLeftWidth) - parseFloat(css.borderRightWidth);
    const barX = el.offsetHeight - el.clientHeight - parseFloat(css.borderTopWidth) - parseFloat(css.borderBottomWidth);
    if ((scrolls(css.overflowY) || scrolls(css.overflowX)) && el.clientWidth) add("scrollbar", el, label, { room: Math.round(Math.max(barY, barX)), style: styleOf(el, css) });
    if (scroller) for (let at = el.parentElement; at && at !== document.body && at !== root; at = at.parentElement) {
      const outer = getComputedStyle(at);
      if ((scrolls(outer.overflowY) && at.scrollHeight > at.clientHeight + 1) || (scrolls(outer.overflowX) && at.scrollWidth > at.clientWidth + 1)) { add("nested scroll", el, label, { inScroll: true }); break; }
    }
    const ellipsis = css.textOverflow === "ellipsis" && css.overflowX !== "visible";
    const clamped = css.webkitLineClamp && css.webkitLineClamp !== "none";
    if (label.trim() && ((ellipsis && el.scrollWidth > el.clientWidth + 1) || (clamped && el.scrollHeight > el.clientHeight + 1)
      || (css.overflowX !== "visible" && !scrolls(css.overflowX) && textOf(el).length && el.scrollWidth > el.clientWidth + 1))) add("cut text", el, label, { clipped: true, ellipsis, full: full(el, label) });
    // what crosses an edge: this element's lines of text, and itself when it is a filled or bordered box
    const rects = textOf(el).flatMap((node) => { const range = document.createRange(); range.selectNodeContents(node); return [...range.getClientRects()]; });
    const down = clipper(el, "Y");
    if (down && !cutRows.has(down)) {
      const view = down.getBoundingClientRect(), style = getComputedStyle(down);
      const top = view.top + down.clientTop, bottom = top + down.clientHeight;
      for (const rect of [...rects, ...(filled(css) ? [box] : [])]) {
        const edge = rect.top < bottom && rect.bottom > bottom ? bottom : rect.top < top && rect.bottom > top ? top : null;
        if (edge === null) continue;
        const inside = edge === bottom ? edge - rect.top : rect.bottom - edge, hidden = rect.height - inside;
        if (inside < 3 || hidden < 3) continue;
        cutRows.add(down);
        add("cut row", el, label, { overflow: style.overflowY, hidden: Math.round(hidden), shown: Math.round(inside), intended: el.getAttribute("data-intended") || down.getAttribute("data-intended") || undefined });
        break;
      }
    }
    // a line cut off sideways by an ancestor (no ellipsis of its own)
    const side = !ellipsis && rects.length ? clipper(el, "X") : null;
    if (side && ["hidden", "clip"].includes(getComputedStyle(side).overflowX) && getComputedStyle(side).textOverflow !== "ellipsis") {
      const edge = side.getBoundingClientRect().left + side.clientLeft + side.clientWidth;
      if (rects.some((rect) => edge - rect.left >= 3 && rect.right - edge >= 3)) add("cut text", el, label, { clipped: true, ellipsis: false, full: full(el, label) });
    }
    if (!el.closest("svg")) stacked(el);
    // like rows: 4 or more siblings of one tag and class under each other; each column's left edge
    const kids = [...el.children], alike = {};
    for (const kid of kids) (alike[`${kid.tagName}.${kid.className}`] ||= []).push(kid);
    for (const rows of Object.values(alike)) {
      if (rows.length < 4 || new Set(rows.map((row) => Math.round(row.getBoundingClientRect().top))).size !== rows.length) continue;
      for (let at = -1; at < Math.min(...rows.map((row) => row.children.length)); at++) {
        const cells = rows.map((row) => (at < 0 ? row : row.children[at]));
        const starts = cells.map((cell) => Math.round(cell.getBoundingClientRect().left));
        if (new Set(starts).size !== 2) continue;
        const odd = starts.findIndex((one) => starts.filter((x) => x === one).length === 1);
        if (odd >= 0) add("out of line", el, cells[odd].textContent, { starts });
      }
    }
  }
  for (const face of document.fonts) if (face.status === "error") records.push({ kind: "font", text: face.family.replace(/^["']|["']$/g, "") });
  return records;
}

module.exports = { judge, collect };
