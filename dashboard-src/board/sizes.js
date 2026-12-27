// Panel sizes, kept in this browser per project (docs/specs/board-lists.md, "Resizing"): a height as a number of rows, a width as the
// left share. A broken or foreign value counts as none; a size is clamped where it is drawn and never rewritten there.
import { useState } from "preact/hooks";

const key = () => `trickster-size:${document.getElementById("app")?.getAttribute("data-project") ?? ""}`;
const read = () => {
  try { const kept = JSON.parse(localStorage.getItem(key()) ?? "{}"); return kept && typeof kept === "object" && !Array.isArray(kept) ? kept : {}; } catch { return {}; }
};
const write = (name, value) => {
  const { [name]: _gone, ...rest } = read();
  try { localStorage.setItem(key(), JSON.stringify(value === null ? rest : { ...rest, [name]: value })); } catch { /* no storage: the size lasts until the page closes */ }
};
export const clamp = (value, min, max) => Math.min(max, Math.max(min, Math.round(value)));

/** One size: `value` within its limits, `set(v)` keeps it, `set(v, false)` only draws it (a drag), `reset()` goes back to `start` */
export function useSize(name, start, min, max) {
  const [drawn, setDrawn] = useState(undefined), [, turn] = useState(0);
  const kept = drawn ?? read()[name];
  const done = (value) => { write(name, value); setDrawn(undefined); turn((n) => n + 1); };
  return { value: clamp(Number.isFinite(kept) ? kept : start, min, max), min, max,
    set: (next, keep = true) => (keep ? done(clamp(next, min, max)) : setDrawn(next === null ? undefined : clamp(next, min, max))), reset: () => done(null) };
}

/** A list's height in rows: 2 at least, all rows up to 20 */
export const useRows = (name, count, start = 5) => useSize(name, start, Math.min(2, count), Math.min(20, count));
/** The rows in view: a list never hides one single row */
export const shownOf = (count, rows) => (count - rows === 1 ? count : rows);
