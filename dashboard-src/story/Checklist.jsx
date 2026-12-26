// "Where it stands", the story's task lines (value 6, #1186; #1356): a label and one sentence a step, in its own order until lines
// fold, then open first. A line ticked here keeps its place with Undo until the window closes.
import { keyOf } from "../shared/write.js";
import { CutList } from "../shared/Foot.jsx";
import { Group } from "./Group.jsx";
import { TimeTook } from "./TimeTook.jsx";

const OPEN = 6, DONE = 3;
const PART = /^Part [^\s:]+:\s*/;

function Line({ line, state, off, send, justTicked, onTick }) {
  const moved = line.movedTo !== undefined, work = !line.done && line.agent, asks = Boolean(line.asks);
  const tick = (box, done) => send(`steps/${line.id}`, { done }).then(() => onTick(line.id, done)).catch(() => { if (box) box.checked = line.done; });
  const label = !moved && (line.part ? `Part ${line.part}, ${state}` : state[0].toUpperCase() + state.slice(1));
  // the head shows one question and holds its answer field; a browser that can only look has none
  const said = moved ? line.text : asks && !line.top ? line.asks : line.text.replace(PART, "");
  const under = [line.from !== undefined && `from ${line.fromTitle ? `${line.fromTitle} (#${line.from})` : `#${line.from}`}`,
    line.done && !moved && !line.commit && line.doneBy === "you" && (justTicked ? "ticked by you, just now" : "ticked by you")].filter(Boolean);
  return <div class="story-line" data-step={line.id} data-done={line.done && !moved ? "" : undefined} data-work={work ? "" : undefined} data-asks={asks ? "" : undefined}>
    {moved ? <i class="story-mark" aria-hidden="true">→</i> : asks ? <span class="x-m you" aria-hidden="true">!</span> : work ? <span class="x-m work" aria-hidden="true" />
      : <input type="checkbox" data-control={keyOf() ? "step-tick" : undefined} aria-label={line.text} checked={line.done} disabled={off} onChange={(event) => tick(event.currentTarget, event.currentTarget.checked)} />}
    {label && <b class="story-label">{label}</b>}
    <span class="story-line-text">{said}{asks && <span class="story-ask">{line.top && keyOf() ? "Answer at the top." : "Answer in the chat."}</span>}{under.map((one) => <small key={one}>{one}</small>)}</span>
    {moved ? <small>moved to {line.movedTitle ? `${line.movedTitle} (#${line.movedTo})` : `#${line.movedTo}`}</small>
      : line.commit && (line.commitUrl ? <a class="story-commit" href={line.commitUrl} target="_blank" rel="noopener">{line.commit.slice(0, 7)}</a> : <code class="story-commit">{line.commit.slice(0, 7)}</code>)}
    {justTicked && line.done && <button type="button" class="btn" data-small data-undo disabled={off} onClick={() => tick(null, false)}>Undo</button>}
  </div>;
}

export function Checklist({ row, record, data, off, send, ticked, setTicked }) {
  // a step whose story already stands under "From other stories" is not said twice
  const lines = (data.lines || []).filter((one) => !(data.others || []).some((other) => other.id === one.from));
  const onTick = (id, done) => setTicked((was) => (done ? [...was, id] : was.filter((one) => one !== id)));
  const stands = data.explain?.stands;
  const time = data.time && <TimeTook time={data.time} />;
  if (!lines.length) return stands || time ? <section class="story-card" data-checklist><Group title="Where it stands" />{stands && <p class="story-quiet">{stands}</p>}{time}</section> : null;
  const questions = new Set((data.steps || []).filter((step) => step.type === "question").map((step) => step.id));
  const moved = lines.filter((one) => one.movedTo !== undefined), kept = lines.filter((one) => one.movedTo === undefined);
  const counted = kept.filter((one) => !questions.has(one.id));
  const open = kept.filter((one) => !one.done || ticked.includes(one.id)), done = kept.filter((one) => one.done && !ticked.includes(one.id));
  const folds = open.length > OPEN || done.length > DONE;
  const next = kept.find((one) => !one.done && !one.asks && !one.agent);
  const stateOf = (line) => (line.done ? "done" : line.asks ? "your call" : line.agent ? "now" : line === next ? "next" : "later");
  const draw = (line) => <Line key={line.id} line={line} state={stateOf(line)} off={off} send={send} justTicked={ticked.includes(line.id)} onTick={onTick} />;
  const merging = record.stage === "merge" && record.open;
  return <section class="story-card" data-checklist>
    <Group title="Where it stands" count={`${counted.filter((one) => one.done).length} of ${counted.length} done${merging ? `, the merge waits for ${record.open}` : ""}`} />
    {" "}{folds ? <><CutList all free rows={OPEN} count={open.length}>{open.map(draw)}</CutList><CutList all free rows={DONE} count={done.length}>{done.map(draw)}</CutList>{moved.map(draw)}</> : lines.map(draw)}{time}
  </section>;
}
