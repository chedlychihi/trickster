// The Plan's Next (docs/specs/board-look.md, "Rows of the Plan"): every story with a place, the first marked. The rows come from
// nextRows of plan.js, the steps and parts from the one record a story; this file only draws them.
import { Glyph, Icon } from "../../shared/Icon.jsx";
import { Bar } from "../../shared/Bar.jsx";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { titleOf } from "../../shared/title.js";
import { Group } from "../../shared/List.jsx";
import { CutList } from "../../shared/Foot.jsx";
import { segmentsOf } from "./plan.js";

/** "3 of 12 steps · 2 of 8 parts"; a story of parts only says its parts */
function Progress({ steps, parts }) {
  if (!steps) return null;
  const done = parts?.filter((part) => part.done).length;
  const words = [!(parts && parts.length === steps.all) && `${steps.done} of ${steps.all} steps`, parts && `${done} of ${parts.length} parts`].filter(Boolean).join(" · ");
  return <span class="now-steps"><Icon name="steps" size={14} />
    <Bar segments={segmentsOf(steps.done, steps.all, false, Math.min(steps.all, 10))} label={`${steps.done} of ${steps.all} steps`} />{words}</span>;
}

export const PlanNext = ({ rows, sized, empty }) => <Group name="Next" list="next" count={rows.length && `${rows.length} ${rows.length === 1 ? "story" : "stories"}`} empty={empty}>
  <CutList count={rows.length} rows={8} sized={sized}>{rows.map(({ row, record, after }, at) => <div class="prow next-row" key={row.id}>
    <StoryLine copy id={row.id} title={titleOf(row)} full={row.title} lead={<span class="p-sign"><Glyph stage="todo" /></span>}
      facts={[<span class="now-facts">#{row.id}<Progress steps={record.steps} parts={record.parts} /></span>, ...after.map((id) => `after #${id}`)]}
      end={at === 0 && <span class="next-chip">Next</span>} />
  </div>)}</CutList>
</Group>;
