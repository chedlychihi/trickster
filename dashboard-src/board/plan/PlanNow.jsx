// The Plan's Now (docs/specs/board-look.md, "Rows of the Plan"; drawing board-cards-3): one row a story somebody works on or whose
// stage is past To do. The rows come from nowRows of plan.js; this file only draws them.
import { Glyph, Icon } from "../../shared/Icon.jsx";
import { Bar } from "../../shared/Bar.jsx";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { titleOf } from "../../shared/title.js";
import { plural, span, quietFor, stageWord } from "../../shared/words.js";
import { toneOfRole } from "../card-model.js";
import { Group } from "../../shared/List.jsx";
import { CutList } from "../../shared/Foot.jsx";
import { segmentsOf } from "./plan.js";

const DAY = 86400000;
const ASKS = { merge: "to merge", look: "to look", proposal: "to review" }; // else: to answer

/** Counted on the page's clock, which moves by the minute: a redraw alone never changes the words */
export function since(iso, clock) {
  const gone = clock - Date.parse(iso);
  if (!Number.isFinite(gone)) return "";
  if (gone < 60000) return "just now";
  return gone < DAY ? span(gone) : plural(Math.floor(gone / DAY), "day");
}

/** [tile kind, tile, first line, second line] */
function whoOf({ row, record, run, asks, quiet }, owner, clock) {
  if (run) return ["agent", <Icon name="wrench" size={18} />, run.role === "codex" ? "Codex" : run.role[0].toUpperCase() + run.role.slice(1),
    run.waits ? "waiting for its run" : quiet != null ? <span class="t-quiet">quiet for {quiet} min</span> : since(run.since, clock)];
  if (record.merging) return ["", <Icon name="branch" size={18} />, "Merge is queued", ""];
  if (asks) return ["", (owner || "!")[0].toUpperCase(), "Waits for you", ASKS[asks] || "to answer"];
  const gone = since(row.updatedAt, clock);
  return ["", "⋯", "Nobody on it", gone && gone !== "just now" ? `for ${gone}` : gone];
}

function Row({ item, stages, owner, clock }) {
  const { row, record, stage, run, asks, quiet } = item, at = stages.findIndex((one) => one.id === stage);
  const busy = run || record.check?.state === "running", tone = asks ? "you" : quiet != null ? "quiet" : busy ? "work" : "idle";
  const [kind, tile, word, more] = whoOf(item, owner, clock);
  const steps = !(asks === "merge" && record.check?.state === "passed") && record.steps;
  return <div class="now-row" data-line={row.id}>
    <StoryLine copy line={false} id={row.id} title={titleOf(row)} full={row.title}
      lead={<span class="now-sign">{quiet != null && !asks ? <span class="x-m quiet" role="img" aria-label="Quiet" /> : <Glyph stage={stage} />}</span>}
      facts={[<span class="now-facts">#{row.id}{steps && <span class="now-steps"><Icon name="steps" size={14} />
        <Bar segments={segmentsOf(steps.done, steps.all, false, Math.min(steps.all, 10))} label={`${steps.done} of ${steps.all} steps`} />{steps.done} of {steps.all} steps</span>}</span>]} />
    <span class="now-stage">
      <span class="now-bar" aria-hidden="true">{stages.map((one, n) => <i key={one.id} data-tone={n < at ? "green" : n === at ? tone : undefined} />)}</span>
      <span>{at < 0 ? stageWord({ id: stage }) : `${stages[at].label}, stage ${at + 1} of ${stages.length}`}</span>
    </span>
    <span class="now-who" data-kind={kind} data-quiet={quiet != null ? "" : undefined}>
      <span class="now-tile" data-role-tone={run ? toneOfRole(run.role) : undefined} aria-hidden="true">{tile}</span>
      <span class="b"><span>{word}</span><span>{more}</span></span>
    </span>
  </div>;
}

/** Waiting for the owner stays first, then the quiet ones, then the order nowRows gave */
const place = (item) => (item.rank === 0 ? 0 : item.quiet != null ? 1 : 2);

export function PlanNow({ rows, stages, owner, clock, quietMinutes }) {
  const now = Date.now(); // as the Agents section counts it
  const sorted = rows.map((item) => ({ ...item, quiet: quietFor(item.run?.doingAt, quietMinutes, now) })).sort((a, b) => place(a) - place(b));
  return <Group name="Now" list="now" count={rows.length} empty="Nothing is running">
    <CutList grow count={rows.length}>{sorted.map((item) => <Row key={item.row.id} item={item} stages={stages} owner={owner} clock={clock} />)}</CutList>
  </Group>;
}
