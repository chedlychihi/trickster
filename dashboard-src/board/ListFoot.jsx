// A list in a set height: whole rows, then it scrolls inside, with one footer for what is cut (docs/specs/board-lists.md, "Lists"):
// "n more" scrolls on by one view, at the end "Back to top". The words are counted from rows and size, never from the layout.
import { useRef, useState } from "preact/hooks";
import { Icon } from "../shared/Icon.jsx";
import { shownOf } from "./sizes.js";

/** `rows` is the size asked for, `row` one row's height with its line; `children` are the `count` rows; `extra`: an open row's panel */
export function CutList({ count, rows, row = 51, extra = 0, children }) {
  const box = useRef(null), [top, setTop] = useState(0);
  const shown = shownOf(count, rows), from = Math.min(top, Math.max(0, count - shown)), below = count - shown - from;
  const go = (next) => {
    const to = Math.min(next, count - shown);
    setTop(to);
    if (box.current) box.current.scrollTop = to * row;
    if (to) box.current?.children[from + shown]?.querySelector("a,button")?.focus({ preventScroll: true });
  };
  return <>
    <div class="scroll" ref={box} data-under={from ? "" : undefined} style={{ maxHeight: `${shown * row + extra}px` }} onScroll={(event) => setTop(Math.round((event.currentTarget.scrollTop || 0) / row))}>{children}</div>
    {count > shown && <div class="lf" data-list-foot><button type="button" class="lfb" onClick={() => go(below > 0 ? from + shown : 0)}><i><Icon name="right" size={14} /></i>{below > 0 ? `${below} more` : "Back to top"}</button></div>}
  </>;
}
