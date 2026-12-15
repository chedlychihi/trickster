// The Board (docs/specs/new-dashboard.md, part 3, #939; the drawing docs/specs/pictures/new-dashboard.html, dash-1 to dash-13, dash-28, dash-29):
// what needs the owner, the plan, the check and the agents, the cards per stage, and what was finished. A page is an arrangement of the shared
// parts and the data of the server; this file only arranges. Tests: test/journeys/new-board-answers.test.js, -view.test.js, -done.test.js.
import { render } from "preact";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { Frame } from "../shared/Frame.jsx";
import { Toast } from "../shared/Toast.jsx";
import { LOOK, keyOf } from "../shared/write.js";
import { useQueue } from "./queue.js";
import { useRoute } from "./route.js";
import { Needs } from "./Needs.jsx";
import { PlanStrip, AgentsStrip } from "./Strips.jsx";
import { ChecksStrip } from "./ChecksStrip.jsx";
import { Search, FilterRow } from "./Tools.jsx";
import { Columns, Hold } from "./Columns.jsx";
import { Done } from "./Done.jsx";
import { FILTERS, columnsOf, factsOf, needsOf, rowsOf } from "./data.js";
import { plural } from "./words.js";

const ON = { needs: (row, facts) => facts.needs.has(row.id), failed: (row, facts) => facts.failed.has(row.id), risky: (row, facts) => facts.risky.has(row.id) };
const said = (open) => (open === 0 ? "Nothing needs you" : `${plural(open, "thing")} ${open === 1 ? "needs" : "need"} you`);
/** A number in the server's menu (an empty <em data-count> the page draws into); drawn again only when the number changes, so the menu is left alone otherwise */
const inMenu = (name, text) => { const el = document.querySelector(`[data-menu] [data-count="${name}"]`); if (el) render(text ? text : null, el); };

export function Board({ state, store, queue, seen, windowId }) {
  useQueue(queue);
  const [route, update] = useRoute();
  const [range, setRange] = useState(seen.base > 0 ? "since" : "7d"), [back, setBack] = useState(false);
  const meta = state.meta, doneRef = useRef(null), lostBefore = useRef(false), frozen = useRef(null);
  const data = useMemo(() => {
    const rows = rowsOf(state), facts = factsOf(meta, rows);
    return { rows, facts, ...columnsOf(meta, rows), items: needsOf(meta, state) };
  }, [state.rows, meta]);
  const { rows, facts, columns, hold, done, items } = data;
  const lost = Boolean(state.age), off = lost || !keyOf();
  const why = keyOf() ? "" : LOOK;
  const answered = (item) => ["held", "sending", "sent"].includes(queue.get(item.need.id)?.state); // its line is folded: it no longer waits
  const open = items.filter((item) => !answered(item)).length;
  const mine = seen.base > 0 ? done.filter((row) => Date.parse(row.doneAt) > seen.base) : [];

  const stages = meta.status?.stages || {}, running = (meta.checks || []).filter((run) => run.running).length;
  useLayoutEffect(() => { if (state.ready) { inMenu("needs", open); inMenu("inbox", stages.inbox); inMenu("running", running ? `${running} running` : ""); } }, [state.ready, open, stages.inbox, running]);
  useLayoutEffect(() => { document.title = `${open ? `(${open}) ` : ""}Board · trickster`; }, [open]);
  useEffect(() => { seen.touch(); }, [state.now]);
  useEffect(() => { const leave = () => { queue.flushAll(); seen.touch(); }; window.addEventListener("pagehide", leave); return () => window.removeEventListener("pagehide", leave); }, []);
  useEffect(() => { if (lostBefore.current && !lost) setBack(true); lostBefore.current = lost; }, [lost]);
  const busy = queue.all().some((entry) => entry.state !== "failed"); // while an answer waits the columns stay (value 3)
  if (busy && !frozen.current) frozen.current = new Set(columns.filter((column) => column.rows.length).map((column) => column.id));
  if (!busy) frozen.current = null;

  const kept = route.f ? columns.map((column) => ({ ...column, rows: column.rows.filter((row) => ON[route.f](row, facts)) })) : columns;
  const counts = Object.fromEntries(FILTERS.map(([id]) => [id, rows.filter((row) => row.stage !== "done" && row.stage !== "inbox" && ON[id](row, facts)).length]));
  const jump = () => { setRange("since"); doneRef.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  return (
    <Frame state={state} store={store} lostNote={lost ? "Answers wait until the connection is back" : undefined} title="Board"
      sub={state.ready && <span class="sub" data-sub>{said(open)}</span>}
      jump={state.ready && mine.length > 0 && <button type="button" class="lk" data-jump onClick={jump}>{mine.length} finished since you left</button>}
      tools={<Search rows={rows} facts={facts} query={route.q} onQuery={(q) => update({ q })} />}>
      {state.ready && <>
        <Needs items={items} queue={queue} off={off} why={why} open={open} windowId={windowId} />
        <div class="strips">
          <PlanStrip plan={meta.plan} />
          <ChecksStrip checks={meta.checks || []} rows={state.rows} store={store} off={off} />
          <AgentsStrip agents={meta.agents || []} rows={state.rows} codex={items.filter((item) => item.need.kind === "codex").length} ready={columns.find((column) => column.id === "todo")?.rows.filter((row) => row.agreed).length} />
        </div>
        <FilterRow filter={route.f} counts={counts} onFilter={(f) => update({ f })} />
        <Columns columns={kept} facts={facts} now={state.now} frozen={frozen.current} filter={FILTERS.find(([id]) => id === route.f)?.[1]} onClear={() => update({ f: "" })} />
        <Hold rows={hold} />
        <Done rows={done} total={stages.done || done.length} numbers={meta.numbers} base={seen.base} range={range} onRange={setRange} now={state.now} doneRef={doneRef} />
        {back && <Toast ok text="Connected again. The page is up to date." ms={4000} onDone={() => setBack(false)} />}
      </>}
    </Frame>
  );
}
