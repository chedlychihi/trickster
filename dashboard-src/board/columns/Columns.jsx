// The Board's columns (docs/specs/new-dashboard.md, values 5 and 10; dash-1, dash-8, dash-3): one column per stage, a project's after-merge
// columns too with "n of limit" when it set one; empty stages next to each other are one slim rail at their place. A column shows its
// first cards and "Show more n"; the cards under it are drawn only when near the view (content-visibility in the sheet), so 300 cards
// scroll smoothly. A column that held cards while an answer waits stays a column, empty ("Nothing here now"), until the page settles.
import { useState } from "preact/hooks";
import { Fold } from "../../shared/Fold.jsx";
import { Glyph } from "../../shared/Icon.jsx";
import { Card } from "./Card.jsx";
import { edgeOf } from "../data.js";
import { bigGroups } from "./groups.js";
import { stageWord, titleOf } from "../../shared/words.js";

const FIRST = 5, FIRST_IDEAS = 3, STEP = 20;
const filled = (column) => column.rows.length + (column.ideas?.length || 0);

function Column({ column, facts, now, held, group, allRows }) {
  const [shown, setShown] = useState(FIRST), [shownIdeas, setShownIdeas] = useState(FIRST_IDEAS), [folded, setFolded] = useState(() => new Set());
  const fold = (key) => setFolded((was) => { const next = new Set(was); if (!next.delete(key)) next.add(key); return next; });
  const { rows, limit, ideas = [] } = column, id = column.id;
  const draw = (row) => <Card key={row.id} row={row} facts={facts} column={id} edge={edgeOf(row, facts, id)} now={now} place={column.places?.get(row.id) || 0} />;
  const cards = group === "big" ? bigGroups(rows, allRows).flatMap((one) => [
    <h4 key={`big:${one.id}`} class="gh gh-big"><button type="button" class="gt" data-group-toggle={one.id} aria-expanded={!folded.has(one.id)} aria-label={`${folded.has(one.id) ? "Open" : "Fold"} ${one.title}`} onClick={() => fold(one.id)}>{folded.has(one.id) ? "▸" : "▾"}</button><span class="gn" data-big-group={one.id} title={one.fullTitle}>{one.title}</span><span class="n" data-group-count={one.id}>{one.cards.length} {one.cards.length === 1 ? "story" : "stories"}</span></h4>, ...(folded.has(one.id) ? [] : one.cards.map(draw)),
  ]) : rows.slice(0, shown).flatMap((row, at, part) => {
    const name = column.groups?.get(row.id), head = name && name !== column.groups.get(part[at - 1]?.id);
    return [head ? <h4 key={`g${name}`} class={name === "next" ? "gh n" : "gh"} data-group={name} data-label={column.labels?.get(name)}><b>{name === "next" ? "Next in the plan" : name === "other" ? "Other" : column.names.get(name) || name}</b></h4> : null, draw(row)];
  });
  return (
    <section class="col" data-column={id}>
      <header class="ch" data-column-head><Glyph stage={id} /><b>{stageWord(column)}</b><span>{filled(column)}{limit ? ` of ${limit}` : null}</span></header>
      <div class="list" data-card-list>
        {filled(column) === 0 && held && <div class="nothing">Nothing here now.</div>}
        {cards}
        {group !== "big" && rows.length > shown && <button type="button" class="more" onClick={() => setShown(shown + STEP)}>Show more {rows.length - shown}</button>}
        {ideas.length > 0 && <h4 class="gh" data-group="ideas">New ideas</h4>}
        {ideas.slice(0, shownIdeas).map((row) => <Card key={row.id} row={row} facts={facts} column={id} edge="none" now={now} place={0} />)}
        {ideas.length > shownIdeas && <button type="button" class="more" onClick={() => setShownIdeas(shownIdeas + STEP)}>Show more {ideas.length - shownIdeas}</button>}
      </div>
    </section>
  );
}

/** Columns and rails in order: a run of empty stages becomes one rail */
function layout(columns, frozen) {
  const out = [];
  for (const column of columns) {
    if (filled(column) || frozen?.has(column.id)) out.push({ column });
    else if (out.at(-1)?.rail) out.at(-1).rail.push(column);
    else out.push({ rail: [column] });
  }
  return out;
}

export function Columns({ columns, rows, group, facts, now, frozen, filter, onClear }) {
  const all = columns.reduce((sum, column) => sum + filled(column), 0);
  if (!all && filter) return <div class="cols" data-columns data-empty="true"><div class="empty"><b>No story matches {filter}</b><p>Nothing on the Board fits this filter.</p><button type="button" class="btn" data-filter="clear" onClick={onClear}>Show every story</button></div></div>;
  return (
    <div class="cols" data-columns>
      {layout(columns, frozen).map((one) => (one.column
        ? <Column key={one.column.id} column={one.column} facts={facts} now={now} held={frozen?.has(one.column.id)} group={group} allRows={rows} />
        : <div key={one.rail[0].id} class="rail" data-rail data-stages={one.rail.map((column) => column.id).join(" ")} role="group" aria-label={`No stories in ${one.rail.map(stageWord).join(", ")}`}>
          {one.rail.map((column) => <span key={column.id}><Glyph stage={column.id} />{stageWord(column)}</span>)}
        </div>))}
    </div>
  );
}

/** The stories on hold, folded under the columns */
export const Hold = ({ rows }) => rows.length > 0 && (
  <Fold name="hold" summary={<>On hold<span class="n">{rows.length}</span></>}>
    <div class="hold-list">{rows.map((row) => <a key={row.id} href={`/story/${row.id}`}><span class="n">#{row.id}</span><span title={row.title}>{titleOf(row)}</span></a>)}</div>
  </Fold>
);
