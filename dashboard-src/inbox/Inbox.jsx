// The list left and one idea right, pictures 24–27. Decisions share the Board's delayed write queue.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Frame } from "../shared/Frame.jsx";
import { LOOK, keyOf } from "../shared/write.js";
import { useQueue } from "../board/queue.js";
import { DAY, countsOf, held, ideasOf, sourceOf, tabOf, titleOf } from "./data.js";
import { List } from "./List.jsx";
import { Detail } from "./Detail.jsx";

export function Inbox({ state, store, queue, windowId }) {
  useQueue(queue);
  const project = document.getElementById("app").getAttribute("data-project") || "";
  const homeKey = `trickster-inbox-home:${project}`;
  const [last, setLast] = useState(() => { try { return Number(localStorage.getItem(homeKey)) || null; } catch { return null; } });
  const [tab, setTab] = useState(() => new URLSearchParams(location.search).get("tab") === "old" ? "old" : "new"), [id, setId] = useState(null), [query, setQuery] = useState("");
  const [filter, setFilter] = useState([]), [order, setOrder] = useState("new"), [limit, setLimit] = useState(20);
  const [same, setSame] = useState(false), [askHome, setAskHome] = useState(false), [chosen, setChosen] = useState({});
  const lastFailure = useRef("");
  const off = Boolean(state.age) || !keyOf();
  const why = keyOf() ? "" : LOOK;
  const all = ideasOf(state, queue), counts = countsOf(state, queue);
  const rows = all.filter((row) => tabOf(row, state.now) === tab && (!filter.length || filter.includes(sourceOf(row))) && `${titleOf(row)} ${row.title} #${row.id}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (Date.parse(a.addedAt) - Date.parse(b.addedAt) || a.id - b.id) * (order === "old" ? 1 : -1));
  const visible = rows.slice(0, limit), row = visible.find((one) => one.id === id) || visible[0];
  const homes = Object.fromEntries(Object.values(state.rows).filter((one) => one.level === "main" && one.stage !== "done" && one.mainState !== "retired").map((one) => [one.id, one]));
  const proposed = chosen[row?.id] ?? (homes[row?.proposedHome] ? row.proposedHome : last);
  const home = homes[proposed] ? proposed : null;
  const select = (next) => { setId(next); setSame(false); setAskHome(false); };
  const remember = (next) => { setLast(next); try { if (next) localStorage.setItem(homeKey, next); else localStorage.removeItem(homeKey); } catch { /* a private browser can still sort */ } };

  const sort = (exit, to) => {
    if (off || !row || held(queue, row.id) || (exit === "snooze" && tab === "later")) return;
    if (exit === "accept" && !home) { setAskHome(true); return; }
    const body = { exit, ...(exit === "accept" ? { main: home } : exit === "decline" ? { reason: "not doing (owner, at the dashboard)" } : exit === "duplicate" ? { to } : { until: new Date(Date.now() + 14 * DAY).toISOString().slice(0, 10) }), expect: row.updatedAt };
    const said = exit === "accept" ? `is in To do, under ${titleOf(homes[home])}` : exit === "decline" ? "is not doing" : exit === "snooze" ? "is in Later" : `is the same as #${to}`;
    const next = visible[visible.indexOf(row) + 1] || visible[visible.indexOf(row) - 1];
    if (exit === "accept") remember(home);
    select(next?.id || null);
    queue.add({ id: row.id, inbox: true, tab, beforeHome: last, title: row.title, said: `${titleOf(row)} ${said}`, address: `/api/inbox/${row.id}/triage`, body });
  };
  const failed = queue.all().findLast((entry) => entry.inbox && entry.state === "failed");
  useLayoutEffect(() => {
    if (failed && lastFailure.current !== `${failed.id}:${failed.reason}`) {
      lastFailure.current = `${failed.id}:${failed.reason}`; setTab(failed.tab); select(failed.id);
    }
  }, [failed?.id, failed?.reason]);
  useLayoutEffect(() => {
    const keys = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || windowId || document.querySelector("[data-dialog]") || event.target.closest?.("input,textarea,select,[contenteditable]")) return;
      const key = event.key?.toLowerCase();
      if (key === "/") { event.preventDefault(); document.querySelector("input[data-search]")?.focus(); }
      if (key === "j" || key === "k") { const next = visible[visible.indexOf(row) + (key === "j" ? 1 : -1)]; if (next) { event.preventDefault(); select(next.id); } }
      if (!off && ["1", "2", "3", "4"].includes(key)) { event.preventDefault(); if (key === "3") setSame(!same); else sort({ 1: "accept", 2: "decline", 4: "snooze" }[key]); }
    };
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  });
  const pending = queue.all().findLast((entry) => entry.inbox && ["held", "sending"].includes(entry.state));
  const changeTab = (next) => { setTab(next); select(null); setLimit(20); };
  return <Frame inbox state={state} store={store} title="Inbox" sub={state.ready && <span class="sub">{counts.new} to sort</span>} lostNote={state.age ? "Changes wait until the connection is back" : undefined}
    loading={<div class="inbox-loading" data-skeleton><div>{Array.from({ length: 8 }, (_, i) => <i class="sk" style={{ height: "56px" }} key={i} />)}</div><div><i class="sk" style={{ height: "28px", width: "70%" }} /><i class="sk" style={{ height: "70px" }} /><i class="sk" style={{ height: "40px" }} /></div></div>}
    tools={<label class="inbox-search"><span class="vh">Search ideas</span><input data-search placeholder="Search ideas" value={query} onInput={(event) => { setQuery(event.currentTarget.value); select(null); }} /><kbd>/</kbd></label>}>
    <div class="inbox" data-inbox>
      <List {...{ all, rows, counts, tab, filter, order, limit, homes, queue }} now={state.now} selected={row?.id} select={select} setTab={changeTab} setFilter={(next) => { setFilter(next); select(null); }} setOrder={setOrder} more={() => setLimit(limit + 20)} />
      {row ? <Detail key={row.id} {...{ row, tab, home, homes, askHome, same, setSame, sort, off, state, queue }} chooseHome={(next) => { setChosen({ ...chosen, [row.id]: next }); setAskHome(false); }} />
        : <div class="inbox-empty" data-inbox-empty><b>{query || filter.length ? "No idea matches" : tab === "new" ? "The Inbox is empty" : "Nothing here"}</b><p>{query || filter.length || tab !== "new" ? "Try another search or another filter." : "Every idea is sorted. New ideas from you and from agents show here."}</p></div>}
    </div>
    {why && <p class="why inbox-why" data-why>{why}</p>}
    {failed && <p class="err inbox-reason" data-reason role="alert">{failed.reason}</p>}
    {pending && !windowId && <div class="toast" role="status"><span title={pending.title}>{pending.said}</span>{pending.state === "held" ? <button type="button" data-undo onClick={() => { queue.undo(pending.id); if (pending.body.exit === "accept") remember(pending.beforeHome); setTab(pending.tab); select(pending.id); }}>Undo</button> : <span>Sending…</span>}</div>}
  </Frame>;
}
