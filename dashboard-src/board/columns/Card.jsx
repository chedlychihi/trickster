// A story's card (docs/specs/new-dashboard.md, values 5, 8 and 10; dash-1): its number with the stage's drawing, the track, the short
// title, the first sentence of its details, its labels and when it last changed. A card leads to the story's address. Only a card whose
// story or facts changed is drawn again (memo), so a change moves only its own card.
import { memo } from "preact/compat";
import { Label } from "../../shared/Label.jsx";
import { Icon, Glyph } from "../../shared/Icon.jsx";
import { titleOf, ago } from "../../shared/words.js";
import { aboutOf } from "../data.js";

const KIND_ICON = { feature: "spark", fix: "wrench", docs: "file" };

/** The labels a card shows, from what the server knows of the story */
function labelsOf(row, facts, column) {
  const out = [], agent = facts.agents.get(row.id);
  if (agent || row.agent) out.push(<Label key="agent" tone="blue"><Icon name="agent" size={12} />{agent?.role || row.agent}</Label>);
  else if (column === "building") out.push(<Label key="wait" tone="muted"><Icon name="clock" size={12} />waits for a builder</Label>);
  if (facts.codex.has(row.id)) out.push(<Label key="codex" tone="blue"><Icon name="file" size={12} />codex</Label>);
  if (facts.running.has(row.id)) out.push(<Label key="run" tone="amber"><Icon name="clock" size={12} />check running</Label>);
  if (facts.failed.has(row.id)) out.push(<Label key="red" tone="red"><Icon name="x" size={12} />check failed</Label>);
  if (column === "merge" && facts.passed.has(row.id)) out.push(<Label key="ok" tone="green"><Icon name="check" size={12} />checks passed</Label>);
  return out;
}

function CardView({ row, facts, column, edge, now, place }) {
  const labels = labelsOf(row, facts, column), about = column === "todo" && row.stage !== "inbox" ? "" : aboutOf(row); // a To do card has no description line (#1160); an idea keeps it
  return (
    <a class="card" data-card={row.id} data-edge={edge} href={`/story/${row.id}`}>
      <div class="top"><span class="pill" style={{ "--c": `var(--stage-${row.stage}, var(--accent))` }}><Glyph stage={row.stage} />#{row.id}</span>{row.stage === "inbox" ? <span class="chip">idea</span> : row.tag ? <span class="chip">{row.tag}</span> : null}{place ? <span class="place" data-card-place title="Place in the plan">{place}</span> : null}</div>
      <div class="ti" data-card-title title={row.title}>{titleOf(row)}</div>
      {about ? <div class="ds" data-card-about>{about}</div> : null}
      {labels.length > 0 && <div class="lb" data-card-labels>{labels}</div>}
      {row.progress ? <div class="pg" data-card-progress><span class="bar" role="img" aria-label={`${row.progress.done} of ${row.progress.all} steps`}><i style={{ width: `${Math.round((row.progress.done / row.progress.all) * 100)}%` }} /></span>{row.progress.done} of {row.progress.all}</div> : null}
      <div class="ft"><Icon name={KIND_ICON[row.kind] || "dots"} size={14} />{row.route?.path === "risky" && <Icon name="risk" size={14} />}<time>{ago(row.updatedAt || row.addedAt, now)}</time></div>
    </a>
  );
}

const same = (a, b) => a.row === b.row && a.edge === b.edge && a.now === b.now && a.place === b.place && a.column === b.column && a.facts.signature(a.row.id) === b.facts.signature(b.row.id);
export const Card = memo(CardView, same);
