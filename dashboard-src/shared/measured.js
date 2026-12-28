// How high a cut list is: read from its rows as drawn, never from a row height somebody guessed (docs/specs/one-list-behaviour-parts.md, A, A2).
const openPart = (row) => row.querySelector(".op-body")?.getBoundingClientRect().height || 0; // the first one is the row's outermost

/** The first `n` rows of `box` plus what is open further down, in px; null while nothing is drawn */
export function heightOf(box, rows, n) {
  const last = rows[Math.min(n, rows.length) - 1];
  if (!last) return null;
  const end = last.getBoundingClientRect().bottom - box.getBoundingClientRect().top + (box.scrollTop || 0);
  return end > 0 ? rows.slice(n).reduce((sum, row) => sum + openPart(row), end) : null;
}

/** How many rows end below the box's lower edge; null without a layout */
export function under(box, rows) {
  if (!box.clientHeight) return null;
  const edge = box.getBoundingClientRect().bottom + 1;
  return rows.filter((row) => row.getBoundingClientRect().bottom > edge).length;
}

/** The body's height as drawn, and its content's: what it scrolls plus what its lists hold back or scroll, side by side ones once */
export function bodyHeights(box) {
  const now = box.offsetHeight || 0, border = now - (box.clientHeight || 0);
  const columns = new Map();
  for (const list of box.querySelectorAll("[data-fills]")) {
    const more = (list.scrollHeight || 0) - (list.clientHeight || 0), at = list.getBoundingClientRect().left;
    const foot = list.nextElementSibling?.hasAttribute("data-list-foot") ? list.nextElementSibling.offsetHeight || 0 : 0;
    if (more > 0) columns.set(at, (columns.get(at) || 0) + more - foot);
  }
  return { now, max: Math.max(now, (box.scrollHeight || 0) + border) + Math.max(0, ...columns.values()) };
}

/** Tells when a row or its open part changes size. A box whose own height is written may be watched only if that height is never measured back (Section.jsx) */
export function watch(rows, tell) {
  if (typeof ResizeObserver === "undefined") return undefined;
  const observer = new ResizeObserver(tell);
  for (const row of rows) for (const one of [row, row.querySelector(".op-body")]) if (one) observer.observe(one);
  return () => observer.disconnect();
}
