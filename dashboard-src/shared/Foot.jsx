// Every list grows in place and has the same way back. Scroll never changes its small-size count.
import { useRef, useState } from "preact/hooks";
import { Icon } from "./Icon.jsx";
import { useOpen } from "./Opener.jsx";

export const Foot = ({ below = 0, say, expanded = false, onClick, children, ...attrs }) => <div class="lf" data-list-foot data-expanded={expanded ? "" : undefined} {...attrs} onClick={event => { if(event.target===event.currentTarget) onClick?.(event); }}>
  {children || <><button type="button" class={`lfb${expanded ? " up" : ""}`} onClick={onClick}><i><Icon name="right" size={14} /></i>{expanded ? "Show less" : say || `${below} more`}</button>{expanded && below > 0 && <span class="lf-scroll">{below} more, scroll</span>}</>}
</div>;
const fit = (count, rows) => count <= rows + 1 ? count : rows;

/** A handle sets the small height; open rows add room without losing any row. `free`: rows of any height, so the list is cut by their number. */
export function CutList({ count, rows = 5, row = 51, extra = 0, total = count, more, failed, grow, all, free, children }) {
  const box = useRef(null), [top, setTop] = useState(0), [long, setLong] = useState(false);
  const small = fit(total, grow ? 5 : rows), tall = all ? total : fit(total, rows >= 12 ? 20 : 12);
  const shown = long ? Math.max(small, tall) : small;
  const ref = useOpen(`${shown}:${extra}:${count}`), below = Math.max(0, total - shown - top);
  const near = (at) => { if (total > count && at + shown >= count - 1) more?.(); };
  const click = () => {
    if (!long) { setLong(true); if (count < Math.max(small, tall)) more?.(); }
    else { if (box.current) box.current.scrollTop = 0; setTop(0); setLong(false); }
  };
  return <div ref={ref} class="cut-list">
    <div class={free ? undefined : "scroll"} ref={box} data-under={top ? "" : undefined} style={free ? undefined : { maxHeight: `calc(${shown * row + extra}px + var(--open, 0px))` }}
      onScroll={(event) => { const at = Math.floor((event.currentTarget.scrollTop || 0) / row); setTop(at); near(at); }}>{free ? children.slice(0, shown) : children}
      {long && more && Array.from({length:Math.max(0,Math.min(shown,total)-count)},(_,at)=><div key={`loading:${at}`} class="sk list-wait" style={{height:`${row}px`}} aria-hidden="true" />)}</div>
    {failed ? <Foot>{failed}</Foot> : (all || rows < 20) && (total > small || long) && <Foot below={long ? below : total - small} expanded={long} onClick={click} />}
  </div>;
}
