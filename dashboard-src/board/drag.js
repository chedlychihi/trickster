// A tile dragged by its head (docs/specs/board-tiles.md, "Edit mode"): the mouse takes the whole head, touch and pen only the six dots.
// The place is found from the drawn tiles at the moment it is asked, so a live update or a scroll never leaves an old one.
import { useEffect, useRef, useState } from "preact/hooks";
import { dropTile } from "./layout.js";
import { keepLayout, savedLayout } from "./sizes.js";

const START = 4; // px the pointer travels before a press is a drag
const EDGE = 64, FAST = 12; // px from the window's top or bottom where a held head scrolls the page, and px each 16 ms
export const tileIn = (grid, id) => grid.querySelector(id === "columns" ? "[data-columns]" : `[data-section="${id}"]`);

/** What a release at x, y would do, else null: `refused`, or `tiles` with the tile `on` and the `side` of it */
function aim(grid, places, id, x, y) {
  const board = grid.getBoundingClientRect();
  if (x < board.left || x > board.right) return null;
  const all = places.map((one) => ({ ...one, box: tileIn(grid, one.id).getBoundingClientRect() }));
  const off = ({ box }) => Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));
  const on = all.reduce((best, one) => (off(one) < off(best) ? one : best));
  const row = all.filter((one) => one.row === on.row), bottom = Math.max(...row.map((one) => one.box.bottom));
  const band = Math.min((bottom - on.box.top) / 4, 40); // px of a row's edge that mean a row of its own
  const side = y < on.box.top + band ? "up" : y > bottom - band ? "down" : x < on.box.left + on.box.width / 2 ? "left" : "right";
  const tiles = savedLayout(), made = dropTile(tiles, id, on.id, side);
  return made.tiles === tiles ? null : { ...made, on, side, bottom, board };
}

/** `head(id)`: what a tile's head gets while editing; `held`: {id, x, y, el} under a running drag; `target`: where it would land now */
export function useDrag(editing, grid, places, onMoved) {
  const press = useRef(null), [held, setHeld] = useState(null);
  /** Forgets the press; true when a drag was running */
  const end = () => {
    const from = press.current;
    if (!from) return false;
    press.current = null;
    setHeld(null);
    return Boolean(from.moved);
  };
  useEffect(() => { if (!editing) end(); }, [editing]);
  // a scroll under a held head moves the place: draw again
  useEffect(() => {
    const page = held && grid.current.closest(".main"), redraw = () => setHeld((was) => was && { ...was });
    page?.addEventListener("scroll", redraw);
    return () => page?.removeEventListener("scroll", redraw);
  }, [Boolean(held)]);
  const by = !held ? 0 : held.y < EDGE ? -FAST : held.y > window.innerHeight - EDGE ? FAST : 0;
  useEffect(() => {
    const page = by && grid.current.closest(".main");
    if (!page) return undefined;
    const timer = setInterval(() => { page.scrollTop += by; }, 16);
    return () => clearInterval(timer);
  }, [by]);
  const head = (id) => ({
    "data-dragging": held?.id === id ? "" : undefined,
    onPointerDown: (event) => {
      const dots = event.target.closest("[data-tile-move]");
      if (press.current || event.button !== 0 || (event.pointerType !== "mouse" && !dots)) return;
      if (id === "columns" && !dots && !event.target.closest(".way")) return; // the View and filter buttons stay buttons
      event.preventDefault(); // no text selection, no dragged link
      dots?.focus?.();
      event.currentTarget.setPointerCapture?.(event.pointerId);
      press.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, el: event.currentTarget };
    },
    onPointerMove: (event) => {
      const from = press.current;
      if (from?.pointer !== event.pointerId) return;
      if (!from.moved && Math.hypot(event.clientX - from.x, event.clientY - from.y) < START) return;
      from.moved = true;
      setHeld({ id, x: event.clientX, y: event.clientY, el: from.el });
    },
    onPointerUp: (event) => {
      const from = press.current;
      if (from?.pointer !== event.pointerId) return;
      end();
      const made = from.moved && aim(grid.current, places, id, event.clientX, event.clientY);
      if (made?.tiles) { keepLayout(made.tiles); onMoved(id); }
    },
    onPointerCancel: end,
    onLostPointerCapture: end,
  });
  return { head, held, end, target: () => held && aim(grid.current, places, held.id, held.x, held.y) };
}
