// An idea's line in the joined column (docs/specs/board-stages-rest.md, "Idea column", #965; board-follow-ups-cards.md): no card. A
// "[Word] " in front of a title is not shown.
import { ago, titleOf } from "../../shared/words.js";
import { bare } from "../../shared/title.js";
import { daysOf } from "../data.js";
import { RightClick } from "../../shared/RightClick.jsx";

export const IdeaLine = ({ row, age, now }) => <a class={`ki ${age}`} data-idea={row.id} href={`/story/${row.id}`}>
  <span class="kt2" data-title title={bare(row.title)}>{row.short ? titleOf(row) : bare(row.title)}</span>
  {age === "new" ? <span class="ku">#{row.id} · {ago(row.addedAt, now)}</span> : <em>{daysOf(row, now)} d</em>}
  <RightClick />
</a>;
