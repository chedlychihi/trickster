// Which rows stand on which page of the section (#1197, docs/specs/menu-section.md, Spec value 1): plain data, no drawing.
const NAMES = { failed: "failed", long: "taking long", wait: "standing by", run: "working", stopped: "stopped", done: "done" };

/** "1 failed, 2 working": the rows by state, trouble first */
const countsOf = (rows) => Object.entries(NAMES).map(([state, name]) => [rows.filter((r) => r.state === state).length, name]).filter(([n]) => n).map(([n, name]) => `${n} ${name}`).join(", ");
const rowsIn = (items) => items.flatMap((item) => item.group || [item.row]);
const ended = (row) => row.state === "stopped" || row.state === "done";

/**
 * rows (rowsOf, sorted) -> the page to show. Several failures are one item; `open: "group"` lists each below it.
 * `size` rows stand on a page; a row opened on a full page takes the calmest row's line, so the height stays.
 */
export function pageOf(rows, { page = 0, open = "", size = 4 } = {}) {
  const failed = rows.filter((r) => r.state === "failed");
  let items = rows.map((row) => ({ row }));
  // a failure opened inside the group keeps the group open
  const expanded = failed.length > 1 && (open === "group" || failed.some((r) => r.id === open));
  if (failed.length > 1) {
    const each = expanded ? failed.map((row) => ({ row })) : [];
    items = [{ group: failed }, ...each, ...rows.filter((r) => r.state !== "failed").map((row) => ({ row }))];
  }
  const pages = Math.max(1, Math.ceil(items.length / size));
  const at = Math.max(0, Math.min(pages - 1, Number.isFinite(page) ? Math.floor(page) : 0));
  const start = at * size, shown = items.slice(start, start + size), behind = items.slice(start + size);
  const i = shown.findIndex((item) => item.row?.id === open);
  const hidden = i >= 0 && shown.length === size && i < size - 1 ? [shown.pop(), ...behind] : behind;
  const rest = rowsIn(hidden);
  const trouble = countsOf(rowsIn(items.slice(0, start)).filter((r) => r.state === "failed" || r.state === "long"));
  return {
    items: shown, page: at, pages, expanded,
    opened: shown.findIndex((item) => (item.group ? open === "group" : item.row.id === open)),
    // only stopped and done behind: the counts alone say it
    more: rest.length ? `${rowsIn(behind).every(ended) ? "" : `${rest.length} more: `}${countsOf(rest)}` : "",
    next: at + 1 < pages ? at + 1 : 0,
    back: at ? `Back${trouble ? `: ${trouble}` : ""}` : "",
    blank: at ? size - shown.length : 0,
  };
}
