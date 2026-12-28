// Every list grows in place and has the same way back. Scroll never changes its small-size count.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Icon } from "./Icon.jsx";
import { useOpen } from "./Opener.jsx";
import { heightOf, under, watch } from "./measured.js";
import { give, mark } from "./wheel.js";
import { waitRows } from "./Skeleton.jsx";

const ROW = 51; // until something is drawn

export const Foot = ({ below = 0, say, expanded = false, onClick, children, ...attrs }) => <div class="lf" data-list-foot data-expanded={expanded ? "" : undefined} {...attrs} onClick={event => { if(event.target===event.currentTarget) onClick?.(event); }}>
  {children || <><button type="button" class={`lfb${expanded ? " up" : ""}`} onClick={onClick}><i><Icon name="right" size={14} /></i>{expanded ? "Show less" : say || `${below} more`}</button>{expanded && below > 0 && <span class="lf-scroll">{below} more, scroll</span>}</>}
</div>;
const fit = (count, rows) => count <= rows + 1 ? count : rows;

/** Cut to `rows` rows as high as they are drawn; open rows add room without losing any row. `free`: rows of any height, so the list is cut by their number.
 *  `sized`: given by a list that its section's set height un-cuts: it then draws every row it has read and reads on at its last one. */
export function CutList({ count, rows = 5, total = count, more, failed, grow, all, free, sized, children }) {
  const box = useRef(null), [at, setAt] = useState({ top: false, seen: null }), [long, setLong] = useState(false);
  const small = fit(total, grow ? 5 : rows), tall = all ? total : fit(total, rows >= 12 ? 20 : 12);
  const shown = sized ? count : long ? Math.max(small, tall) : small;
  const drawn = () => [...box.current.children];
  // the room the list will have is taken at once, as grey rows as high as a drawn one
  const waiting = more && !failed && !sized ? Math.max(0, Math.min(shown, total) - count) : 0;
  const real = () => (count && box.current?.children[count - 1]?.getBoundingClientRect().height) || undefined;
  const size = () => { box.current.style.maxHeight = sized ? "" : `${heightOf(box.current, drawn(), shown) ?? shown * ROW}px`; };
  // expanded, "n more, scroll" is read from where the rows stand, after every new height and not only after a scroll
  const settle = () => {
    size();
    mark(box.current);
    const rows = drawn(), hidden = long ? under(box.current, rows) : null;
    if (hidden !== null) setAt(was => was.seen === rows.length - hidden ? was : { ...was, seen: rows.length - hidden });
  };
  useLayoutEffect(() => { if (free) return undefined; settle(); return watch(drawn(), settle); }); // before the glide below reads the new height
  const unread = sized && !failed && count < total;
  useLayoutEffect(() => { // no box of its own to scroll: the next rows come when the last one is seen
    const last = unread && box.current.children[count - 1];
    if (!last) return undefined;
    const observer = new IntersectionObserver((entries) => { if (entries.some((one) => one.isIntersecting)) queueMicrotask(more); });
    observer.observe(last);
    return () => observer.disconnect();
  }, [unread, count]);
  const ref = useOpen(`${shown}:${count}:${waiting > 0}`, undefined, undefined, shown), below = Math.max(0, total - (at.seen ?? shown));
  const scrolled = (event) => {
    const el = event.currentTarget, hidden = under(el, drawn()) ?? Math.max(0, count - shown - Math.floor((el.scrollTop || 0) / ROW));
    setAt({ top: el.scrollTop > 0, seen: count - hidden });
    if (total > count && hidden <= 1) more?.();
  };
  const click = () => {
    if (!long) { give(box.current); setLong(true); if (count < Math.max(small, tall)) more?.(); }
    else { if (box.current) box.current.scrollTop = 0; setAt({ top: false, seen: null }); setLong(false); }
  };
  return <div ref={sized ? undefined : ref} class="cut-list">
    <div class={free || sized ? undefined : "scroll"} data-fills={sized === undefined ? undefined : ""} ref={box} data-under={at.top ? "" : undefined}
      onScroll={scrolled}>{free ? children.slice(0, shown) : children}
      {waitRows(waiting, waiting ? real() : undefined)}</div>
    {failed ? <Foot>{failed}</Foot> : !sized && (all || rows < 20) && (total > small || long) && <Foot below={long ? below : total - small} expanded={long} onClick={click} />}
  </div>;
}
