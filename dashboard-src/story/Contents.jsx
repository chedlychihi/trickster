import { useState } from "preact/hooks";
import { Fold } from "../shared/Fold.jsx";
import { Button } from "../shared/Button.jsx";
import { time } from "./Runs.jsx";

const LIFE = { written: ["Written", "muted"], agreed: ["Agreed", "violet"], tests: ["Tests", "amber"], built: ["Built", "blue"], sentBack: ["Sent back", "red"], pr: ["Sent", "blue"], merged: ["Merged", "green"] };
export function Life({ life = {}, data }) {
  const points = Object.entries(life).filter(([key]) => LIFE[key]).sort((a, b) => Date.parse(a[1]) - Date.parse(b[1]));
  const [selected, setSelected] = useState(null);
  if (!points.length) return null;
  const point = points.find(([key]) => key === selected) || points.at(-1);
  const reason = point[0] === "sentBack" ? [...(data.log || [])].reverse().find((one) => one.verdict === "CHANGES" || /changes|sent back/i.test(one.text || ""))?.text : "";
  return <section><h3>Life of the story <span>{points.length} points</span></h3><div class="story-life" data-life>{points.map(([key, at], n) => <button type="button" data-life-point={key} data-tone={LIFE[key][1]} aria-pressed={point[0] === key} key={key} title={`${LIFE[key][0]}, ${time(at)}`} onClick={() => setSelected(key)}><i>{n + 1}</i><b>{LIFE[key][0]}</b><small>{time(at)}</small></button>)}</div><p class="hint" aria-live="polite">{LIFE[point[0]][0]}, {time(point[1])}{reason ? `. Why: ${reason}` : ""}</p></section>;
}
export function Contents({ row, data, checks, off, send }) {
  return <>
    {(data.doneWhen || []).length > 0 && <section data-done-when><h3>Done when <span>{data.doneWhen.length}</span></h3><div class="story-box">{data.doneWhen.map((line, n) => <p key={n}>{line}</p>)}</div></section>}
    {(data.steps || []).length > 0 && <Fold name={`story:${row.id}:steps`} open summary={<h3>Steps <span>{data.steps.filter((step) => step.done).length} of {data.steps.length}</span></h3>}>
      <div class="story-box">{data.steps.map((step) => <div data-step={step.n ?? step.id} key={step.n ?? step.id} class="story-step"><Button control="step-tick" off={off} onClick={() => send(`steps/${step.n ?? step.id}`, { done: !step.done })}>{step.done ? "✓" : "□"}</Button><span>{step.text}{step.answer && <small>{step.answer}</small>}</span></div>)}</div>
    </Fold>}
    {checks.length > 0 && <Fold name={`story:${row.id}:checks`} summary={<h3>Last check <span>{checks[0].running ? "running" : checks[0].lanes.some((lane) => lane.status === "red") ? "failed" : "passed"}</span></h3>}><div class="story-box">{checks[0].lanes.map((lane) => <p key={lane.name}>{lane.name} · {lane.status}{lane.line ? `: ${lane.line}` : ""}</p>)}<a class="lk" href={`/runs/${encodeURIComponent(checks[0].id)}`}>Open the check</a></div></Fold>}
    <section data-win-notes><h3>Notes</h3>{data.note ? <div class="story-box"><p>{data.note.text}</p><small>{data.note.by} · {time(data.note.at)}</small></div> : <p class="hint">No notes yet</p>}</section>
    <Fold name={`story:${row.id}:history`} summary={<h3>History <span>{(data.log || []).length}</span></h3>}><div class="story-history" data-win-history>{[...(data.log || [])].reverse().map((entry, n) => <div key={n}><span>{entry.text || entry.type || entry.kind}</span><time>{time(entry.at)}</time></div>)}</div></Fold>
  </>;
}
