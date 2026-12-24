// The Plan section (docs/specs/board-look.md, "Order" and "What each list holds"): Needs you beside Drift, Now, Done beside Detours,
// Next beside Tracks. Only the goal, Done, Detours and the tracks' stories wait for GET /api/plan.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { keepFold } from "../../shared/keep.js";
import { Glyph, Icon } from "../../shared/Icon.jsx";
import { HeadSign, Section } from "../Section.jsx";
import { Splitter } from "../Splitter.jsx";
import { useRows, useSize, shownOf } from "../sizes.js";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { titleOf } from "../../shared/title.js";
import { plural, stageWord } from "../../shared/words.js";
import { PlanNow, since } from "./PlanNow.jsx";
import { PlanNext } from "./PlanNext.jsx";
import { PlanTracks } from "./PlanTracks.jsx";
import { DetourList, DoneList, DriftList, NeedsList } from "./PlanTiles.jsx";
import { nextRows, planDate, stagesOf } from "./plan.js";

const SHARES = [["done", "green"], ["waiting", "you"], ["working", "work"], ["toStart", "todo"]];
const unit = (grip) => (grip.parentElement?.offsetWidth || 100) / 100; // px for one percent of the pair

/** Two halves with the line that drags between them; `half` is the left one's share */
function Pair({ half, children: [left, right] }) {
  return <div class="p-pair" style={{ "--left": `${half.value}fr`, "--right": `${100 - half.value}fr` }}>
    {left}<Splitter vertical size={half} step={2} unit={unit} label="Width of the two halves" />{right}
  </div>;
}

export function PlanStrip({ meta, rows: byId, now = [], clock, items, queue, open: waiting, drift = [], onDone }) {
  const plan = meta.plan;
  const fold = useRef(null), request = useRef(0), wasOpen = useRef(false);
  const [body, setBody] = useState(null), [status, setStatus] = useState("");
  const load = async (quiet) => {
    const n = ++request.current;
    if (!quiet) { setBody(null); setStatus("loading"); }
    try {
      const answer = await fetch("/api/plan");
      if (!answer.ok) throw new Error("Plan read failed");
      const data = await answer.json();
      if (n === request.current && fold.current?.open) { setBody(data); setStatus("ready"); }
    } catch {
      if (n === request.current && fold.current?.open) setStatus("failed");
    }
  };
  useLayoutEffect(() => {
    const details = fold.current;
    const toggle = () => {
      if (details.open === wasOpen.current) return;
      wasOpen.current = details.open;
      if (details.open) load(); else { ++request.current; setBody(null); setStatus(""); }
    };
    details.addEventListener("toggle", toggle);
    keepFold(details); toggle();
    return () => { ++request.current; wasOpen.current = false; details.removeEventListener("toggle", toggle); };
  }, []);
  // An open panel follows its row: a changed row means a stale body. The old one stays drawn until the new one is here.
  const row = JSON.stringify(plan), seen = useRef(row);
  useLayoutEffect(() => {
    if (seen.current === row) return;
    seen.current = row;
    if (wasOpen.current) load(true);
  }, [row]);

  const next = nextRows(meta, Object.values(byId), now);
  const tracks = body?.tracks || plan?.tracks || [];
  const size = useRows("plan", Math.max(next.length, tracks.length), 8);
  const half = useSize("half", 50, 30, 70);
  const line = Boolean(plan?.startedAt), started = planDate(plan?.startedAt);
  const gaps = drift.length > 0 && <span class="plan-gaps" data-gaps>, {drift.length} drift</span>;
  const answer = line
    ? <><button type="button" class="plan-done" onClick={(event) => { event.preventDefault(); onDone(); }}>{plan.done} of {plan.all} stories done</button>{gaps}</>
    : <>{plural(next.length, "story", "stories")} to do, no line set{gaps}</>;
  const bar = line && plan.all > 0 && <span class="h-share" role="img" aria-label={`Plan: ${plan.done} of ${plan.all} stories done`}>
    {SHARES.map(([name, tone]) => plan.shares?.[name] > 0 && <i key={name} data-tone={tone} style={{ flex: plan.shares[name] }} />)}</span>;
  const first = next[0]?.row;
  // the story at work that started first, else the next one in the plan
  const [busy] = now.filter((one) => one.run).sort((a, b) => String(a.run.since).localeCompare(String(b.run.since)));
  const head = (story, stage, facts, mark) => <span {...mark} class="plan-next"><StoryLine line={false} id={story.id} title={titleOf(story)} full={story.title}
    lead={<HeadSign><Glyph stage={stage} /></HeadSign>} facts={[`#${story.id}`, ...facts]} /></span>;
  const lead = busy ? head(busy.row, busy.stage, [stagesOf(meta).find((one) => one.id === busy.stage)?.label || stageWord({ id: busy.stage }), `for ${since(busy.run.since, clock)}`], { "data-plan-at-work": true })
    : first && head(first, "todo", ["next in the plan"], { "data-plan-next": true });
  const goal = line && body?.goal && <span class="sline" data-plan-goal><HeadSign><Icon name="target" size={18} /></HeadSign><span class="b"><span title={body.goal.text || body.goal.title}>{body.goal.text || body.goal.title}</span><span>Goal</span></span></span>;
  const none = next.length ? "" : `All started${line && plan.below > 0 ? `, ${plan.below} below the line` : ""}`;
  const nextList = <PlanNext rows={next} size={shownOf(next.length, size.value)} empty={none} />;
  const trackList = <PlanTracks tracks={tracks} meta={meta} size={shownOf(next.length, size.value)} wide={!next.length} />;

  return <Section name="plan" title="Plan" strip foldRef={fold} answer={answer} bar={bar} size={size} sizeSay={`${shownOf(next.length, size.value)} of ${next.length} rows`}
    caption={started && <span data-plan-started title={started.exact}>started {started.relative}</span>} lead={{ closed: lead, open: goal }}>
    <div class="fold-body">
      <Pair half={half}>
        <NeedsList items={items} open={waiting} queue={queue} />
        <DriftList gaps={drift} />
      </Pair>
      <PlanNow rows={now} quietMinutes={meta.quietMinutes} stages={stagesOf(meta)} owner={meta.owner} clock={clock} />
      {status === "failed" && <p class="plan-error" role="alert">Could not load the plan · <button type="button" class="lk" data-retry onClick={() => load()}>Try again</button></p>}
      {status === "loading" && <div class="plan-skeleton" data-plan-skeleton role="status" aria-label="Loading the plan"><i /><i /><i /></div>}
      {Array.isArray(body?.done) && <Pair half={half}>
        <DoneList rows={body.done} total={body.done.length} clock={clock} />
        <DetourList rows={body.detours} />
      </Pair>}
      {next.length ? <Pair half={half}>{nextList}{trackList}</Pair> : <div class="p-wide">{nextList}{trackList}</div>}
    </div>
  </Section>;
}
