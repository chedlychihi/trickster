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

/** The body's height as drawn, and its content's: what it scrolls plus what its cut lists hold back, side by side ones once */
export function bodyHeights(box, sized) {
  const now = box.offsetHeight || 0, border = now - (box.clientHeight || 0);
  if (sized) return { now, max: (box.scrollHeight || 0) + border };
  const columns = new Map();
  for (const list of box.querySelectorAll("[data-fills]")) {
    const more = (list.scrollHeight || 0) - (list.clientHeight || 0), at = list.getBoundingClientRect().left;
    const foot = list.nextElementSibling?.hasAttribute("data-list-foot") ? list.nextElementSibling.offsetHeight || 0 : 0;
    if (more > 0) columns.set(at, (columns.get(at) || 0) + more - foot);
  }
  return { now, max: now + Math.max(0, ...columns.values()) };
}

/** Tells when a row or its open part changes size. Never the box itself: its height is what gets written */
export function watch(rows, tell) {
  if (typeof ResizeObserver === "undefined") return undefined;
  const observer = new ResizeObserver(tell);
  for (const row of rows) for (const one of [row, row.querySelector(".op-body")]) if (one) observer.observe(one);
  return () => observer.disconnect();
}
