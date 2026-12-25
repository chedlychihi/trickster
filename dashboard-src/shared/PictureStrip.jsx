// All pictures of a story side by side, one in view (docs/specs/board-follow-ups.md, value 6; motion "Slide"): arrows, arrow keys, a
// sideways wheel or a finger move it, and it stops at both ends. Only the picture in view and its neighbours are loaded. The caller holds
// `at` and writes the name and "2 of 13"; with `onOpen` the picture is a button.
import { useRef, useState } from "preact/hooks";
import { Icon } from "./Icon.jsx";
import { give, move, useSlide } from "./motion.js";

const FLICK = 0.5; // px a millisecond: let go quicker than this and it goes on

/** The two arrows between pictures; never `disabled`: a fast extra press must not reach the picture or the card under it */
export const PictureArrows = ({ at, count, step, looks, size = 14 }) => count > 1 && [[-1, "Previous picture", looks[0], at === 0], [1, "Next picture", looks[1], at === count - 1]].map(([way, label, cls, end]) =>
  <button key={label} type="button" class={cls} data-way={way} aria-label={label} aria-disabled={end || undefined} onClick={(event) => { event.stopPropagation(); step(way); }}><Icon name="right" size={size} /></button>);

export function PictureStrip({ pictures, at, onAt, onOpen }) {
  const strip = useSlide(at), drag = useRef(null), dragged = useRef(false), wheel = useRef({ sum: 0, done: false, timer: 0 });
  const [failed, setFailed] = useState({}), [wide, setWide] = useState({}), [tall, setTall] = useState({});
  const step = (way) => { const next = at + way; if (next < 0 || next >= pictures.length) give(strip.current, way); else onAt(next); };
  const keys = (event) => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!way || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    step(way);
  };
  // one step a gesture: up and down stay the column's
  const turn = (event) => {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    const now = wheel.current;
    clearTimeout(now.timer);
    now.timer = setTimeout(() => { now.sum = 0; now.done = false; }, 150);
    now.sum += event.deltaX;
    if (!now.done && Math.abs(now.sum) > 30) { now.done = true; step(Math.sign(now.sum)); }
  };
  const down = (event) => {
    dragged.current = false;
    if (event.button === 0 && pictures.length > 1) drag.current = { x: event.clientX, t: event.timeStamp, width: event.currentTarget.offsetWidth };
  };
  const follow = (event) => {
    const from = drag.current;
    if (!from) return;
    const dx = event.clientX - from.x;
    if (!dragged.current && Math.abs(dx) < 6) return;
    dragged.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const held = (at === 0 && dx > 0) || (at === pictures.length - 1 && dx < 0) ? dx / 4 : dx;
    strip.current.style.transform = `translateX(calc(${-at * 100}% + ${held}px))`;
  };
  const up = (event) => {
    const from = drag.current;
    drag.current = null;
    if (!from || !dragged.current) return;
    const dx = event.clientX - from.x;
    move(strip.current, "slide");
    strip.current.style.transform = "";
    if (Math.abs(dx) > from.width / 3 || (Math.abs(dx) > 20 && Math.abs(dx) / (event.timeStamp - from.t) > FLICK)) step(dx < 0 ? 1 : -1);
  };
  const loaded = (src, { naturalWidth: w, naturalHeight: h }) => {
    if (w >= 1000) setWide((was) => ({ ...was, [src]: true }));
    setTall((was) => ({ ...was, [src]: h > w * 1.3 }));
  };
  return (
    <span class="ps" onKeyDown={keys}>
      <span class="ps-view" onWheel={turn} onPointerDown={down} onPointerMove={follow} onPointerUp={up} onPointerCancel={up}>
        <span class="ps-track" data-slides ref={strip}>
          {pictures.map((one, n) => {
            const near = Math.abs(n - at) <= 1;
            const picture = !near ? null : failed[one.src] ? <span class="no">Could not read the picture</span>
              : <img loading="lazy" src={one.src} alt={one.name} draggable={false} class={wide[one.src] ? "wide" : undefined}
                onLoad={(event) => loaded(one.src, event.currentTarget)} onError={() => setFailed((was) => ({ ...was, [one.src]: true }))} />;
            return <span class={tall[one.src] ? "ps-slide tall" : "ps-slide"} key={one.src} data-off={n === at ? undefined : ""}>
              {onOpen && picture && !failed[one.src] ? <button type="button" class="ps-open" aria-label={`Open ${one.name}`} tabindex={n === at ? 0 : -1} onClick={() => { if (!dragged.current) onOpen(n); }}>{picture}</button> : picture}
            </span>;
          })}
        </span>
      </span>
      <PictureArrows at={at} count={pictures.length} step={step} looks={["ps-arrow prev", "ps-arrow next"]} />
    </span>
  );
}
