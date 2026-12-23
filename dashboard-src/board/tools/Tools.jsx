// The Board's tools (docs/specs/new-dashboard.md, value 5; dash-1, dash-12): the search of the head, with its results under it, and the
// filter above the columns with the colours of the cards' edges. Both stand in the address (route.js). "/" goes to the search.
import { useEffect, useRef, useState } from "preact/hooks";
import { Icon } from "../../shared/Icon.jsx";
import { useFinished } from "./finished.js";
import { FILTERS, searchRows } from "../data.js";
import { stageWord, titleOf } from "../../shared/words.js";

export function Search({ rows, facts, query, onQuery }) {
  const box = useRef(null);
  useEffect(() => {
    const keys = (event) => {
      const typing = /^(input|textarea|select)$/i.test(event.target?.tagName || "");
      if (event.key === "/" && !typing && box.current) { event.preventDefault(); box.current.focus(); }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);
  const open = searchRows(rows, facts, query), finished = useFinished(query);
  const found = [...open, ...(finished.rows || []).filter((row) => !open.some((one) => one.id === row.id))];
  const keys = (event) => {
    if (event.key === "Escape") onQuery("");
    if (event.key === "Enter" && found[0]) location.href = `/story/${found[0].id}`;
  };
  return (
    <div class="search">
      <Icon name="search" size={14} />
      <input ref={(el) => { box.current = el; if (el && el.value !== query) el.value = query; }} data-search type="search" placeholder="Search stories" aria-label="Search stories" value={query} onInput={(event) => onQuery(event.target.value)} onKeyDown={keys} />
      <kbd>/</kbd>
      {query.trim() ? (
        <div class="sres" data-search-results>
          <h4>Stories</h4>
          {found.map((row) => <a key={row.id} data-result={row.id} href={`/story/${row.id}`}><span title={row.title}>{titleOf(row)}</span><span class="chip">{stageWord({ id: row.stage })}</span><span class="n">#{row.id}</span></a>)}
          {finished.loading && <><div class="sk" aria-hidden="true" /><div class="sk" aria-hidden="true" /></>}
          {finished.failed && <p class="doc-failed" role="alert"><Icon name="alert" size={18} /> Could not search finished stories · <button type="button" class="lk" data-retry onClick={finished.retry}>Try again</button></p>}
          {finished.rows && !found.length && <p>No story matches “{query.trim()}”.</p>}
        </div>
      ) : null}
    </div>
  );
}

const LEGEND = [["needs", "needs you"], ["failed", "failed"], ["worked", "being worked on"], ["ready", "ready to merge"], ["running", "check running"]];

export function FilterRow({ filter, counts, onFilter, group, onGroup }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  const choose = (id) => { onFilter(filter === id ? "" : id); setOpen(false); };
  return (
    <div class="tools">
      <div class="pop">
        <button type="button" class="btn" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)}>View</button>
        <div class="menu" role="menu" hidden={!open}>
          <h4>Show only</h4>
          {FILTERS.map(([id, label]) => (
            <button key={id} type="button" role="menuitemradio" aria-checked={filter === id} data-filter={id} onClick={() => choose(id)}><span class="ckm">{filter === id ? "✓" : null}</span>{label}<span class="cnt">{counts[id]}</span></button>))}
          <h4>Group by</h4>
          {[["none", "None"], ["big", "Bigger story"]].map(([id, label]) => <button key={id} type="button" role="menuitemradio" aria-checked={group === id} aria-pressed={group === id} data-group-by={id} onClick={() => { onGroup(id); setOpen(false); }}><span class="ckm">{group === id ? "✓" : null}</span>{label}</button>)}
        </div>
      </div>
      {filter ? <button type="button" class="btn" data-small data-filter="clear" onClick={() => onFilter("")}>{FILTERS.find(([id]) => id === filter)[1]}<Icon name="x" size={12} /></button> : null}
      {group === "big" ? <button type="button" class="btn" data-small data-group-chip onClick={() => onGroup("none")}>Grouped by: Bigger story<Icon name="x" size={12} /></button> : null}
      <div class="key" aria-hidden="true">{LEGEND.map(([id, label]) => <span key={id} data-edge={id}><i />{label}</span>)}</div>
    </div>
  );
}
