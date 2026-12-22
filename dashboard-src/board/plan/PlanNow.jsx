// The Plan panel's Now section (docs/specs/plan-panel.md, values 1 to 3): each story in flight, its step, who has it and since when. It
// reads what comes with the Board (rows, agents, codex, needs), with the story window's step and holder rules.
import { Head } from "../../shared/Head.jsx";
import { Pipeline } from "../../shared/Pipeline.jsx";
import { pipelineOf, holderOf, WAITS } from "../../shared/pipeline.js";
import { titleOf } from "../../shared/title.js";
import { plural, span } from "../../shared/words.js";

const DAY = 86400000;
const IN_FLIGHT = new Set(["spec", "tests", "building", "checks", "look", "merge"]); // the Board's columns; an extension's column gives no row
const NAMES = pipelineOf("spec", {}, false, false, [], []).map((step) => step.name);

/** Running first, then waiting for the owner, then the rest, newest change first in each */
export function nowRows(meta, columns, hold) {
  const runs = new Map(); // the first agent of a story names its row, else its Codex job
  const run = (story, role, at) => { if (story != null && !runs.has(story)) runs.set(story, { role, outcome: "running", at }); };
  for (const one of meta.agents || []) run(one.story, one.role, one.since);
  for (const one of meta.codex || []) run(one.story, "codex", one.since);
  const waits = new Set((meta.status?.needsList || []).filter((one) => WAITS.includes(one.kind)).map((one) => one.id));
  const todo = columns.find((column) => column.id === "todo")?.rows || [];
  const found = [
    ...columns.filter((column) => IN_FLIGHT.has(column.id)).flatMap((column) => column.rows.map((row) => ({ row, stage: column.id }))),
    ...[...todo, ...hold].filter((row) => runs.has(row.id)).map((row) => ({ row, stage: "spec" })),
  ];
  const parts = new Set(found.map(({ row }) => row.parent)); // a main story with a part in flight gives way to its parts
  return found.filter(({ row }) => !(row.level === "main" && parts.has(row.id))).map(({ row, stage }) => {
    const on = runs.get(row.id), needs = Boolean(row.needs) || waits.has(row.id);
    return { row, stage, needs, runs: on ? [on] : [], rank: on ? 0 : needs ? 1 : 2 };
  }).sort((a, b) => a.rank - b.rank || String(b.row.updatedAt || "").localeCompare(String(a.row.updatedAt || "")));
}

/** Counted on the page's clock, which moves by the minute: a redraw alone never changes the words */
function since(iso, clock) {
  const gone = clock - Date.parse(iso);
  if (!Number.isFinite(gone)) return "–";
  if (gone < 60000) return "just now";
  return gone < DAY ? span(gone) : plural(Math.floor(gone / DAY), "day");
}

function Row({ item: { row, stage, needs, runs }, clock }) {
  const holder = holderOf(stage, needs, runs);
  return <div class="plan-now-row" data-now-row={row.id}>
    <span class="plan-now-id">#{row.id} </span>
    <a href={`/story/${row.id}`} title={row.title}>{titleOf(row)}</a>
    <Pipeline steps={pipelineOf(stage, {}, needs, runs.length > 0, runs, [])} />
    <span class="story-holder" data-holder data-tone={holder.tone}>{holder.word}</span>
    <time>{since(runs[0]?.at || row.updatedAt, clock)}</time>
  </div>;
}

export const PlanNow = ({ rows, clock }) => <section class="plan-now" data-now>
  <Head icon="activity" title="Now" count={`${rows.length} in flight`} />
  <div class="plan-now-table">
    <div class="plan-now-row plan-now-cols"><span>Story</span><div>{NAMES.map((name) => <span key={name}>{name}</span>)}</div><span>Who has it</span><span>Time</span></div>
    {rows.map((item) => <Row key={item.row.id} item={item} clock={clock} />)}
  </div>
</section>;
