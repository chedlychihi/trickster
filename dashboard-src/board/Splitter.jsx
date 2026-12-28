// The grip that sizes a panel (docs/specs/board-tiles.md, "The rules"): a section's lower edge, or with `vertical` the line between two
// halves. Keys: arrows one step, Home, End, Enter resets; a double-click resets; by pointer it follows until release, Escape cancels.
// shortcut: a live update during a drag is drawn at once, not held until the release; hold it if a list is seen to jump under a drag.
import { useRef, useState } from "preact/hooks";

/** px for one percent of a pair of halves: the grip's parent is the grid */
export const halfUnit = (grip) => (grip.parentElement?.offsetWidth || 100) / 100;

/** `say`: what stands beside the grip during a drag; `more`: further attributes of the grip */
export function Splitter({ size, vertical, step = 1, unit = 1, label, say, more }) {
  const drag = useRef(null), [dragging, setDragging] = useState(false);
  const { value, min, max } = size;
  const end = (keep) => {
    const from = drag.current;
    if (!from) return;
    drag.current = null;
    setDragging(false);
    if (keep && from.at !== from.value) size.set(from.at); else size.set(null, false);
  };
  const key = (event) => {
    const moves = vertical ? { ArrowLeft: value - step, ArrowRight: value + step } : { ArrowUp: value - step, ArrowDown: value + step };
    const next = { ...moves, Home: min, End: max }[event.key];
    if (event.key === "Escape") end(false);
    else if (event.key === "Enter") size.reset();
    else if (next !== undefined) size.set(next);
    else return;
    event.preventDefault();
  };
  const at = (event) => (vertical ? event.clientX : event.clientY);
  return <div {...more} class="split" role="separator" tabindex="0" aria-label={label} aria-valuetext={say} aria-orientation={vertical ? "vertical" : "horizontal"}
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} data-dragging={dragging ? "" : undefined} onKeyDown={key} onDblClick={size.reset}
    onPointerDown={(event) => { event.preventDefault(); event.currentTarget.focus(); event.currentTarget.setPointerCapture?.(event.pointerId); drag.current = { from: at(event), value, at: value, unit: typeof unit === "function" ? unit(event.currentTarget) : unit }; setDragging(true); }}
    onPointerMove={(event) => { if (!drag.current) return; drag.current.at = Math.min(max, Math.max(min, Math.round(drag.current.value + (at(event) - drag.current.from) / drag.current.unit))); size.set(drag.current.at, false); }}
    onPointerUp={() => end(true)} onPointerCancel={() => end(false)}>
    <i />
    {dragging && say && <span class="split-say">{say}</span>}
  </div>;
}
