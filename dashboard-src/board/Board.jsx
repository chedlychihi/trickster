// The Board (docs/specs/new-dashboard.md, part 3, #939; the drawing docs/specs/pictures/new-dashboard.html, dash-1 to dash-13, dash-29):
// what needs the owner, the plan, the check and the agents, the cards per stage, and what was finished (done-section.md). A page is an arrangement of the shared
// parts and the data of the server; this file only arranges. Tests: test/dashboard/new-board-answers.test.js, -view.test.js, done-section*.test.js.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { MotionNotice } from "../shared/MotionNotice.jsx";
import { Frame } from "../shared/Frame.jsx";
import { Toast } from "../shared/Toast.jsx";
import { LOOK, keyOf } from "../shared/write.js";
import { useQueue } from "../shared/queue.js";
import { useRoute } from "./route.js";
import { Needs } from "./needs/Needs.jsx";
import { askOf } from "./needs/say.js";
import { AgentsStrip } from "./agents/Strips.jsx";
import { PlanStrip } from "./plan/PlanStrip.jsx";
import { nowRows } from "./plan/plan.js";
import { ChecksStrip } from "./checks/ChecksStrip.jsx";
import { Search, FilterRow } from "./tools/Tools.jsx";
import { Columns } from "./columns/Columns.jsx";
import { CardData } from "./columns/Card.jsx";
import { QuickLook } from "./look/QuickLook.jsx";
import { PictureWindow } from "../shared/PictureWindow.jsx";
import { Done } from "./done/Done.jsx";
import { keyOf as docKey, readKept, keep } from "./agents/Reports.jsx";
import { ReportWindow } from "../shared/Reader.jsx";
import { FILTERS, columnsOf, driftOf, factsOf, needsOf, rowsOf } from "./data.js";
import { openAt } from "../shared/Opener.jsx";
import { Tiles, nameOf } from "./Section.jsx";
import { inRows, moveTile, placeLayout, widen } from "./layout.js";
import { over } from "../shared/wheel.js";
import { tileIn, useDrag } from "./drag.js";
import { Drop } from "./Drop.jsx";
import { watch } from "../shared/measured.js";
import { keepLayout, savedLayout, useLayout } from "./sizes.js";
import { plural } from "../shared/words.js";

// the report window of the Reports section and its kept list of opened reports, for the Done section
const WAYS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
/** The drawn places by id, each with the ids it shares a line with */
const around = (places) => Object.fromEntries(places.map((one, i) => [one.id, { ...one,
  left: places[i - 1]?.row === one.row ? places[i - 1].id : null, right: places[i + 1]?.row === one.row ? places[i + 1].id : null }]));
/** "Checks, row 2, left, 6 of 12" */
const whereOf = ({ id, row, span, left, right }) => [nameOf(id), `row ${row}`, left ? (right ? "middle" : "right") : right && "left", `${span} of 12`].filter(Boolean).join(", ");
/** `id` `by` columns wider, out of the neighbour at its right, else at its left */
const wider = (tiles, { id, left, right }, by) => (right ? widen(tiles, id, by) : left ? widen(tiles, left, -by) : tiles);
const REPORTS = { Window: ReportWindow, unread: (doc) => !(readKept() || []).includes(docKey(doc)), read: (doc) => keep([...(readKept() || []), docKey(doc)]) };
const ON = { needs: (row, facts) => facts.needs.has(row.id), failed: (row, facts) => facts.failed.has(row.id), risky: (row, facts) => facts.risky.has(row.id), codex: (row, facts) => facts.codex.has(row.id) };
const said = (open) => (open === 0 ? "Nothing needs you" : `${plural(open, "thing")} ${open === 1 ? "needs" : "need"} you`);

export function Board({ state, store, queue, seen, windowId }) {
  useQueue(queue);
  const [route, update] = useRoute();
  const [back, setBack] = useState(false);
  const [look, setLook] = useState(null); // Quick look: { id, picture, row (a finished story, which `rows` does not hold) }; a section starts it with `onLook`
  const [shot, setShot] = useState(null); // the picture window: { pictures, start }
  const onPicture = (pictures, start) => setShot({ pictures, start });
  const meta = state.meta, lostBefore = useRef(false), frozen = useRef(null);
  const data = useMemo(() => {
    const rows = rowsOf(state), facts = factsOf(meta, rows);
    const drawn = columnsOf(meta, rows, state.now);
    return { rows, facts, ...drawn, items: needsOf(meta, state), drift: driftOf(meta, state), now: nowRows(meta, rows) };
  }, [state.rows, meta]); // a meta read every minute moves the quiet times; a lost page stands still
  const { rows, facts, columns, items, drift, now } = data;
  const layout = useLayout(), { editing } = layout;
  const grid = useRef(null), [wide, setWide] = useState(true); // one flag for the menu entry and the mode; not measured counts as wide
  useLayoutEffect(() => {
    const el = grid.current;
    if (!el) return undefined;
    const measure = () => setWide(!el.offsetWidth || el.offsetWidth >= 900);
    measure();
    const unwatch = watch([el], measure);
    window.addEventListener("resize", measure);
    return () => { unwatch?.(); window.removeEventListener("resize", measure); };
  }, [state.ready]);
  useLayoutEffect(() => { if (editing && !wide) layout.done(); }, [editing, wide]);
  const hidden = new Set(items.length || editing ? [] : ["needs"]);
  const [draft, setDraft] = useState(null); // the widths under a running drag
  const [lit, setLit] = useState(null); // {id: the tile left of the line, side} of a dragged corner: that line shows its words
  const places = placeLayout(wide ? draft || layout.tiles : inRows(layout.tiles).map((one) => ({ ...one, w: 12 })), hidden);
  const at = around(places);
  const [told, setTold] = useState({ text: "" });
  const [moved, setMoved] = useState(null); // the tile just placed by a drag or a key
  useLayoutEffect(() => { // the sticky bar lies over the top of the page: a tile that lands behind it is brought out
    const tile = moved && tileIn(grid.current, moved.id), bar = document.querySelector("[data-layout-bar]");
    if (tile && bar && tile.getBoundingClientRect().top < bar.getBoundingClientRect().bottom) tile.scrollIntoView({ block: "start" });
  }, [moved]);
  const drag = useDrag(editing, grid, places, (id) => setMoved({ id }));
  const key = (id, event) => {
    const way = WAYS[event.key];
    if (!way || (event.shiftKey && (way === "up" || way === "down"))) return;
    event.preventDefault();
    const tiles = savedLayout();
    const made = event.shiftKey ? { tiles: wider(tiles, at[id], way === "right" ? 1 : -1) } : moveTile(tiles, id, way);
    if (made.refused) return setTold({ text: made.refused, refused: true });
    if (made.tiles === tiles) return;
    keepLayout(made.tiles);
    setMoved({ id });
    setTold({ text: whereOf(around(placeLayout(made.tiles))[id]) });
  };
  /** The width line right of `id`: the columns one gains, the other gives */
  const line = (id) => {
    const own = at[id].span, other = at[at[id].right].span;
    const moved = (w) => { const tiles = savedLayout(); return widen(tiles, id, w - placeLayout(tiles).find((one) => one.id === id).span); };
    return { lit: lit?.id === id ? lit.side : undefined, say: `${own} and ${other} of 12`, size: { value: own, min: 4, max: own + other - 4, reset: () => {},
      set: (w, keep = true) => { if (keep) keepLayout(moved(w)); setDraft(keep || w === null ? null : moved(w)); } } };
  };
  useLayoutEffect(() => {
    if (editing) grid.current.querySelector(places[0].id === "columns" ? ".kboard" : `[data-section="${places[0].id}"]`)?.scrollIntoView({ block: "start" });
  }, [editing]);
  useEffect(() => {
    if (!editing) return undefined;
    // caught on the way down: what lies over the page still stands there; a dragged head ends here, a line or corner keeps its own Esc
    const esc = (event) => { if (event.key === "Escape" && !drag.end() && !document.querySelector("[data-dragging]") && !over()) layout.done(); };
    window.addEventListener("keydown", esc, true);
    return () => window.removeEventListener("keydown", esc, true);
  }, [editing]);
  const lost = Boolean(state.age), off = lost || !keyOf();
  const why = keyOf() ? "" : LOOK;
  const answered = (item) => ["held", "sending", "sent"].includes(queue.get(item.need.id)?.state); // its line is folded: it no longer waits
  const open = items.filter((item) => !answered(item)).length;

  useEffect(() => { if (lostBefore.current && !lost) setBack(true); lostBefore.current = lost; }, [lost]);
  const busy = queue.all().some((entry) => entry.state !== "failed"); // while an answer waits the columns stay (value 3)
  if (busy && !frozen.current) frozen.current = new Set(columns.filter((column) => column.rows.length).map((column) => column.id));
  if (!busy) frozen.current = null;

  const kept = route.f ? columns.map((column) => ({ ...column, rows: column.rows.filter((row) => ON[route.f](row, facts)) })) : columns;
  const counts = Object.fromEntries(FILTERS.map(([id]) => [id, rows.filter((row) => row.stage !== "done" && row.stage !== "inbox" && ON[id](row, facts)).length]));
  const openDone = () => { // the Plan's "n of m stories done"
    const done = document.querySelector('[data-section="done"]');
    if (done.hasAttribute("data-inert")) return;
    openAt(done);
    done.scrollIntoView({ block: "start" });
  };
  const all = { meta, rows: state.rows, clock: state.now, store, queue, off, why, items, drift, open, windowId, onLook: setLook }; // every section gets all of it
  return (
    <Frame state={state} store={store} lostNote={lost ? "Answers wait until the connection is back" : undefined} title="Board"
      sub={state.ready && <span class="sub" data-sub data-waits={open > 0 ? "" : undefined}>{said(open)}</span>}
      tools={<Search rows={rows.filter((row) => row.stage !== "done" || meta.views?.[row.id]?.stage)} meta={meta} facts={facts} query={route.q} onQuery={(q) => update({ q })} />}>
      {state.ready && <>
        <MotionNotice />
        <Tiles.Provider value={{ at, editing, key, line, draft: (tiles, line = null) => { setDraft(tiles); setLit(line); }, head: drag.head }}>
        {editing && <div class="layout-bar" data-layout-bar>
          <span>Drag a section by its head. Drag the lines to size it.</span>
          <span class={told.refused ? "layout-say" : "vh"} aria-live="polite">{told.text}</span>
          <span class="layout-acts">
            <button type="button" class="btn" data-kind="primary" onClick={() => { setTold({ text: "" }); layout.done(); }}>Done</button>
            <button type="button" class="btn" disabled={!layout.canUndo} onClick={layout.undo}>Undo</button>
            <button type="button" class="btn" disabled={!layout.changed} onClick={layout.standard}>Standard layout</button>
          </span>
        </div>}
        <div class="tiles" ref={grid} data-editing={editing ? "" : undefined}>
          <Needs {...all} />
          <ChecksStrip {...all} />
          <AgentsStrip {...all} />
          <PlanStrip {...all} now={now} onDone={openDone} />
          <Done {...all} seen={seen} reports={REPORTS} />
        <CardData.Provider value={{ meta, rows: state.rows, askOf, onPicture }}>
        <Columns columns={kept} now={state.now} frozen={frozen.current} line={Boolean(meta.plan?.startedAt)} filter={route.f} filterName={FILTERS.find(([id]) => id === route.f)?.[1]} onClear={() => update({ f: "" })}
          tools={<FilterRow filter={route.f} counts={counts} onFilter={(f) => update({ f })} wide={wide} onEdit={layout.edit} />} />
        </CardData.Provider>
        </div>
        <Drop drag={drag} />
        </Tiles.Provider>
        <QuickLook open={look} onOpen={setLook} meta={meta} rows={state.rows} clock={state.now} askOf={askOf} onPicture={onPicture} />
        {shot && <PictureWindow {...shot} onClose={() => setShot(null)} />}
        {back && <Toast ok text="Connected again. The page is up to date." ms={4000} onDone={() => setBack(false)} />}
      </>}
    </Frame>
  );
}
