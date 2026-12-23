// The stage columns under their stage line (docs/specs/board-stages-rest.md, #965): one column a stage, ideas first, a slim one for an
// empty stage. A column draws 20 and 20 more near its end, and keeps its order while the pointer is in it. Which story stands where is
// data.js, from the server's record. A column that held cards while an answer waits stays one ("Nothing here now").
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Glyph } from "../../shared/Icon.jsx";
import { GROUPS } from "../data.js";
import { Foot } from "../ListFoot.jsx";
import { Card } from "./Card.jsx";
import { ideaItems, ideaLine } from "./Ideas.jsx";
import { movesOf, SAID, StageLine, wordOf } from "./StageLine.jsx";

const STEP = 20;

/** The head's second line */
function lineOf(column, now) {
  const { id, rows } = column, held = rows.filter((row) => row.stage === "hold").length;
  if (!rows.length) return "";
  if (id === "inbox") return ideaLine(rows, now);
  if (id === "todo") {
    const next = rows.filter((row) => column.groups.get(row.id) === "next").length;
    return [next && `${next} next in the plan`, held && `${held} on hold`].filter(Boolean).join(", ");
  }
  const moves = movesOf(column);
  if (moves.length) return moves.map(([tone, n]) => `${n} ${SAID[tone]}`).join(", ");
  if (id === "spec" && column.agreed) return `${column.agreed} agreed${held === rows.length ? ", all on hold" : ""}`;
  if (column.queued) return "Merge is queued";
  if (column.asks) return "Waits for you";
  return held === rows.length ? "All on hold" : "Nobody on it";
}

const NAMES = { next: "Next in the plan", loose: "Not in a track", later: "Later", hold: "On hold" };

/** The first `drawn` cards, with a group's line before its first; `line`: a plan line is set */
function cardItems(rows, column, groupOf, drawn, draw, line) {
  const size = (group) => rows.filter((row) => groupOf(row) === group).length;
  const several = column.id === "todo" && GROUPS.filter(size).length > 1;
  return rows.slice(0, drawn).flatMap((row, at, part) => {
    const group = groupOf(row), head = several && group !== (at ? groupOf(part[at - 1]) : null);
    return [head ? <h4 key={`g${group}${at}`} class="gl" data-group={group}><b>{group === "next" && !line ? "Next" : NAMES[group]}</b><em>{size(group)}</em><i /></h4> : null, draw(row)];
  });
}

function Column({ column, now, held, line }) {
  const { rows, id, limit } = column;
  const list = useRef(null), before = useRef(new Map()), hover = useRef(false);
  const [drawn, setDrawn] = useState(STEP), [seen, setSeen] = useState(""), [, turn] = useState(0);
  const at = (row) => before.current.get(row.id)?.[0] ?? Infinity;
  const still = hover.current || Boolean(list.current?.contains(document.activeElement)); // the pointer or the focus is in it
  const ordered = still ? [...rows].sort((a, b) => at(a) - at(b)) : rows; // nothing jumps under the pointer or the focus
  const groupOf = (row) => (still && before.current.get(row.id)?.[1]) || column.groups.get(row.id);
  if (!still) before.current = new Map(rows.map((row, place) => [row.id, [place, column.groups.get(row.id)]]));
  const total = rows.length, shown = Math.min(drawn, total);
  const items = () => [...(list.current?.querySelectorAll("[data-card], [data-idea]") || [])];
  // what lies above the view's lower edge; a page without a layout counts what is drawn
  const measure = () => {
    const el = list.current;
    if (!el) return;
    const bottom = (el.scrollTop || 0) + el.clientHeight;
    const count = el.clientHeight ? items().filter((one) => one.offsetTop < bottom - 8).length : items().length;
    setSeen(`${count}:${el.scrollTop > 0 ? 1 : 0}`);
  };
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const last = items().at(-1);
    if (total <= shown || !last || typeof IntersectionObserver === "undefined") return undefined;
    const near = new IntersectionObserver((entries) => { if (entries.some((one) => one.isIntersecting)) queueMicrotask(() => setDrawn(shown + STEP)); }, { root: list.current, rootMargin: "200px" });
    near.observe(last);
    return () => near.disconnect();
  }, [shown, total]);
  const [count, scrolled] = seen.split(":").map(Number);
  const below = total - (seen ? Math.min(count, shown) : shown);
  const on = () => {
    const el = list.current;
    if (below > 0) { setDrawn(shown + STEP); el.scrollTop = (el.scrollTop || 0) + el.clientHeight; } else el.scrollTop = 0;
    measure();
  };
  const draw = (row) => <Card key={row.id} row={row} column={id} tone={column.tones.get(row.id)} now={now} />;
  const head = <><Glyph stage={id} /><b>{wordOf(column)}</b></>;
  if (!total && !held) return <section class="kr" data-column={id}><header data-column-head>{head}</header></section>;
  const moving = movesOf(column).flatMap(([tone, n]) => Array(n).fill(tone));
  return (
    <section class={id === "inbox" ? "kc idea" : "kc"} data-column={id} onpointerenter={() => { hover.current = true; }} onpointerleave={() => { hover.current = false; turn((n) => n + 1); }}>
      <header class="kh" data-column-head>{head}<em>{limit ? `${total} of ${limit}` : total}</em><span>{lineOf(column, now)}</span></header>
      <div class={total > 10 ? "kb share" : "kb"} aria-hidden="true">{moving.map((tone, n) => <i key={n} data-t={tone} />)}{total > 10 && moving.length > 0 && total > moving.length && <s style={{ flex: `${total - moving.length} 1 0` }} />}</div>
      <div class="kl" data-card-list ref={list} onScroll={measure}>
        {!total && <div class="nothing">Nothing here now.</div>}
        {id === "inbox" ? ideaItems(ordered, shown, now) : cardItems(ordered, column, groupOf, shown, draw, line)}
      </div>
      {(below > 0 || scrolled > 0) && <Foot below={below} onClick={on} />}
    </section>
  );
}

export function Columns({ columns, now, frozen, line, filter, filterName, onClear, tools }) {
  const row = useRef(null), opened = useRef(false);
  const all = columns.reduce((sum, column) => sum + column.rows.length, 0);
  /** The row moves until the column stands whole; the page stays where it is */
  const show = (id, inline = "nearest") => {
    const el = row.current?.querySelector(`[data-column="${id}"]`), page = row.current?.closest(".main");
    if (!el) return;
    const top = page?.scrollTop;
    el.scrollIntoView({ block: "nearest", inline });
    if (page) page.scrollTop = top;
  };
  useLayoutEffect(() => { // once, when the page opens: the last stage that moves stands at the right edge
    if (opened.current) return;
    opened.current = true;
    const last = columns.findLast((column) => movesOf(column).length || (column.id === "merge" && column.rows.some((one) => one.stage !== "hold")));
    if (last) show(last.id, "end");
  }, []);
  return (
    <div class="kboard">
      <StageLine columns={columns} row={row} onPick={show} tools={tools} />
      {!all && filter
        ? <div class="cols" data-columns data-empty="true"><div class="empty"><b>No story matches {filterName}</b><p>Nothing on the Board fits this filter.</p><button type="button" class="btn" data-filter="clear" onClick={onClear}>Show every story</button></div></div>
        : <div class="krow" data-columns ref={row}>{columns.map((column) => <Column key={`${column.id}:${filter}`} column={column} now={now} held={frozen?.has(column.id)} line={line} />)}</div>}
    </div>
  );
}
