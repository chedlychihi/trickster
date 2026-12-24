// One checklist, the story's task lines (value 6, #1186): in its own order until lines fold, then open first. A line ticked here keeps
// its place with Undo until the window closes.
import { useState } from "preact/hooks";
import { span } from "../shared/words.js";
import { keyOf } from "../shared/write.js";
import { Group } from "./Group.jsx";

const OPEN = 6, DONE = 3;

function Line({ line, off, send, justTicked, onTick }) {
  const moved = line.movedTo !== undefined, work = !line.done && line.agent;
  const tick = (box, done) => send(`steps/${line.id}`, { done }).then(() => onTick(line.id, done)).catch(() => { if (box) box.checked = line.done; });
  const under = [line.from !== undefined && `from ${line.fromTitle ? `${line.fromTitle} (#${line.from})` : `#${line.from}`}`,
    line.done && !moved && !line.commit && line.doneBy === "you" && (justTicked ? "ticked by you, just now" : "ticked by you")].filter(Boolean);
  return <div class="story-line" data-step={line.id} data-done={line.done && !moved ? "" : undefined} data-work={work ? "" : undefined}>
    {moved ? <i class="story-mark" aria-hidden="true">→</i> : work ? <span class="x-m work" aria-hidden="true" />
      : <input type="checkbox" data-control={keyOf() ? "step-tick" : undefined} aria-label={line.text} checked={line.done} disabled={off} onChange={(event) => tick(event.currentTarget, event.currentTarget.checked)} />}
    <span class="story-line-text">{line.text}{under.map((one) => <small key={one}>{one}</small>)}</span>
    {moved ? <small>moved to {line.movedTitle ? `${line.movedTitle} (#${line.movedTo})` : `#${line.movedTo}`}</small>
      : work ? <small><span class="story-role">{line.agent.role}</span>{line.agent.seconds != null && `, ${span(line.agent.seconds * 1000)}`}</small>
      : line.commit && (line.commitUrl ? <a class="story-commit" href={line.commitUrl} target="_blank" rel="noopener">{line.commit.slice(0, 7)}</a> : <code class="story-commit">{line.commit.slice(0, 7)}</code>)}
    {justTicked && line.done && <button type="button" class="btn" data-small data-undo disabled={off} onClick={() => tick(null, false)}>Undo</button>}
  </div>;
}

export function Checklist({ row, record, data, off, send, ticked, setTicked }) {
  const [moreOpen, setMoreOpen] = useState(false), [moreDone, setMoreDone] = useState(false);
  const lines = data.lines || [], finished = row.stage === "done";
  const onTick = (id, done) => setTicked(done ? [...ticked, id] : ticked.filter((one) => one !== id));
  if (!lines.length) return !finished && !data.docs?.spec && <section class="story-card" data-checklist><Group title="Checklist" /><p class="story-quiet">Comes with the spec.</p></section>;
  const moved = lines.filter((one) => one.movedTo !== undefined), kept = lines.filter((one) => one.movedTo === undefined);
  const open = kept.filter((one) => !one.done || ticked.includes(one.id)), done = kept.filter((one) => one.done && !ticked.includes(one.id));
  const folds = open.length > OPEN || done.length > DONE;
  const shown = folds ? [...(moreOpen ? open : open.slice(0, OPEN)), ...(moreDone ? done : done.slice(0, DONE)), ...moved] : lines;
  const draw = (line) => <Line key={line.id} line={line} off={off} send={send} justTicked={ticked.includes(line.id)} onTick={onTick} />;
  const merging = record.stage === "merge" && record.open;
  return <section class="story-card" data-checklist>
    <Group title="Checklist" count={`${kept.filter((one) => one.done).length} of ${kept.length} done${merging ? `, the merge waits for ${record.open}` : ""}`} />
    {" "}{(data.doneWhen || []).map((text, n) => <p class="story-goal" key={n}>{text}</p>)}
    {shown.map(draw)}
    {folds && open.length > OPEN && <button type="button" class="story-more" onClick={() => setMoreOpen(!moreOpen)}>{moreOpen ? "Show fewer" : `${open.length - OPEN} more open`}</button>}
    {folds && done.length > DONE && <button type="button" class="story-more" onClick={() => setMoreDone(!moreDone)}>{moreDone ? "Show fewer" : `${done.length - DONE} done`}</button>}
  </section>;
}
