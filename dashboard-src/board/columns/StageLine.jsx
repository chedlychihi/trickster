// The stage line (docs/specs/board-stages-rest.md, #965): every stage in equal widths with its count and what moves there; a frame over
// the stages in view, which drags the row; a click on a stage brings its column.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Glyph, Icon } from "../../shared/Icon.jsx";
import { plural, stageWord } from "../../shared/words.js";

export const wordOf = stageWord;
/** [[tone, how many]] of what moves in a column: red first, then quiet, then at work */
export const movesOf = (column) => ["red", "quiet", "work"].map((tone) => [tone, column.rows.filter((row) => column.tones.get(row.id) === tone).length]).filter(([, n]) => n);
export const SAID = { red: "red", quiet: "quiet", work: "at work" };
const SIGN = { quiet: "alert", work: "wrench" };

/** "first:last:cut left:cut right": the columns whole in view, and whether an edge runs through one; "" when the row is not cut. The row
 * is the columns' own reference (position:relative) */
function viewOf(row) {
  if (!row || !(row.scrollWidth > row.clientWidth + 1)) return "";
  const left = row.scrollLeft, right = left + row.clientWidth, columns = [...row.children];
  const whole = columns.flatMap((el, at) => (el.offsetLeft >= left - 1 && el.offsetLeft + el.offsetWidth <= right + 1 ? [at] : []));
  const cut = (edge) => (columns.some((el) => el.offsetLeft < edge - 1 && el.offsetLeft + el.offsetWidth > edge + 1) ? 1 : 0);
  return `${whole[0] ?? -1}:${whole.at(-1) ?? -1}:${cut(left)}:${cut(right)}`;
}

export function StageLine({ columns, row, onPick, tools, grip, head }) {
  const [view, setView] = useState(""), drag = useRef(null), way = useRef(null);
  const look = () => {
    // a name that would be cut drops the number beside its sign first; measured with the number there
    for (const button of way.current.querySelectorAll("button")) {
      button.removeAttribute("data-tight");
      const name = button.querySelector("b");
      if (name.scrollWidth > name.clientWidth) button.setAttribute("data-tight", "");
    }
    const next = viewOf(row.current), [, , left, right] = next.split(":");
    for (const [name, on] of [["l", left === "1"], ["r", right === "1"]]) if (row.current && row.current.classList.contains(name) !== on) row.current.classList.toggle(name, on); // an unchanged row is left alone
    setView(next);
  };
  useLayoutEffect(look);
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return undefined;
    el.addEventListener("scroll", look);
    window.addEventListener("resize", look);
    return () => { el.removeEventListener("scroll", look); window.removeEventListener("resize", look); };
  }, [row.current]);
  const [from, to] = view.split(":").map(Number);
  const frame = view !== "" && from >= 0;
  const move = (event) => {
    const start = drag.current;
    if (!start || !(event.buttons & 1) || (!start.moved && Math.abs(event.clientX - start.x) < 4)) return;
    start.moved = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    row.current.scrollLeft = start.left + (event.clientX - start.x) * (row.current.scrollWidth / event.currentTarget.offsetWidth);
  };
  return (
    <div class="wayrow" {...head}>
      {grip}
      <nav class="way" ref={way} aria-label="Stages" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
        // while editing the line is the tile's head, not the row's handle
        onpointerdown={(event) => { drag.current = frame && !head ? { x: event.clientX, left: row.current.scrollLeft } : null; }} onpointermove={move}>
        {columns.map((column) => {
          const moves = movesOf(column), [tone, n] = moves[0] || [], name = wordOf(column), count = column.rows.length;
          const pieces = moves.flatMap(([one, many]) => Array(many).fill(one));
          return (
            <button key={column.id} type="button" class={count ? (moves.length ? "live" : "") : "none"} aria-label={`${name}, ${plural(count, "story", "stories")}${n ? `, ${n} ${SAID[tone]}` : ""}`}
              onClick={() => { if (!drag.current?.moved) onPick(column.id); drag.current = null; }}>
              <Glyph stage={column.id} /><b>{name}</b>{count > 0 && <em>{count}</em>}
              {n > 0 && <span class="ksg" data-t={tone} title={`${n} ${SAID[tone]}`}>{tone === "red" ? <span class="x-m bad">✕</span> : <Icon name={SIGN[tone]} size={13} />}<em>{n}</em></span>}
              <span class="kpc">{pieces.map((one, at) => <i key={at} data-t={one} />)}</span>
            </button>
          );
        })}
        {frame && <i class="wf" style={{ left: `${(from / columns.length) * 100}%`, right: `${((columns.length - 1 - to) / columns.length) * 100}%` }} />}
      </nav>
      {tools}
    </div>
  );
}
