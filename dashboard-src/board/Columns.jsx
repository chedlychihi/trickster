// The Board's columns (docs/specs/new-dashboard.md, values 5 and 10; dash-1, dash-8, dash-3): one column per stage, a project's after-merge
// columns too with "n of limit" when it set one; empty stages next to each other are one slim rail at their place. A column shows its
// first cards and "Show more n"; the cards under it are drawn only when near the view (content-visibility in the sheet), so 300 cards
// scroll smoothly. A column that held cards while an answer waits stays a column, empty ("Nothing here now"), until the page settles.
import { useState } from "preact/hooks";
import { Fold } from "../shared/Fold.jsx";
import { Glyph } from "../shared/Icon.jsx";
import { Card } from "./Card.jsx";
import { edgeOf } from "./data.js";
import { stageWord, titleOf } from "./words.js";

const FIRST = 5, STEP = 20;

function Column({ column, facts, now, held }) {
  const [shown, setShown] = useState(FIRST);
  const { rows, limit } = column, id = column.id;
  return (
    <section class="col" data-column={id}>
      <header class="ch" data-column-head><Glyph stage={id} /><b>{stageWord(column)}</b><span>{rows.length}{limit ? ` of ${limit}` : null}</span>
        {id === "todo" && <a class="mb" href="/sweep">Sweep</a>}</header>
      <div class="list">
        {rows.length === 0 && held && <div class="nothing">Nothing here now.</div>}
        {rows.slice(0, shown).flatMap((row, at, part) => {
          const group = column.groups?.get(row.id), head = group && group !== column.groups.get(part[at - 1]?.id);
          const place = column.places?.get(row.id) || 0;
          return [head ? <h4 key={`g${group}`} class="gh" data-group={group}>{group === "next" ? "Next in the plan" : group === "other" ? "Other" : column.names.get(group) || group}</h4> : null,
            <Card key={row.id} row={row} facts={facts} column={id} edge={edgeOf(row, facts, id)} now={now} place={place} />];
        })}
        {rows.length > shown && <button type="button" class="more" onClick={() => setShown(shown + STEP)}>Show more {rows.length - shown}</button>}
      </div>
    </section>
  );
}

/** Columns and rails in order: a run of empty stages becomes one rail */
function layout(columns, frozen) {
  const out = [];
  for (const column of columns) {
    if (column.rows.length || frozen?.has(column.id)) out.push({ column });
    else if (out.at(-1)?.rail) out.at(-1).rail.push(column);
    else out.push({ rail: [column] });
  }
  return out;
}

export function Columns({ columns, facts, now, frozen, filter, onClear }) {
  const all = columns.reduce((sum, column) => sum + column.rows.length, 0);
  if (!all && filter) return <div class="cols" data-columns><div class="empty"><b>No story matches {filter}</b><p>Nothing on the Board fits this filter.</p><button type="button" class="btn" data-filter="clear" onClick={onClear}>Show every story</button></div></div>;
  return (
    <div class="cols" data-columns>
      {layout(columns, frozen).map((one) => (one.column
        ? <Column key={one.column.id} column={one.column} facts={facts} now={now} held={frozen?.has(one.column.id)} />
        : <div key={one.rail[0].id} class="rail" data-rail data-stages={one.rail.map((column) => column.id).join(" ")} role="group" aria-label={`No stories in ${one.rail.map(stageWord).join(", ")}`}>
          {one.rail.map((column) => <span key={column.id}><Glyph stage={column.id} />{stageWord(column)}</span>)}
        </div>))}
    </div>
  );
}

/** The stories on hold, folded under the columns */
export const Hold = ({ rows }) => rows.length > 0 && (
  <Fold name="hold" summary={<>On hold<span class="n">{rows.length}</span></>}>
    <div class="hold-list">{rows.map((row) => <a key={row.id} href={`/story/${row.id}`}><span class="n">#{row.id}</span>{titleOf(row)}</a>)}</div>
  </Fold>
);
