// The stage columns under their stage line (docs/specs/board-stages-rest.md, #965): one column a stage, a slim one for an empty stage; the
// first holds To do and the ideas (board-follow-ups-cards.md, "The joined column"). A column draws 20 and 20 more near its end, and keeps its order while the pointer is in it. Which story stands where is
// data.js, from the server's record. A column that held cards while an answer waits stays one ("Nothing here now").
import { useContext, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Grip, placed, Tiles } from "../Section.jsx";
import { Glyph, Icon } from "../../shared/Icon.jsx";
import { AGES } from "../data.js";
import { useMoves, useValue } from "../../shared/motion.js";
import { Foot } from "../../shared/Foot.jsx";
import { useOpen } from "../../shared/Opener.jsx";
import { useWheel } from "../../shared/wheel.js";
import { Card } from "./Card.jsx";
import { IdeaLine } from "./Ideas.jsx";
import { movesOf, SAID, StageLine, wordOf } from "./StageLine.jsx";

const STEP = 20, FOLD = 5; // cards drawn at a time; cards a To do section shows before its "n more"

/** To do's second line: each part jumps to its section */
function partsOf(column, jump) {
  const size = (group) => column.rows.filter((row) => column.groups.get(row.id) === group).length;
  return [["next", "next"], ["hold", "on hold"], ["new", "new today"]].filter(([group]) => size(group))
    .flatMap(([group, word], at) => [at ? ", " : null, <button key={group} type="button" class="kjump" data-jump={group} onClick={() => jump(group)}>{size(group)} {word}</button>]);
}

/** The head's second line */
function lineOf(column) {
  const { id, rows } = column, held = rows.filter((row) => row.stage === "hold").length;
  if (!rows.length) return "";
  const moves = movesOf(column);
  if (moves.length) return moves.map(([tone, n]) => `${n} ${SAID[tone]}`).join(", ");
  if (id === "spec" && column.agreed) return `${column.agreed} agreed${held === rows.length ? ", all on hold" : ""}`;
  if (column.queued) return "Merge is queued";
  if (column.asks) return "Waits for you";
  return held === rows.length ? "All on hold" : "Nobody on it";
}

const NAMES = { next: "Next in the plan", loose: "Not in a track", later: "Later", hold: "On hold", new: "New today", week: "This week", old: "Older" };

/** What a column lists: every row; in To do a section of stories is cut at FOLD until opened, but never hides one single card */
function listOf(rows, groupOf, open) {
  const size = new Map(), seen = new Map();
  for (const row of rows) size.set(groupOf(row), (size.get(groupOf(row)) || 0) + 1);
  return rows.filter((row) => {
    const group = groupOf(row), at = seen.get(group) || 0;
    seen.set(group, at + 1);
    return !group || AGES.has(group) || open.has(group) || size.get(group) <= FOLD + 1 || at < FOLD;
  });
}

/** The first `drawn` of `list`; in To do each section's line before its first and its "n more" after its last. `rows`: all, for counts */
function itemsOf({ rows, list, drawn, groupOf, draw, line, open, onOpen, limit }) {
  const size = (group) => rows.filter((row) => groupOf(row) === group).length;
  const first = groupOf(rows[0] || {});
  return list.slice(0, drawn).flatMap((row, at) => {
    const group = groupOf(row);
    if (!group) return [draw(row)];
    const idea = AGES.has(group), all = size(group);
    const head = at && group === groupOf(list[at - 1]) ? null
      : <h4 key={`g${group}`} class="gl" data-group={idea ? undefined : group} data-age={idea ? group : undefined}>
        <b>{group === "next" && !line ? "Next" : NAMES[group]}</b><em>{all}</em>{limit && group === first ? <span class="klimit">{limit}</span> : null}<i /></h4>;
    const more = !idea && all > FOLD + 1 && (at + 1 === list.length || groupOf(list[at + 1]) !== group)
      ? <Foot key={`m${group}`} data-section-more={group} below={all-FOLD} expanded={open.has(group)} onClick={() => onOpen(group)} /> : null;
    return [head, draw(row), more];
  });
}

function Column({ column, now, held, line }) {
  const { rows, id, limit } = column;
  const todo = id === "todo";
  const list = useRef(null), before = useRef(new Map()), hover = useRef(false), to = useRef(null), capacity = useRef(STEP);
  const [drawn, setDrawn] = useState(STEP), [seen, setSeen] = useState(""), [, turn] = useState(0), [open, setOpen] = useState(new Set()), [long,setLong] = useState(false);
  const total = rows.length, value = useValue(total);
  const at = (row) => before.current.get(row.id)?.[0] ?? Infinity;
  const still = hover.current || Boolean(list.current?.contains(document.activeElement)); // the pointer or the focus is in it
  const ordered = still ? [...rows].sort((a, b) => at(a) - at(b)) : rows; // nothing jumps under the pointer or the focus
  const groupOf = (row) => (still && before.current.get(row.id)?.[1]) || column.groups.get(row.id);
  if (!still) before.current = new Map(rows.map((row, place) => [row.id, [place, column.groups.get(row.id)]]));
  const listed = listOf(ordered, groupOf, open);
  const shown = Math.min(drawn, listed.length);
  const items = () => [...(list.current?.querySelectorAll("[data-card], [data-idea]") || [])];
  // what lies above the view's lower edge; a page without a layout counts what is drawn
  const measure = () => {
    const el = list.current;
    if (!el) return;
    const bottom = (el.scrollTop || 0) + el.clientHeight;
    const count = el.clientHeight ? items().filter((one) => one.offsetTop < bottom - 8).length : items().length;
    if(!el.scrollTop) capacity.current=el.clientHeight ? count : Math.min(STEP,count);
    setSeen(`${count}:${el.scrollTop > 0 ? 1 : 0}`);
  };
  useWheel(list, "[data-card], [data-idea]", measure); // before the count below reads the height; counts again when the window changes
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const last = items().at(-1);
    if (listed.length <= shown || !last || typeof IntersectionObserver === "undefined") return undefined;
    const near = new IntersectionObserver((entries) => { if (entries.some((one) => one.isIntersecting)) queueMicrotask(() => setDrawn(shown + STEP)); }, { root: list.current, rootMargin: "200px" });
    near.observe(last);
    return () => near.disconnect();
  }, [shown, listed.length]);
  // a jump: its section is drawn first, then its line stands at the top of the list (the line sticks, so the row under it is measured)
  useLayoutEffect(() => {
    const head = to.current && list.current?.querySelector(`[data-group="${to.current}"], [data-age="${to.current}"]`);
    if (!head) return;
    to.current = null;
    list.current.scrollTop = (head.nextElementSibling?.offsetTop || 0) - (head.offsetHeight || 0);
    measure();
  });
  const jump = (group) => {
    const first = listed.findIndex((row) => groupOf(row) === group);
    to.current = group;
    setDrawn(Math.max(drawn, first + STEP));
    turn((n) => n + 1);
  };
  const toggle = group => {if(!open.has(group)) setDrawn(Math.max(drawn,ordered.findIndex(row=>groupOf(row)===group)+ordered.filter(row=>groupOf(row)===group).length));setOpen(was=>{const next=new Set(was);if(!next.delete(group)) next.add(group);return next;});};
  const [count, scrolled] = seen.split(":").map(Number);
  const inView = seen ? Math.min(count, shown) : shown;
  const on = () => {
    if(!long) {setLong(true);setDrawn(listed.length);} else {setLong(false);setDrawn(STEP);if(list.current) list.current.scrollTop=0;}
    measure();
  };
  const draw = (row) => (AGES.has(groupOf(row)) ? <IdeaLine key={row.id} row={row} age={groupOf(row)} now={now} />
    : <Card key={row.id} row={row} column={id} tone={column.tones.get(row.id)} now={now} />);
  const head = <><Glyph stage={id} /><b>{todo && (total || held) ? "To do and ideas" : wordOf(column)}</b></>;
  if (!total && !held) return <section class="kr" data-column={id}><header data-column-head>{head}</header></section>;
  const moving = movesOf(column).flatMap(([tone, n]) => Array(n).fill(tone));
  const stories = rows.filter((row) => !AGES.has(column.groups.get(row.id))).length; // a project's limit for To do counts stories, not ideas
  return (
    <section class="kc" data-column={id} onpointerenter={() => { hover.current = true; }} onpointerleave={() => { hover.current = false; turn((n) => n + 1); }}>
      <header class="kh" data-column-head>{head}<em ref={value}>{limit && !todo ? `${total} of ${limit}` : total}</em><span>{todo ? partsOf(column, jump) : lineOf(column)}</span></header>
      <div class={total > 10 ? "kb share" : "kb"} aria-hidden="true">{moving.map((tone, n) => <i key={n} data-t={tone} />)}{total > 10 && moving.length > 0 && total > moving.length && <s style={{ flex: `${total - moving.length} 1 0` }} />}</div>
      <div class="kl" data-card-list ref={list} data-long={long ? "" : undefined} onScroll={measure}>
        {!total && <div class="nothing">Nothing here now.</div>}
        {itemsOf({ rows: ordered, list: listed, drawn: shown, groupOf, draw, line, open, onOpen: toggle, limit: todo && limit ? `${stories} of ${limit} to do` : "" })}
      </div>
      {(listed.length > capacity.current || long) && <Foot below={Math.max(0,listed.length-(long ? inView : capacity.current))} expanded={long} onClick={on} />}
    </section>
  );
}

export function Columns({ columns, now, frozen, line, filter, filterName, onClear, tools }) {
  const row = useRef(null), opened = useRef(false);
  const tiles = useContext(Tiles), place = placed(tiles?.at.columns);
  const whole = Boolean(tiles?.editing); // while editing the tile holds the stage line too: the grip stands there
  const box = useOpen(filter); // the columns come back with a new height: it glides (the cards still leave at once)
  // Place and Mark: a column's keys are its story numbers in order; ideas are lines, not cards
  const moves = useMoves(Object.fromEntries(columns.map((column) => [column.id, column.rows.filter((one) => !AGES.has(column.groups.get(one.id))).map((one) => one.id)])));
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
    <div class="kboard" ref={moves} style={place} data-columns={whole ? "" : undefined}>
      <StageLine columns={columns} row={row} onPick={show} tools={tools} grip={<Grip id="columns" />} head={whole ? tiles.head("columns") : null} />
      <div ref={box}>{!all && filter
        ? <div class="cols" data-columns={whole ? undefined : ""} data-empty="true" style={place}><div class="empty"><b>No story matches {filterName}</b><p>Nothing on the Board fits this filter.</p><button type="button" class="btn" data-filter="clear" onClick={onClear}>Show every story</button></div></div>
        : <div class="krow" data-columns={whole ? undefined : ""} ref={row} style={place}>{columns.map((column) => <Column key={`${column.id}:${filter}`} column={column} now={now} held={frozen?.has(column.id)} line={line} />)}</div>}</div>
    </div>
  );
}
