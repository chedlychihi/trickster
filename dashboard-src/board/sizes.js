// Panel sizes, kept in this browser per project (docs/specs/board-tiles.md, "Saved layout"): a section's height in px in the saved
// layout, the share of two halves beside it. A broken or foreign value counts as none; a size is clamped where drawn, never rewritten there.
import { useState } from "preact/hooks";
import { inRows, readLayout } from "./layout.js";

const project = () => document.getElementById("app")?.getAttribute("data-project") ?? "";
const refused = new Map(); // what storage would not take: it lasts until the page closes
const textOf = (name) => {
  if (refused.has(name)) return refused.get(name);
  try { return localStorage.getItem(`${name}:${project()}`); } catch { return null; }
};
const put = (name, text) => {
  try { if (text === null) localStorage.removeItem(`${name}:${project()}`); else localStorage.setItem(`${name}:${project()}`, text); refused.delete(name); } catch { refused.set(name, text); }
};
const read = (name) => { try { const kept = JSON.parse(textOf(name) ?? "{}"); return kept && typeof kept === "object" && !Array.isArray(kept) ? kept : {}; } catch { return {}; } };
const write = (name, value) => put(name, JSON.stringify(value));

const LAYOUT = "trickster-layout";
let told = () => {}; // the board draws again after a change of the layout
let steps = null; // while editing: what was stored before each change, for Undo
export const savedLayout = () => readLayout(textOf(LAYOUT));
const keepText = (text) => {
  if (text === textOf(LAYOUT)) return;
  steps?.push(textOf(LAYOUT));
  put(LAYOUT, text);
  told();
};
export const keepLayout = (tiles) => keepText(JSON.stringify({ v: 1, tiles: inRows(tiles) }));
/** The board's side of the saved layout; nothing is written on open */
export function useLayout() {
  const [, turn] = useState(0), [editing, setEditing] = useState(false);
  told = () => turn((n) => n + 1);
  return { tiles: savedLayout(), editing, canUndo: Boolean(steps?.length), changed: textOf(LAYOUT) !== null,
    edit: () => { steps ??= []; setEditing(true); }, done: () => { steps = null; setEditing(false); },
    undo: () => { put(LAYOUT, steps.pop()); told(); }, standard: () => keepText(null) };
}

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

/** A section's set height in px, null: none. `set(px)` keeps it, `set(px, false)` only draws it (a drag), `set(null, false)` drops the draft */
export function useHeight(id) {
  const [drawn, setDrawn] = useState(undefined), [, turn] = useState(0);
  const kept = drawn ?? savedLayout().find((one) => one.id === id).h;
  const redraw = () => { setDrawn(undefined); turn((n) => n + 1); }; // after the write: the page reads it back
  const done = (h) => {
    const tiles = savedLayout();
    if (h !== null || tiles.find((one) => one.id === id).h !== undefined) { // nothing kept: nothing to write
      keepLayout(tiles.map((one) => { if (one.id !== id) return one; const { h: _gone, ...rest } = one; return h === null ? rest : { ...rest, h }; }));
    }
    redraw();
  };
  return { h: Number.isFinite(kept) ? kept : null,
    set: (next, keep = true) => (keep ? done(next) : setDrawn(next === null ? undefined : next)), reset: () => done(null) };
}

/** The rows in view: a list never hides one single row */
export const shownOf = (count, rows) => (count - rows === 1 ? count : rows);
