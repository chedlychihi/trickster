// A list in a set height: whole rows, then it scrolls inside, with one footer for what is cut (docs/specs/board-lists.md, "Lists"):
// "n more" scrolls on by one view, at the end "Back to top". The words are counted from rows and size, never from the layout.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../shared/Icon.jsx";
import { shownOf } from "./sizes.js";

/** The board's one footer: what lies below the view, at the end the way back */
export const Foot = ({ below, of, onClick }) => <div class="lf" data-list-foot><button type="button" class="lfb" onClick={onClick}><i><Icon name="right" size={14} /></i>{below > 0 ? `${below} more${of ? ` ${of}` : ""}` : "Back to top"}</button></div>;

/** `rows` is the size asked for, `row` one row's height with its line; `children` are the `count` rows of `total`; `more` reads on near their
 * end, with `watch` also when the last drawn row comes into view; an open row's panel adds `extra` px, or `--open` from the style; `failed` (a read of more) takes the footer's place */
export function CutList({ count, rows, row = 51, extra = 0, total = count, more, watch, failed, children }) {
  const box = useRef(null), [top, setTop] = useState(0);
  const shown = shownOf(count, rows), from = Math.min(top, Math.max(0, count - shown)), below = total - shown - from;
  const near = (at) => { if (total > count && at >= count - shown - 1) more?.(); };
  const go = (next) => {
    const to = Math.min(next, count - shown);
    setTop(to);
    near(to);
    if (box.current) box.current.scrollTop = to * row;
    if (to) box.current?.children[from + shown]?.querySelector("a,button")?.focus({ preventScroll: true });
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
    {failed ? <div class="lf" data-list-foot>{failed}</div> : total > shown && <Foot below={below} onClick={() => go(below > 0 ? from + shown : 0)} />}
  </>;
}
