// #1322 (docs/specs/measured-alignment.md): the alignment finds of `trickster shot --breaks`. `signs` and `head` run in the
// page (serialised with toString: no name from outside the function), `alignLines` judges and prints.
// Tests: test/unit/shot-breaks.test.js.

// sign: largest side; box: smallest drawn box; size, axis, jump: px still allowed; column: px one column spans;
// text: px a sign may follow text; up: levels from a clicked head to its row; wait: ms a measure waits for animations
const LIMITS = { sign: 32, box: 10, size: 1, axis: 1, column: 8, text: 24, jump: 0.5, up: 3, stack: 3, wait: 2000 };

/** One step of a printed path */
function step(el) {
  if (el.id) return `${el.tagName.toLowerCase()}#${el.id}`;
  const same = el.parentElement ? [...el.parentElement.children].filter((one) => one.tagName === el.tagName) : [];
  return `${el.tagName.toLowerCase()}${el.classList.length ? `.${el.classList[0]}` : ""}${same.length > 1 ? `:nth-of-type(${same.indexOf(el) + 1})` : ""}`;
}

/** In the page: every sign, then the pairs of uneven size (by role, or by column over like rows) and off their axis */
function signs(step, limits) {
  const list = [], found = [];
  const steps = (el) => {
    const parts = [];
    for (let at = el; at && at !== document.body; at = at.parentElement) { parts.unshift(step(at)); if (at.id) break; }
    return parts;
  };
  for (const el of document.body ? document.body.querySelectorAll("*") : []) {
    if (el.parentElement.closest("svg")) continue;
    const tag = el.tagName.toLowerCase(), css = getComputedStyle(el), rect = el.getBoundingClientRect();
    if (css.visibility === "hidden" || !rect.width || !rect.height || el.checkVisibility?.({ checkOpacity: true }) === false) continue;
    const text = el.textContent.trim(), free = !el.children.length && css.display !== "inline";
    const char = free && [...text].length === 1 && !/[\p{L}\p{N}]/u.test(text);
    const w = el.offsetWidth ?? parseFloat(css.width), h = el.offsetHeight ?? parseFloat(css.height); // layout: a rotation changes neither
    const box = free && !text && !["svg", "img", "input"].includes(tag) && w >= limits.box && Math.abs(w - h) <= 1
      && (parseFloat(css.borderTopWidth) > 0 || !["rgba(0, 0, 0, 0)", "transparent"].includes(css.backgroundColor));
    if (!(tag === "svg" || tag === "img" || char || box) || !w || w > limits.sign || h > limits.sign) continue;
    let sx = 1, sy = 1; // the scale the eye sees; the rotated box would grow with a rotation
    for (let at = el; at; at = at.parentElement) {
      const { transform, scale } = getComputedStyle(at);
      if (transform !== "none") { const m = new DOMMatrixReadOnly(transform); sx *= Math.hypot(m.a, m.b); sy *= Math.hypot(m.c, m.d); }
      if (scale !== "none") { const [x, y = x] = scale.split(" ").map(Number); sx *= x; sy *= y; }
    }
    list.push({ el, img: tag === "img", box, text: char ? text : "", size: Math.max(w * sx, h * sy),x: rect.left + rect.width / 2, top: rect.top, bottom: rect.bottom,
      part: el.getAttribute("data-part")?.trim().split(/\s+/).join(" "), intended: el.getAttribute("data-intended") || undefined });
  }
  /** signs whose centres stand near the leftmost one; pictures only with pictures */
  const columns = (of) => [true, false].flatMap((img) => {
    const out = [];
    for (const sign of of.filter((one) => one.img === img).sort((a, b) => a.x - b.x)) {
      const last = out.at(-1);
      if (last && sign.x - last[0].x <= limits.column) last.push(sign); else out.push([sign]);
    }
    return out;
  });
  const put = (kind, level, pair, key, role) => found.push({ kind, level, gap: pair[1][key] - pair[0][key], values: pair.map((one) => one[key]),
    paths: pair.map((one) => steps(one.el)), text: pair[0].text, intended: pair[0].intended || pair[1].intended, role });
  const sizes = (of, level, role) => {
    const by = [...of].sort((a, b) => a.size - b.size);
    if (by.length > 1 && by.at(-1).size - by[0].size > limits.size) put("sign size", level, [by[0], by.at(-1)], "size", role);
  };
  const roles = {};
  for (const sign of list) if (sign.part) (roles[JSON.stringify([sign.part, sign.img])] ||= []).push(sign);
  for (const of of Object.values(roles)) { sizes(of, "note", of[0].part); sizes(of.filter((one) => !one.box), "break", of[0].part); }
  const items = new Set(document.body?.querySelectorAll("[data-part]"));
  const inside = new Map(); // element -> the signs it is or holds, in page order: one walk up a sign, never one search an element
  for (const sign of list) for (let at = sign.el; at; at = at.parentElement) { if (!inside.has(at)) inside.set(at, []); inside.get(at).push(sign); }
  for (const parent of document.body ? [document.body, ...document.body.querySelectorAll("*")] : []) {
    if (parent.closest("svg") || parent.children.length < 2) continue;
    const alike = {};
    for (const kid of parent.children) (alike[`${kid.tagName}.${kid.classList[0] || ""}`] ||= []).push(kid);
    for (const kids of Object.values(alike)) {
      if (kids.length < 2) continue;
      for (const kid of kids) items.add(kid);
      const boxes = kids.map((kid) => kid.getBoundingClientRect()).filter((one) => one.height);
      if (boxes.length < limits.stack || !boxes.every((one, at) => !at || one.top >= boxes[at - 1].bottom - 1)) continue;
      items.add(parent);
      for (const heads of [true, false]) {
        const picks = kids.flatMap((kid) => {
          const area = heads ? kid.querySelector(":scope>summary") || kid.firstElementChild : kid;
          return columns((inside.get(area) || []).filter((one) => !one.part)).map((column) => column.sort((a, b) => a.top - b.top)[0]);
        });
        for (const column of columns(picks)) {
          if (column.length < limits.stack) continue;
          sizes(column, "note");
          const solid = column.filter((one) => !one.box);
          if (heads && solid.length >= limits.stack) sizes(solid, "break");
        }
      }
    }
  }
  /** text ends shortly before the sign on its line: its x follows the words */
  const running = (sign) => {
    for (let at = sign.el; at !== document.body; at = at.parentElement) for (let before = at.previousSibling; before; before = before.previousSibling) {
      // the first box wholly above the sign ends the walk: what stands before it is above the line too
      const box = before.nodeType === 1 && before.getBoundingClientRect();
      if (box && box.height && box.bottom <= sign.top) return false;
      if (!before.textContent.trim()) continue;
      const range = document.createRange(); range.selectNodeContents(before);
      if ([...range.getClientRects()].some((r) => r.width > 1 && r.top < sign.bottom && sign.top < r.bottom && r.right <= sign.x && sign.x - r.right <= limits.text)) return true;
    }
    return false;
  };
  const follows = new Set(list.filter(running));
  const held = [...inside].filter(([at, of]) => items.has(at) && of[0].el !== at).map(([at, of]) => [at, of.filter((sign) => !follows.has(sign))]);
  const innermost = (a, b) => { for (let at = a.el.parentElement; at; at = at.parentElement) if (items.has(at) && at.contains(b.el)) return at; return null; };
  for (const [item, of] of held) for (const column of columns(of)) {
    const own = new Set(column), inOrder = of.filter((one) => own.has(one)), right = column.at(-1).x; // a column is sorted by x
    let best;
    const gap = () => (best ? best[1].x - best[0].x : limits.axis);
    for (const a of inOrder) {
      if (right - a.x <= gap()) continue; // nothing is far enough right of it: aligned rows cost one look each
      for (const b of inOrder) if (b.x - a.x > gap() && (a.bottom <= b.top || b.bottom <= a.top) && innermost(a, b) === item) best = [a, b];
    }
    if (best) put("off axis", best.some((one) => one.box) ? "note" : "break", best, "x");
  }
  return found;
}

/** In the page: the row of a clicked head, closed or open; null when the selector matches nothing */
function head(selector, limits) {
  const el = document.querySelector(selector);
  if (!el) return null;
  const like = (one) => [...one.parentElement.children].some((other) => other !== one && other.tagName === one.tagName && other.classList[0] === one.classList[0]);
  const chain = [el];
  for (let at = el, up = 0; up < limits.up && !like(at) && at.parentElement !== document.body; up++) chain.push((at = at.parentElement));
  const row = chain.at(-1), box = row.getBoundingClientRect(), outer = row.parentElement.getBoundingClientRect();
  const px = { "left inset": box.left - outer.left, "right inset": outer.right - box.right };
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let text;
  while ((text = walk.nextNode())) if (text.textContent.trim()) break;
  if (text) {
    const range = document.createRange(); range.selectNodeContents(text);
    const at = range.getBoundingClientRect();
    px["text left"] = at.left - outer.left; px["text top"] = at.top - box.top;
  }
  const look = chain.flatMap((one) => {
    const css = getComputedStyle(one);
    return [["radius", css.borderRadius], ["margin", css.margin], ["outline", css.outlineStyle === "none" ? "none" : `${css.outlineWidth} ${css.outlineStyle}`]];
  });
  let top = box.top; // the place on the page: what a step scrolled does not count
  for (let at = row.parentElement; at; at = at.parentElement) top += at.scrollTop;
  return { px, look, top, intended: el.getAttribute("data-intended") || undefined };
}

/** An expression that runs after the animations that end within the wait; a scroll-driven one never does, a longer one is not waited for */
const settled = (then) => `Promise.race([new Promise((done) => setTimeout(done, ${LIMITS.wait})), Promise.all(document.getAnimations()
  .filter((a) => a.playState === "running" && a.timeline === document.timeline && a.effect.getComputedTiming().endTime - a.currentTime <= ${LIMITS.wait})
  .map((a) => a.finished.catch(() => null)))]).then(() => ${then})`;
const signsExpression = () => settled(`(${signs})(${step}, ${JSON.stringify(LIMITS)})`);
const headExpression = (selector) => settled(`(${head})(${JSON.stringify(selector)}, ${JSON.stringify(LIMITS)})`);

/** One line a jumped row; `before` and `after` are what `head` read */
function jumpLine({ selector, before, after }, clean) {
  const name = clean(selector, 160);
  if (!after) return `note: jumps open not compared ${name} (gone after the click)`;
  const moved = Object.keys(before.px).filter((key) => key in after.px && Math.abs(before.px[key] - after.px[key]) > LIMITS.jump)
    .map((key) => `${key} ${before.px[key].toFixed(1)} to ${after.px[key].toFixed(1)}`);
  const changed = before.look.flatMap(([key, value], at) => (after.look[at] && after.look[at][1] !== value ? [`${key} ${value} to ${after.look[at][1]}`] : []));
  // a row that only moved (a one-open list closed the one above) is no fault
  if (!moved.length && !changed.length) return Math.abs(before.top - after.top) > LIMITS.jump ? `note: jumps open ${name} (row moved from ${before.top.toFixed(1)} to ${after.top.toFixed(1)})` : null;
  const why = before.intended || after.intended;
  return `${why ? "note" : "break"}: jumps open ${name} (${[...moved, ...changed].join("; ")})${why ? ` (intended: ${clean(why, 80)})` : ""}`;
}

/** The last 4 steps of each path, longer while the two read the same */
function shown([one, other]) {
  let length = 4;
  const cut = (path) => path.slice(-length).join(">") || "body";
  while (cut(one) === cut(other) && length < Math.max(one.length, other.length)) length++;
  return [cut(one), cut(other)];
}

/** The records of `signs` and of the clicked heads → { lines, roles: the data-part names that have a size line } */
function alignLines(records, clean) {
  const best = new Map(), jumps = [], roles = new Set();
  for (const record of records) {
    if (record.kind === "jumps") { const line = jumpLine(record, clean); if (line) jumps.push(line); continue; }
    if (record.kind !== "sign size" && record.kind !== "off axis") continue;
    if (record.role) roles.add(record.role);
    const paths = shown(record.paths), level = record.intended ? "note" : record.level;
    // one line a find and parent: a break before a note, then the largest difference
    const key = `${record.kind} ${paths[0].replace(/:nth-of-type\(\d+\)/g, "").split(">").slice(0, -1).join(">")}`;
    const rank = level === "break" ? 1 : 0, old = best.get(key);
    if (old && (old.rank > rank || (old.rank === rank && old.gap >= record.gap))) continue;
    const [first, second] = paths.map((path) => clean(path, 160)), [a, b] = record.values;
    const what = record.kind === "off axis" ? `${record.gap.toFixed(1)}px from ${second}` : `${a.toFixed(1)}px, ${b.toFixed(1)}px at ${second}`;
    best.set(key, { rank, gap: record.gap, line: `${level}: ${record.kind} ${first} "${clean(record.text, 40)}" (${what})${record.intended ? ` (intended: ${clean(record.intended, 80)})` : ""}` });
  }
  return { lines: [...[...best.values()].map((one) => one.line), ...jumps], roles };
}

module.exports = { alignLines, signsExpression, headExpression };
