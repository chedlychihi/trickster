// The Idea column's lines (docs/specs/board-stages-rest.md, "Idea column", #965): by the day each came in, newest first, a line each,
// no card. A "[Word] " in front of a title is not shown.
import { ago, startOfDay, titleOf } from "../../shared/words.js";

const DAY = 86400000;
const daysOf = (row, now) => Math.max(0, Math.round((startOfDay(now) - startOfDay(Date.parse(row.addedAt) || 0)) / DAY));
const ageOf = (row, now) => { const days = daysOf(row, now); return days === 0 ? "new" : days <= 7 ? "week" : "old"; };
const NAMES = { new: "New today", week: "This week", old: "Older" };
const bare = (text) => String(text || "").replace(/^\[[^\]]*\]\s*/, "");

/** The column head's second line */
export function ideaLine(rows, now) {
  const size = (age) => rows.filter((row) => ageOf(row, now) === age).length;
  return [size("new") && `${size("new")} new`, size("old") && `${size("old")} over a week old`].filter(Boolean).join(", ");
}

/** The first `drawn` lines, with each group's line before its first */
export function ideaItems(rows, drawn, now) {
  return rows.slice(0, drawn).flatMap((row, at, part) => {
    const age = ageOf(row, now), head = !at || age !== ageOf(part[at - 1], now);
    return [
      head ? <h4 key={`g${age}`} class="gl"><b>{NAMES[age]}</b><em>{rows.filter((one) => ageOf(one, now) === age).length}</em><i /></h4> : null,
      <a key={row.id} class={`ki ${age}`} data-idea={row.id} href={`/story/${row.id}`}>
        <span class="kt2" data-title title={bare(row.title)}>{titleOf({ short: row.short, title: bare(row.title) })}</span>
        {age === "new" ? <span class="ku">#{row.id} · {ago(row.addedAt, now)}</span> : <em>{daysOf(row, now)} d</em>}
      </a>,
    ];
  });
}
