import { useState } from "preact/hooks";
import { Fold } from "../shared/Fold.jsx";
import { time } from "./Runs.jsx";
import { kindOf } from "../shared/kinds";

const LIFE = {
  written: ["Written", "muted", "M4 16l1-4 8-8 3 3-8 8z"], agreed: ["Agreed", "accent", "M5 10.5l3.5 3.5 6.5-7"],
  tests: ["Tests", "violet", "M8 3h4M9 3v5l-4 7a1 1 0 0 0 1 1.5h8a1 1 0 0 0 1-1.5l-4-7V3"],
  built: ["Built", "blue", "M14.5 3.5a4 4 0 0 0-5 5L3.5 14.5l2 2 6-6a4 4 0 0 0 5-5l-2.5 2.5-2-2z"],
  sentBack: ["Sent back", "red", "M8 5L4 9l4 4M4 9h8a4 4 0 0 1 0 6h-2"], pr: ["Sent", "blue", "M4 10h12M11 5l5 5-5 5"],
  merged: ["Merged", "green", "M6 3v9a4 4 0 0 0 4 4h5M12.5 13.5L15.5 16l-3 2.5"],
};
export function Life({ life = {}, data }) {
  const points = Object.entries(life).filter(([key]) => LIFE[key]).sort((a, b) => Date.parse(a[1]) - Date.parse(b[1]));
  const [selected, setSelected] = useState(null);
  if (!points.length) return null;
  const point = points.find(([key]) => key === selected) || points.at(-1);
  const reason = point[0] === "sentBack" ? [...(data.log || [])].reverse().find((one) => one.verdict === "CHANGES" || /changes|sent back/i.test(one.text || ""))?.text : "";
  return <section><h3>Life of the story <span>{points.length} point{points.length === 1 ? "" : "s"}</span></h3>
    <div class="story-life" data-life>{points.map(([key, at], n) => <button type="button" data-life-point={key} data-tone={kindOf("chip", "tones", LIFE[key][1])} data-current={n === points.length - 1 ? "" : undefined} aria-pressed={point[0] === key} key={key} title={`${LIFE[key][0]}, ${time(at)}`} onClick={() => setSelected(key)}>
      <i><svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={LIFE[key][2]} /></svg></i><b>{LIFE[key][0]}</b><small>{time(at)}</small>
    </button>)}</div>
    <p class="hint story-life-detail" aria-live="polite"><i class="dot" /><span><b>{point === points.at(-1) && point[0] !== "merged" ? `Now, ${LIFE[point[0]][0].toLowerCase()}` : LIFE[point[0]][0]}</b>, {time(point[1])}{reason ? `. Why: ${reason}` : ""}</span></p>
  </section>;
}
export function Contents({ row, data, checks, off, send }) {
  const criteria = (data.doneWhen || []).map((text, index) => {
    const steps = (data.steps || []).filter((step) => step.type === "task" && step.serves === index + 1 && (!step.resolution || step.resolution.kind === "done"));
    return { text, done: (row.stage === "done" && data.resolution?.kind === "done") || (steps.length > 0 && steps.every((step) => step.done)) };
  });
  return <>
    {criteria.length > 0 && <section data-done-when><h3>Done when <span>{criteria.filter((one) => one.done).length} of {criteria.length}</span></h3><div class="story-box">{criteria.map((one, n) => <label class="story-criterion" key={n}><input type="checkbox" checked={one.done} disabled aria-label={one.text} title="Finish the steps for this line." /><span>{one.text}</span></label>)}</div></section>}
    {(data.steps || []).length > 0 && <Fold name={`story:${row.id}:steps`} open summary={<h3>Steps <span>{data.steps.filter((step) => step.done).length} of {data.steps.length}</span></h3>}>
      <div class="story-box">{data.steps.map((step) => <label data-step={step.id} key={step.id} class="story-step"><input type="checkbox" data-control="step-tick" aria-label={step.text} checked={step.done} disabled={off} onChange={(event) => { const box = event.currentTarget; send(`steps/${step.id}`, { done: box.checked }).catch(() => { box.checked = step.done; }); }} /><span>{step.text}{step.answer && <small>{step.answer}</small>}</span></label>)}</div>
    </Fold>}
    {checks.length > 0 && <Fold name={`story:${row.id}:checks`} summary={<h3>Last check <span>{checks[0].running ? "running" : checks[0].lanes.some((lane) => lane.status === "red") ? "failed" : "passed"}</span></h3>}><div class="story-box">{checks[0].lanes.map((lane) => <p key={lane.name}>{lane.name} · {lane.status}{lane.line ? `: ${lane.line}` : ""}</p>)}<a class="lk" href={`/runs/${encodeURIComponent(checks[0].id)}`}>Open the check</a></div></Fold>}
    <section data-win-notes><h3>Notes</h3>{data.note ? <div class="story-box"><p>{data.note.text}</p><small>{data.note.by} · {time(data.note.at)}</small></div> : <p class="hint">No notes yet</p>}</section>
  </>;
}
export const History = ({ id, log = [] }) => <Fold name={`story:${id}:history`} open summary={<h3>History <span>{log.length}</span></h3>}><div class="story-history" data-win-history>{[...log].reverse().map((entry, n) => <div key={n}><span>{entry.text || entry.type || entry.kind}{entry.subject && <small>{entry.subject}</small>}{entry.evidence && <small>{entry.evidence}</small>}</span><time>{time(entry.at)}</time></div>)}</div></Fold>;
