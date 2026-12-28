// The tiled board's placing rules (docs/specs/board-tiles.md, "The rules" and "Saved layout"), pure: the saved list, rows of 12, moving
// and widening. A row is what fits in 12, worked out from the whole saved list.
export const ORDER = ["needs", "checks", "agents", "plan", "done", "columns"];
const LOW = 4, FULL = 12; // the narrowest tile, a whole row

export function readLayout(text) {
  let kept = null;
  try { kept = JSON.parse(text); } catch { /* broken: the standard one */ }
  const tiles = [];
  for (const one of kept?.v === 1 && Array.isArray(kept.tiles) ? kept.tiles : []) {
    if (!ORDER.includes(one?.id) || tiles.some((other) => other.id === one.id)) continue;
    const w = one.id !== "columns" && Number.isInteger(one.w) && one.w >= LOW && one.w <= FULL ? one.w : FULL;
    tiles.push({ id: one.id, w, ...(Number.isFinite(one.h) ? { h: one.h } : {}) });
  }
  // one the entry does not name stands after the one before it in the standard order
  ORDER.forEach((id, at) => {
    if (!tiles.some((one) => one.id === id)) tiles.splice(tiles.findIndex((one) => one.id === ORDER[at - 1]) + 1, 0, { id, w: FULL, added: true });
  });
  return tiles;
}

/** A tile the entry did not name (`added`) never parts a saved row: it gets its own row after it */
const rowsOf = (tiles) => {
  const rows = [], late = [];
  let taken = FULL;
  const own = () => rows.push(...late.splice(0).map((one) => [one]));
  for (const { added, ...one } of tiles) {
    if (added) { late.push(one); continue; }
    if (taken + one.w > FULL) { own(); rows.push([]); taken = 0; }
    rows.at(-1).push(one);
    taken += one.w;
  }
  own();
  return rows;
};
/** The list in the order it is drawn: what is stored */
export const inRows = (tiles) => rowsOf(tiles).flat();
/** The last tile of a row takes what is free: then every row is 12 and rows stay rows however the list is changed */
const filled = (row) => row.map((one, at) => (at + 1 < row.length ? one : { ...one, w: FULL - row.slice(0, -1).reduce((sum, other) => sum + other.w, 0) }));
const even = (row) => row.map((one) => ({ ...one, w: FULL / row.length }));

/** [{id, row, col, span}] of the drawn tiles */
export function placeLayout(tiles, hidden = new Set()) {
  return rowsOf(tiles).map((row) => row.filter((one) => !hidden.has(one.id))).filter((row) => row.length).flatMap((row, at) => {
    let col = 1;
    return filled(row).map((one) => { const place = { id: one.id, row: at + 1, col, span: one.w }; col += one.w; return place; });
  });
}

const COLUMNS = { refused: "The columns stay full width" }, THREE = { refused: "Three in a row is the most" };

/** `way` "up", "down": a row of its own; "left", "right": a swap, alone the row above at its end, the row below at its start */
export function moveTile(tiles, id, way) {
  const rows = rowsOf(tiles).map(filled), r = rows.findIndex((row) => row.some((one) => one.id === id));
  const row = rows[r], at = row.findIndex((one) => one.id === id), tile = row[at];
  const back = way === "up" || way === "left", same = { tiles };
  const rest = even(row.filter((one) => one !== tile));
  if (way === "up" || way === "down") {
    const alone = { ...tile, w: FULL };
    if (rest.length) rows.splice(r, 1, ...(back ? [[alone], rest] : [rest, [alone]]));
    else if (rows[back ? r - 1 : r + 1]) [rows[r], rows[back ? r - 1 : r + 1]] = [rows[back ? r - 1 : r + 1], rows[r]];
    else return same;
  } else if (rest.length) {
    if (id === "columns") return COLUMNS;
    const other = at + (back ? -1 : 1);
    if (!row[other]) return same;
    [row[at], row[other]] = [row[other], row[at]];
  } else {
    if (id === "columns") return COLUMNS;
    const next = rows[back ? r - 1 : r + 1];
    if (!next) return same;
    if (next.some((one) => one.id === "columns")) return COLUMNS;
    if (next.length >= FULL / LOW) return THREE;
    rows[back ? r - 1 : r + 1] = even(back ? [...next, tile] : [tile, ...next]);
    rows.splice(r, 1);
  }
  return { tiles: rows.flat() };
}

/** `id` let go on the tile `on`: "left", "right" beside it, "up", "down" a row of its own above or below its row. The same list when
 *  nothing would move */
export function dropTile(tiles, id, on, side) {
  const rows = rowsOf(tiles).map(filled), from = rows.find((row) => row.some((one) => one.id === id));
  const to = rows.find((row) => row.some((one) => one.id === on));
  const tile = from.find((one) => one.id === id), rest = from.filter((one) => one !== tile);
  let made;
  if (side === "left" || side === "right") {
    if (on === id) return { tiles };
    if (id === "columns" || on === "columns") return COLUMNS;
    if (to !== from && to.length >= FULL / LOW) return THREE;
    const row = from === to ? rest : [...to];
    row.splice(row.findIndex((one) => one.id === on) + (side === "right" ? 1 : 0), 0, tile);
    made = rows.map((one) => (one === to ? (from === to ? row : even(row)) : one === from ? even(rest) : one));
  } else {
    const alone = [{ ...tile, w: FULL }];
    made = rows.flatMap((one) => {
      const kept = one === from ? even(rest) : one;
      if (one !== to) return [kept];
      return side === "up" ? [alone, kept] : [kept, alone];
    });
  }
  const drawn = (list) => list.map((one) => `${one.id}:${one.w}`).join();
  return drawn(made.flat()) === drawn(rows.flat()) ? { tiles } : { tiles: made.flat() };
}

/** The line at the right of `id` moved by `by` columns: `id` gains what its neighbour gives. The same list when nothing changes */
export function widen(tiles, id, by) {
  const rows = rowsOf(tiles).map(filled), row = rows.find((one) => one.some((tile) => tile.id === id));
  const at = row.findIndex((one) => one.id === id), a = row[at], b = row[at + 1];
  const move = b ? Math.max(LOW - a.w, Math.min(by, b.w - LOW)) : 0;
  if (!move) return tiles;
  row[at] = { ...a, w: a.w + move };
  row[at + 1] = { ...b, w: b.w - move };
  return rows.flat();
}
