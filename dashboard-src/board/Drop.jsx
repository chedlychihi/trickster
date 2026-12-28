// What a dragged head shows (docs/specs/pictures/board-tiles-part-move.png, frames 17 to 22): a copy of the head at the pointer, the line
// where it would land, and words: what a release would do, or why there is no place.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { nameOf } from "./Section.jsx";
import { placeLayout } from "./layout.js";

/** {line, words} of an aimed place; a refused one has no line */
function shownOf(id, to) {
  if (!to) return null;
  if (to.refused) return { words: to.refused };
  const { on, side, bottom, board } = to, { box } = on;
  if (side === "up" || side === "down") return { words: "A row of its own", line: { left: board.left, top: side === "up" ? box.top - 5 : bottom + 2, width: board.width, height: 3 } };
  const places = placeLayout(to.tiles), row = places.find((one) => one.id === id).row;
  return { words: `Beside ${nameOf(on.id)}, ${places.filter((one) => one.row === row).map((one) => one.span).join(" and ")}`,
    line: { left: side === "left" ? box.left - 5 : box.left + box.width + 2, top: box.top, width: 3, height: box.height } };
}

const within = (value, room) => Math.max(8, Math.min(value, room - 8));
const px = (rect) => Object.fromEntries(Object.entries(rect).map(([name, value]) => [name, `${value}px`]));

export function Drop({ drag }) {
  const { held } = drag, ghost = useRef(null), [shown, setShown] = useState(null);
  // asked again after every draw: a live update or a scroll moves the place
  useLayoutEffect(() => {
    const next = held ? shownOf(held.id, drag.target()) : null;
    setShown((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
  });
  useLayoutEffect(() => {
    if (!held) return;
    const name = () => [document.createElement("span"), Object.assign(document.createElement("b"), { textContent: nameOf(held.id) })];
    const copy = (nodes) => [...nodes].map((one) => one.cloneNode(true)); // nodes, never text read back as markup
    ghost.current.textContent = "";
    ghost.current.append(...(held.id === "columns" ? [...copy([held.el.querySelector(".tile-grip")]), ...name()] : copy(held.el.childNodes)));
  }, [held?.id]);
  if (!held) return null;
  return <>
    {shown?.line && <div class="drop-line" data-drop-line style={px(shown.line)} />}
    <div class="drop-held" style={px({ left: within(held.x - 22, window.innerWidth - 300), top: within(held.y - 28, window.innerHeight - 96) })}>
      <div class="tile-ghost" ref={ghost} aria-hidden="true" />
      {shown && <span class="layout-say">{shown.words}</span>}
    </div>
  </>;
}
