// A list in a set height: whole rows, then it scrolls inside, with one footer for what is cut (docs/specs/board-lists.md, "Lists"):
// "n more" scrolls on by one view, at the end "Back to top". The words are counted from rows and size, never from the layout.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../shared/Icon.jsx";
import { shownOf } from "./sizes.js";

/** The board's one footer: what lies below the view, at the end the way back */
export const Foot = ({ below, of, end = "Back to top", onClick }) => <div class="lf" data-list-foot><button type="button" class={below > 0 || end === "Back to top" ? "lfb" : "lfb up"} onClick={onClick}><i><Icon name="right" size={14} /></i>{below > 0 ? `${below} more${of ? ` ${of}` : ""}` : end}</button></div>;

/** A list without a height handle (board-follow-ups.md, value 1): the rows it starts with, and the most "n more" makes it */
const SHORT = 5, LONG = 12;

/** `rows` is the size asked for, `row` one row's height with its line; `children` are the `count` rows of `total`; `more` reads on near their
 * end, with `watch` also when the last drawn row comes into view; an open row's panel adds `extra` px, or `--open` from the style; `failed` (a read of more) takes the footer's place.
 * `grow`: no size asked for; 5 rows, "n more" makes it up to 12, at the end "Show less" */
export function CutList({ count, rows, row = 51, extra = 0, total = count, more, watch, failed, grow, children }) {
  const box = useRef(null), [top, setTop] = useState(0), [long, setLong] = useState(false);
  const shown = shownOf(count, grow ? (long ? LONG : SHORT) : rows), from = Math.min(top, Math.max(0, count - shown)), below = total - shown - from;
  const near = (at) => { if (total > count && at >= count - shown - 1) more?.(); };
  const go = (next) => {
    const to = Math.min(next, count - shown);
    setTop(to);
    near(to);
    if (box.current) box.current.scrollTop = to * row;
    if (to) box.current?.children[from + shown]?.querySelector("a,button")?.focus({ preventScroll: true });
  };
  const click = () => {
    if (grow && !long) { setLong(true); near(shownOf(count, LONG)); return; }
    if (below > 0) return go(from + shown);
    go(0);
    setLong(false);
  };
  useLayoutEffect(() => {
    const drawn = box.current?.children, last = drawn?.[drawn.length - 1];
    if (!watch || total <= count || !last || typeof IntersectionObserver === "undefined") return;
    const seen = new IntersectionObserver((entries) => { if (entries.some((one) => one.isIntersecting)) queueMicrotask(more); }, { root: box.current, rootMargin: "200px" });
    seen.observe(last);
    return () => seen.disconnect();
  }, [count, total]);
  return <>
    <div class="scroll" ref={box} data-under={from ? "" : undefined} style={{ maxHeight: `calc(${shown * row + extra}px + var(--open, 0px))` }} onScroll={(event) => { const at = Math.round((event.currentTarget.scrollTop || 0) / row); setTop(at); near(at); }}>{children}</div>
    {failed ? <div class="lf" data-list-foot>{failed}</div> : (total > shown || (long && total > shownOf(count, SHORT))) && <Foot below={below} end={grow ? "Show less" : undefined} onClick={click} />}
  </>;
}
