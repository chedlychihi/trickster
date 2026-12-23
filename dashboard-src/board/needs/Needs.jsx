// What needs the owner, first on the Board (docs/specs/new-dashboard.md, value 3; dash-1, dash-8, dash-9, dash-13): the server's one list,
// two columns of lines, each opening in place. While an answer is held (8 s) its line stays and the count already is the new one; the
// columns and heights stay until the page has settled once. One line says why the answers are off (no key, or no connection).
import { useState } from "preact/hooks";
import { Dot } from "../../shared/Dot.jsx";
import { NeedRow } from "./NeedRow.jsx";
import { plural } from "../../shared/words.js";

const SHOWN = 4; // more than this folds behind "Show n more"

export function Needs({ items, queue, off, why, open, windowId, hidden }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, SHOWN);
  const rows = Math.ceil(shown.length / 2);
  return (
    <section class="needs" data-needs hidden={hidden}>
      {items.length > 0 && <h2><span>Needs you</span><em class="n" data-count="needs">{open}</em>{why ? <span class="why" data-why>{why}</span> : null}</h2>}
      {items.length === 0 ? (
        <div class="calm"><Dot status="green" /><b>Nothing needs you</b><span>No story is waiting for your answer.</span></div>
      ) : (
        <div class="need-grid" style={{ "--rows": rows }}>
          {shown.map((item) => <NeedRow key={item.need.kind + (item.need.id ?? item.need.run)} item={item} entry={queue.get(item.need.id)} queue={queue} off={off} hideUndo={item.need.id === windowId} />)}
        </div>
      )}
      {items.length > SHOWN && <button type="button" class="more" onClick={() => setAll(!all)}>{all ? "Show less" : `Show ${plural(items.length - SHOWN, "more", "more")}`}</button>}
    </section>
  );
}
