// The pinned Now card: the six pipeline steps, who has the story and since when, what you do and what comes next.
import { Head } from "./Head.jsx";
import { pipelineOf, holderOf } from "./pipeline.js";
import { time } from "./Runs.jsx";
import { nowLines } from "./Stage.jsx";
import { span } from "../board/words.js";

export function NowCard({ row, stage, word, data, state, needs }) {
  const key = row.hold ? "hold" : row.stage === "done" ? "done" : stage;
  const runs = data.runs || [], run = runs.find((one) => one.outcome === "running");
  const steps = pipelineOf(key, data.life || {}, needs, Boolean(run), runs, data.facts || []);
  const holder = holderOf(key, needs, runs);
  const last = Object.values(data.life || {}).map((at) => Date.parse(at)).filter(Number.isFinite);
  const since = run?.seconds != null ? span(run.seconds * 1000)
    : key === "done" ? time(data.life?.merged || data.resolution?.at)
      : last.length ? span((state.now || Date.now()) - Math.max(...last)) : "–";
  const [, next, you] = nowLines(row, stage, data);
  return <section class="story-card" data-win-now>
    <Head icon="clock" title="Now" count={word} />
    <div class="story-now story-now-labels"><div>{steps.map((step) => <span key={step.name}>{step.name}</span>)}</div><span>Who has it</span><span>Time</span></div>
    <div class="story-now"><div data-pipeline>{steps.map((step) => <i key={step.name} data-step={step.name} data-state={step.state} data-tone={step.tone} title={`${step.name}: ${step.at ? time(step.at) : "not recorded"}`} />)}</div>
      <span class="story-holder" data-holder data-tone={holder.tone}>{holder.word}</span><time>{since}</time></div>
    <div class="story-lines"><span>You</span><b>{key === "done" ? "Nothing to do" : you}</b><span>Next</span><span>{key === "done" ? "The story is finished" : next}</span></div>
  </section>;
}
