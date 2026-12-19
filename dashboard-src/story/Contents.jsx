import { useState } from "preact/hooks";
import { Fold } from "../shared/Fold.jsx";
import { time } from "./Runs.jsx";
import { kindOf } from "../shared/kinds";
import { Head } from "./Head.jsx";
import { Label } from "../shared/Label.jsx";
import { Icon } from "../shared/Icon.jsx";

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
  return <section class="story-card"><Head icon="clock" title="Life of the story" count={`${points.length} point${points.length === 1 ? "" : "s"}`} />
    <div class="story-life" data-life>{points.map(([key, at], n) => <button type="button" data-life-point={key} data-tone={kindOf("chip", "tones", LIFE[key][1])} data-current={n === points.length - 1 ? "" : undefined} aria-pressed={point[0] === key} key={key} title={`${LIFE[key][0]}, ${time(at)}`} onClick={() => setSelected(key)}>
      <i><svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={LIFE[key][2]} /></svg></i><b>{LIFE[key][0]}</b><small>{time(at)}</small>
    </button>)}</div>
    <p class="hint story-life-detail" aria-live="polite"><i class="dot" /><span><b>{point === points.at(-1) && point[0] !== "merged" ? `Now, ${LIFE[point[0]][0].toLowerCase()}` : LIFE[point[0]][0]}</b>, {time(point[1])}{reason ? `. Why: ${reason}` : ""}</span></p>
  </section>;
}
export function WhatChanged({ row, data }) {
  const pr = data.resolution?.kind === "done" ? data.resolution.pr || (data.life?.merged ? row.link?.pr : null) : null;
  return <section class="story-card story-changed" data-what-changed><Head icon="done" boxed="green" title="What changed" action={<b class="story-changed-count">1</b>} />
    <div class="story-change"><Icon name="done" size={16} />{pr && <b>PR #{pr}</b>}<span>{data.resolution?.reason || data.title || "The story is finished"}</span>{pr && <Label tone="green">Merged</Label>}</div>
  </section>;
}
export function Contents({ row, data, checks, off, send }) {
  const criteria = (data.doneWhen || []).map((text, index) => {
    const steps = (data.steps || []).filter((step) => step.type === "task" && step.serves === index + 1 && (!step.resolution || step.resolution.kind === "done"));
    return { text, done: (row.stage === "done" && data.resolution?.kind === "done") || (steps.length > 0 && steps.every((step) => step.done)) };
  });
  return <>
    {criteria.length > 0 && <section class="story-card" data-done-when><Head icon="target" title="Done when" count={`${criteria.filter((one) => one.done).length} of ${criteria.length}`} /><div class="story-box">{criteria.map((one, n) => <label class="story-criterion" key={n}><input type="checkbox" checked={one.done} disabled aria-label={one.text} title="Finish the steps for this line." /><span>{one.text}</span></label>)}</div></section>}
    {(data.steps || []).length > 0 && <Fold name={`story:${row.id}:steps`} open summary={<Head icon="list" title="Steps" count={`${data.steps.filter((step) => step.done).length} of ${data.steps.length}`} />}>
      <div class="story-box">{data.steps.map((step) => <label data-step={step.id} key={step.id} class="story-step"><input type="checkbox" data-control="step-tick" aria-label={step.text} checked={step.done} disabled={off} onChange={(event) => { const box = event.currentTarget; send(`steps/${step.id}`, { done: box.checked }).catch(() => { box.checked = step.done; }); }} /><span>{step.text}{step.answer && <small>{step.answer}</small>}</span></label>)}</div>
    </Fold>}
    {checks.length > 0 && <Fold name={`story:${row.id}:checks`} summary={<Head icon="check" title="Last check" count={checks[0].running ? "running" : checks[0].lanes.some((lane) => lane.status === "red") ? "failed" : "passed"} />}><div class="story-box">{checks[0].lanes.map((lane) => <p key={lane.name}>{lane.name} · {lane.status}{lane.line ? `: ${lane.line}` : ""}</p>)}<a class="lk" href={`/runs/${encodeURIComponent(checks[0].id)}`}>Open the check</a></div></Fold>}
    <section class="story-card" data-win-notes><Head title="Notes" />{data.note ? <div class="story-box"><p>{data.note.text}</p><small>{data.note.by} · {time(data.note.at)}</small></div> : <p class="hint">No notes yet</p>}</section>
  </>;
}
const FACT_WORDS = { "tests-written": "Tests written", built: "Built", approved: "Approved", pr: "PR opened", shipped: "Shipped", "look-asked": "Look asked", "look-ok": "Look OK", merged: "Merged", closed: "Closed", hold: "Put on hold", unhold: "Taken off hold", critiqued: "Spec read", "spec-agreed": "Spec agreed" };
export function History({ log = [], facts = [] }) {
  const rows = [...log.map((entry) => ({ at: entry.at, entry })), ...facts.map((fact) => ({ at: fact.at, fact }))].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  return <section class="story-card"><Head icon="clock" title="History" count={rows.length} />
    <div class="story-history" data-win-history>{rows.map(({ at, entry, fact }, n) => <div key={n} data-fact={fact?.kind}><span>{fact ? FACT_WORDS[fact.kind] || fact.kind : entry.text || entry.type || entry.kind}{fact?.by && <small>{fact.by}</small>}{entry?.subject && <small>{entry.subject}</small>}{entry?.evidence && <small>{entry.evidence}</small>}</span><time>{time(at)}</time></div>)}</div>
    {!rows.length && <p class="hint" data-empty>No history yet</p>}
  </section>;
}
