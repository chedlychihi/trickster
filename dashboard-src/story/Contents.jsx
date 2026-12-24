import { Fold } from "../shared/Fold.jsx";
import { time } from "./Runs.jsx";
import { Head } from "../shared/Head.jsx";
import { keyOf } from "../shared/write.js";

export function Contents({ row, data, off, send }) {
  const criteria = (data.doneWhen || []).map((text, index) => {
    const steps = (data.steps || []).filter((step) => step.type === "task" && step.serves === index + 1 && (!step.resolution || step.resolution.kind === "done"));
    return { text, done: (row.stage === "done" && data.resolution?.kind === "done") || (steps.length > 0 && steps.every((step) => step.done)) };
  });
  return <>
    {criteria.length > 0 && <section class="story-card" data-done-when><Head icon="target" title="Done when" count={`${criteria.filter((one) => one.done).length} of ${criteria.length}`} /><div class="story-box">{criteria.map((one, n) => <label class="story-criterion" key={n}><input type="checkbox" checked={one.done} disabled aria-label={one.text} title="Finish the steps for this line." /><span>{one.text}</span></label>)}</div></section>}
    {(data.steps || []).length > 0 && <Fold name={`story:${row.id}:steps`} open summary={<Head icon="list" title="Steps" count={`${data.steps.filter((step) => step.done).length} of ${data.steps.length}`} />}>
      <div class="story-box">{data.steps.map((step) => <label data-step={step.id} key={step.id} class="story-step"><input type="checkbox" data-control={keyOf() ? "step-tick" : undefined} aria-label={step.text} checked={step.done} disabled={off} onChange={(event) => { const box = event.currentTarget; send(`steps/${step.id}`, { done: box.checked }).catch(() => { box.checked = step.done; }); }} /><span>{step.text}{step.answer && <small>{step.answer}</small>}</span></label>)}</div>
    </Fold>}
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
