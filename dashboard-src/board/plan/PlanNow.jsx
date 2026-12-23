// The Plan's Now (docs/specs/board-look.md, "Rows of the Plan"; drawing board-cards-3): one row a story somebody works on or whose
// stage is past To do. The rows come from nowRows of plan.js; this file only draws them.
import { Glyph, Icon } from "../../shared/Icon.jsx";
import { Bar } from "../../shared/Bar.jsx";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { titleOf } from "../../shared/title.js";
import { plural, span } from "../../shared/words.js";
import { Group } from "../Group.jsx";
import { CutList } from "../ListFoot.jsx";
import { segmentsOf } from "./plan.js";

const DAY = 86400000, ROWS = 8;
const CORE = ["spec", "tests", "building", "checks", "look", "merge"];
const ASKS = { merge: "to merge", look: "to look", proposal: "to review" }; // else: to answer

/** Counted on the page's clock, which moves by the minute: a redraw alone never changes the words */
function since(iso, clock) {
  const gone = clock - Date.parse(iso);
  if (!Number.isFinite(gone)) return "";
  if (gone < 60000) return "just now";
  return gone < DAY ? span(gone) : plural(Math.floor(gone / DAY), "day");
}

/** [tile kind, tile, first line, second line] */
function whoOf({ row, record, run, asks }, owner, clock) {
  if (run) return ["agent", <Icon name="wrench" size={18} />, run.role === "codex" ? "Codex" : run.role[0].toUpperCase() + run.role.slice(1), since(run.since, clock)];
  if (record.merging) return ["", <Icon name="branch" size={18} />, "Merge is queued", ""];
  if (asks) return ["", (owner || "!")[0].toUpperCase(), "Waits for you", ASKS[asks] || "to answer"];
  const gone = since(row.updatedAt, clock);
  return ["", "⋯", "Nobody on it", gone && gone !== "just now" ? `for ${gone}` : gone];
}

function Row({ item, stages, owner, clock }) {
  const { row, record, stage, run, asks } = item, at = stages.findIndex((one) => one.id === stage);
  const busy = run || record.check?.state === "running", tone = asks ? "you" : busy ? "work" : "idle";
  const [kind, tile, word, more] = whoOf(item, owner, clock);
  const steps = !(asks === "merge" && record.check?.state === "passed") && record.steps;
  return <div class="now-row" data-line={row.id}>
    <StoryLine line={false} id={row.id} title={titleOf(row)} full={row.title}
      lead={<span class="now-sign">{CORE.includes(stage) ? <Glyph stage={stage} /> : <Icon name="activity" size={16} />}</span>}
      facts={[<span class="now-facts">#{row.id}{steps && <span class="now-steps"><Icon name="steps" size={14} />
        <Bar segments={segmentsOf(steps.done, steps.all, false, Math.min(steps.all, 10))} label={`${steps.done} of ${steps.all} steps`} />{steps.done} of {steps.all} steps</span>}</span>]} />
    <span class="now-stage">
      <span class="now-bar" aria-hidden="true">{stages.map((one, n) => <i key={one.id} data-tone={n < at ? "green" : n === at ? tone : undefined} />)}</span>
      <span>{at < 0 ? "" : `${stages[at].label}, stage ${at + 1} of ${stages.length}`}</span>
    </span>
    <span class="now-who" data-kind={kind}>
      <span class="now-tile" aria-hidden="true">{tile}</span>
      <span class="b"><span>{word}</span><span>{more}</span></span>
    </span>
  </div>;
}

export const PlanNow = ({ rows, stages, owner, clock }) => <Group name="Now" list="now" count={rows.length} empty="Nothing is running">
  <CutList count={rows.length} rows={ROWS}>{rows.map((item) => <Row key={item.row.id} item={item} stages={stages} owner={owner} clock={clock} />)}</CutList>
</Group>;
