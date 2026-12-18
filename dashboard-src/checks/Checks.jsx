import { useLayoutEffect, useState } from "preact/hooks";
import { Frame } from "../shared/Frame.jsx";
import { List } from "./List.jsx";
import { Detail } from "./Detail.jsx";
import { Often } from "./Often.jsx";
import { lostOf, nameOf, resultOf } from "./data.js";

export function Checks({ state, store }) {
  const [id, setId] = useState(() => new URLSearchParams(location.search).get("run")), [tab, setTab] = useState("all"), [query, setQuery] = useState(""), [often, setOften] = useState(false);
  const runs = (state.meta.checks || []).map((one) => lostOf(one, Date.now()));
  const initial = runs.find((run) => run.running) || runs.find((run) => resultOf(run) === "failed") || runs.find((run) => resultOf(run) !== "lost") || runs[0];
  const run = runs.find((one) => one.id === id) || initial;
  useLayoutEffect(() => { if (run && run.id !== id) setId(run.id); }, [run?.id]);
  useLayoutEffect(() => {
    const keys = (event) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.("input,textarea,select,[contenteditable]") || document.querySelector("[data-dialog]")) return;
      if (event.key === "/") { event.preventDefault(); document.querySelector("[data-search]")?.focus(); }
    };
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, []);
  const visible = runs.filter((one) => (tab !== "failed" || resultOf(one) === "failed") && `${nameOf(one, state.rows)} ${one.branch || ""} ${one.id} #${one.story || ""}`.toLowerCase().includes(query.toLowerCase()));
  const running = runs.filter((one) => one.running).length;
  return <Frame inbox state={state} store={store} title="Checks" sub={running > 0 && <span class="sub">{running} running</span>}
    lostNote={state.age ? "Stop waits until the connection is back" : undefined}
    tools={<label class="inbox-search"><span class="vh">Search checks</span><input data-search placeholder="Search checks" value={query} onInput={(event) => setQuery(event.currentTarget.value)} /><kbd>/</kbd></label>}
    loading={<div class="checks-loading" data-skeleton><i class="sk" /><i class="sk" /></div>}>
    <div class="checks" data-checks>
      <List runs={visible} rows={state.rows} selected={run?.id} select={(next) => { setId(next); setOften(false); }} {...{ tab, setTab, often, setOften }} now={state.now} />
      {often ? <Often runs={runs} back={() => setOften(false)} /> : run ? <Detail key={run.id} {...{ run, state, store }} /> : <div class="checks-detail checks-empty"><h2>No checks yet</h2><p>Run <code>trickster check</code> to see its parts and output here.</p></div>}
    </div>
  </Frame>;
}
