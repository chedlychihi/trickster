// Panel sizes, kept in this browser per project (docs/specs/board-tiles.md, "Saved layout"): a section's height in px in the saved
// layout, the share of two halves beside it. A broken or foreign value counts as none; a size is clamped where drawn, never rewritten there.
import { useState } from "preact/hooks";

const project = () => document.getElementById("app")?.getAttribute("data-project") ?? "";
const refused = new Map(); // what storage would not take: it lasts until the page closes
const read = (name) => {
  if (refused.has(name)) return refused.get(name);
  try { const kept = JSON.parse(localStorage.getItem(`${name}:${project()}`) ?? "{}"); return kept && typeof kept === "object" && !Array.isArray(kept) ? kept : {}; } catch { return {}; }
};
const write = (name, value) => { try { localStorage.setItem(`${name}:${project()}`, JSON.stringify(value)); refused.delete(name); } catch { refused.set(name, value); } };

export const clamp = (value, min, max) => Math.min(max, Math.max(min, Math.round(value)));

/** One share: `value` within its limits, `set(v)` keeps it, `set(v, false)` only draws it (a drag), `reset()` goes back to `start` */
export function useSize(name, start, min, max) {
  const [drawn, setDrawn] = useState(undefined), [, turn] = useState(0);
  const kept = drawn ?? read("trickster-size")[name];
  const done = (value) => {
    const { [name]: _gone, ...rest } = read("trickster-size");
    write("trickster-size", value === null ? rest : { ...rest, [name]: value });
    setDrawn(undefined); turn((n) => n + 1);
  };
  return { value: clamp(Number.isFinite(kept) ? kept : start, min, max), min, max,
    set: (next, keep = true) => (keep ? done(clamp(next, min, max)) : setDrawn(next === null ? undefined : clamp(next, min, max))), reset: () => done(null) };
}

const ORDER = ["needs", "checks", "agents", "plan", "done", "columns"];
const layout = () => { const kept = read("trickster-layout"); return kept.v === 1 && Array.isArray(kept.tiles) ? kept.tiles.filter((one) => one && typeof one === "object") : []; };

/** A section's set height in px, null: none. `set(px)` keeps it, `set(px, false)` only draws it (a drag), `set(null, false)` drops the draft */
export function useHeight(id) {
  const [drawn, setDrawn] = useState(undefined), [, turn] = useState(0);
  const kept = drawn ?? layout().find((one) => one.id === id)?.h;
  const redraw = () => { setDrawn(undefined); turn((n) => n + 1); }; // after the write: the page reads it back
  const done = (h) => {
    let tiles = layout();
    if (h === null && tiles.find((one) => one.id === id)?.h === undefined) return redraw(); // nothing kept: nothing to write
    if (!tiles.length) tiles = ORDER.map((one) => ({ id: one, w: 12 }));
    if (!tiles.some((one) => one.id === id)) tiles.splice(tiles.findIndex((one) => one.id === ORDER[ORDER.indexOf(id) - 1]) + 1, 0, { id, w: 12 });
    write("trickster-layout", { v: 1, tiles: tiles.map((one) => { if (one.id !== id) return one; const { h: _gone, ...rest } = one; return h === null ? rest : { ...rest, h }; }) });
    redraw();
  };
  return { h: Number.isFinite(kept) ? kept : null,
    set: (next, keep = true) => (keep ? done(next) : setDrawn(next === null ? undefined : next)), reset: () => done(null) };
}

/** The rows in view: a list never hides one single row */
export const shownOf = (count, rows) => (count - rows === 1 ? count : rows);
