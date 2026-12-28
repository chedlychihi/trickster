// The Board's tools (docs/specs/new-dashboard.md, value 5; dash-1, dash-12): the search of the head, with its results under it, and the
// filter at the right of the stage line. Both stand in the address (route.js). "/" goes to the search.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Waiting } from "../../shared/Skeleton.jsx";
import { Icon } from "../../shared/Icon.jsx";
import { useFinished } from "./finished.js";
import { FILTERS, searchRows, stageOfRow } from "../data.js";
import { stageWord, titleOf } from "../../shared/words.js";

export function Search({ rows, meta, facts, query, onQuery }) {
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
          {found.map((row) => <a key={row.id} data-result={row.id} href={`/story/${row.id}`}><span title={row.title}>{titleOf(row)}</span><span class="chip">{stageWord({ id: row.stage === "hold" ? "hold" : stageOfRow(meta, row) || row.stage })}</span><span class="n">#{row.id}</span></a>)}
          {finished.loading && <Waiting />}
          {finished.failed && <p class="doc-failed" role="alert"><Icon name="alert" size={18} /> Could not search finished stories · <button type="button" class="lk" data-retry onClick={finished.retry}>Try again</button></p>}
          {finished.rows && !found.length && <p>No story matches “{query.trim()}”.</p>}
        </div>
      ) : null}
    </div>
  );
}

export function FilterRow({ filter, counts, onFilter, wide, onEdit }) {
  const [open, setOpen] = useState(false);
  const pop = useRef(null);
  useLayoutEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (event.key === "Escape") setOpen(false); };
    const outside = (event) => { if (!pop.current?.contains(event.target)) setOpen(false); };
    window.addEventListener("keydown", close);
    document.addEventListener("pointerdown", outside, true);
    return () => { window.removeEventListener("keydown", close); document.removeEventListener("pointerdown", outside, true); };
  }, [open]);
  const choose = (id) => { onFilter(filter === id ? "" : id); setOpen(false); };
  return (
    <div class="tools">
      {filter ? <button type="button" class="btn" data-small data-filter="clear" onClick={() => onFilter("")}>{FILTERS.find(([id]) => id === filter)[1]}<Icon name="x" size={12} /></button> : null}
      <div class="pop" ref={pop}>
        <button type="button" class="btn" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)}>View</button>
        <div class="menu" role="menu" hidden={!open}>
          <h4>Show only</h4>
          {FILTERS.map(([id, label]) => (
            <button key={id} type="button" role="menuitemradio" aria-checked={filter === id} data-filter={id} onClick={() => choose(id)}><span class="ckm">{filter === id ? "✓" : null}</span>{label}<span class="cnt">{counts[id]}</span></button>))}
          <hr />
          <button type="button" role="menuitem" disabled={!wide} aria-disabled={!wide} onClick={() => { setOpen(false); onEdit(); }}><span class="ckm" />Edit layout{wide ? null : <span class="cnt">needs a wider window</span>}</button>
        </div>
      </div>
    </div>
  );
}
