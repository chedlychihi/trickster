// The Board (docs/specs/new-dashboard.md, part 3, #939; the drawing docs/specs/pictures/new-dashboard.html, dash-1 to dash-13, dash-29):
// what needs the owner, the plan, the check and the agents, the cards per stage, and what was finished (done-section.md). A page is an arrangement of the shared
// parts and the data of the server; this file only arranges. Tests: test/dashboard/new-board-answers.test.js, -view.test.js, done-section*.test.js.
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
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
import { Tiles } from "./Section.jsx";
import { placeLayout } from "./layout.js";
import { useLayout } from "./sizes.js";
import { plural } from "../shared/words.js";

// the report window of the Reports section and its kept list of opened reports, for the Done section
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
  const layout = useLayout();
  const hidden = new Set(items.length ? [] : ["needs"]);
  const at = Object.fromEntries(placeLayout(layout.tiles, hidden).map((one) => [one.id, one]));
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
        <Tiles.Provider value={{ at }}>
        <div class="tiles">
          <Needs {...all} />
          <ChecksStrip {...all} />
          <AgentsStrip {...all} />
          <PlanStrip {...all} now={now} onDone={openDone} />
          <Done {...all} seen={seen} reports={REPORTS} />
        <CardData.Provider value={{ meta, rows: state.rows, askOf, onPicture }}>
        <Columns columns={kept} now={state.now} frozen={frozen.current} line={Boolean(meta.plan?.startedAt)} filter={route.f} filterName={FILTERS.find(([id]) => id === route.f)?.[1]} onClear={() => update({ f: "" })}
          tools={<FilterRow filter={route.f} counts={counts} onFilter={(f) => update({ f })} />} />
        </CardData.Provider>
        </div>
        </Tiles.Provider>
        <QuickLook open={look} onOpen={setLook} meta={meta} rows={state.rows} clock={state.now} askOf={askOf} onPicture={onPicture} />
        {shot && <PictureWindow {...shot} onClose={() => setShot(null)} />}
        {back && <Toast ok text="Connected again. The page is up to date." ms={4000} onDone={() => setBack(false)} />}
      </>}
    </Frame>
  );
}
