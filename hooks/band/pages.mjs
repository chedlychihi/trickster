// Which rows stand on which page of the section (#1197; #1258, values 1 and 4): plain data, no drawing. Agents first, then
// commands; two or more failures of one kind are one item. Working rows go behind the paging button first, a failure last.
const NAMES = { failed: "failed", long: "taking long", wait: "standing by", run: "working", stopped: "stopped", done: "done" };
const RANK = Object.keys(NAMES);

/** "1 failed, 2 working": the rows by state, trouble first */
const countsOf = (rows) => Object.entries(NAMES).map(([state, name]) => [rows.filter((r) => r.state === state).length, name]).filter(([n]) => n).map(([n, name]) => `${n} ${name}`).join(", ");
const rowsIn = (items) => items.filter((item) => !item.head || !item.open).flatMap((item) => item.group || [item.row]);
const ended = (row) => row.state === "stopped" || row.state === "done";

/** rows (rowsOf, sorted) -> the items: { row } or { group, key, head, open }; `open` is a group's key or a row in it */
export function itemsOf(rows, open = "") {
  return ["agent", "task"].flatMap((kind) => {
    const mine = rows.filter((r) => r.kind === kind);
    const failed = mine.filter((r) => r.state === "failed");
    if (failed.length < 2) return mine.map((row) => ({ kind, row, state: row.state }));
    const key = kind === "agent" ? "group" : "group:tasks";
    const expanded = open === key || failed.some((r) => r.id === open);
    return [{ kind, group: failed, key, head: true, open: expanded, state: "failed" }, ...(expanded ? failed.map((row) => ({ kind, row, state: row.state, grouped: true })) : []),
      ...mine.filter((r) => r.state !== "failed").map((row) => ({ kind, row, state: row.state }))];
  });
}

/** The items that stay on `size` lines, in their order; the pinned one and a group's own line never leave. The calmest
* state goes first, then the longer kind */
export function fit(items, size, pinned = "") {
  const kept = [...items];
  const count = (kind) => kept.filter((item) => item.kind === kind).length;
  while (kept.length > size) {
    const [out] = kept.map((item, at) => ({ item, at })).filter(({ item }) => !item.head && item.row.id !== pinned)
      .sort((a, b) => RANK.indexOf(b.item.state) - RANK.indexOf(a.item.state) || count(b.item.kind) - count(a.item.kind) || b.at - a.at);
    if (!out) break;
    kept.splice(out.at, 1);
  }
  return kept;
}

/**
 * rows -> the page to show on `lines` lines, the paging button's included. A pressed row adds its opened line: with one or
 * two rows one line more, from three rows on the height stays. `keep`: only that many rows and no button (under a question).
 */
export function pageOf(rows, { page = 0, open = "", lines = 5, keep = null } = {}) {
  const items = itemsOf(rows, open);
  if (keep !== null) return { items: fit(items, keep), page: 0, pages: 1, opened: null, expanded: null, more: "", next: 0, back: "", blank: 0 };
  const expanded = items.find((item) => item.head && item.open) || null;
  const first = fit(items, items.length <= lines && !expanded ? lines : Math.max(1, lines - 1));
  const rest = items.filter((item) => !first.includes(item));
  const step = Math.max(1, lines - 1);
  const pagesOf = (list) => Array.from({ length: Math.ceil(list.length / step) }, (_, i) => list.slice(i * step, (i + 1) * step));
  let chunks = [first, ...pagesOf(rest)];
  const isOpen = (item) => !item.grouped && item.row?.id === open;
  // the opened row's line takes a place on its page: what it pushes off starts the next one, on whichever page one looks
  const held = chunks.findIndex((chunk) => chunk.some(isOpen));
  const height = items.length <= 2 ? items.length + 1 : Math.min(items.length, lines);
  if (held >= 0 && !(chunks.length === 1 && chunks[0].length + 1 <= height)) {
    const kept = fit(chunks[held], Math.max(1, height - 2), open);
    const pushed = chunks[held].filter((item) => !kept.includes(item));
    chunks = [...chunks.slice(0, held), kept, ...pagesOf([...pushed, ...chunks.slice(held + 1).flat()])];
  }
  const at = Math.max(0, Math.min(chunks.length - 1, Number.isFinite(page) ? Math.floor(page) : 0));
  const shown = chunks[at];
  const opened = shown.find(isOpen) || null;
  const behind = chunks.slice(at + 1).flat();
  const trouble = countsOf(rowsIn(chunks.slice(0, at).flat()).filter((r) => r.state === "failed" || r.state === "long"));
  const hidden = rowsIn(behind);
  const full = chunks[0].length + (held === 0 ? 1 : 0) + (chunks.length > 1 || expanded ? 1 : 0);
  return {
    items: shown, page: at, pages: chunks.length, expanded, opened,
    // only stopped and done behind: the counts alone say it
    more: !hidden.length ? "" : hidden.every(ended) ? countsOf(hidden) : hidden.every((r) => r.state === hidden[0].state) ? `${hidden.length} more ${NAMES[hidden[0].state]}` : `${hidden.length} more: ${countsOf(hidden)}`,
    next: at + 1 < chunks.length ? at + 1 : 0,
    back: at ? `Back${trouble ? `: ${trouble}` : ""}` : "",
    blank: at ? Math.max(0, full - 1 - shown.length - (opened ? 1 : 0)) : 0,
  };
}
