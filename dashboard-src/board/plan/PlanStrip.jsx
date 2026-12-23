// Part B (#974): only the row arrives with the Board. Each open reads its own body; a late reply cannot replace a newer open.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { keepFold } from "../../shared/keep.js";
import { Glyph } from "../../shared/Icon.jsx";
import { Head } from "../../shared/Head.jsx";
import { PlanSteps } from "./PlanSteps.jsx";
import { Section } from "../Section.jsx";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { PlanTracks } from "./PlanTracks.jsx";
import { PlanNow } from "./PlanNow.jsx";
import { Icon } from "../../shared/Icon.jsx";
import { DetoursTile, DoneTile, DriftTile, NeedsTile } from "./PlanTiles.jsx";
import { DocList, DocWindow, Latest, useDocs } from "./Docs.jsx";
import { planDate, stagesOf } from "./plan.js";

export function PlanStrip({ meta, now = [], clock, items, queue, open: waiting, drift = [] }) {
  const plan = meta.plan, waits = { items, open: waiting, queue };
  const fold = useRef(null), request = useRef(0), wasOpen = useRef(false);
  const [body, setBody] = useState(null), [status, setStatus] = useState("");
  const [doc, setDoc] = useState(null), [list, setList] = useState(null); // list: { track } of the open full list
  const docs = useDocs(status ? "/api/reports" : null); // the goal's latest hand-off and night report
  const showAll = (track) => setList({ track: track ?? null });
  const tracks = plan?.tracks || [], bare = !plan?.all && !tracks.length;
  const empty = bare && plan?.detoursTotal == null; // an open batch has its two tiles to read, columns or not
  const shut = empty && !now.length && !drift.length; // stories in flight or a gap open the row, plan or not; an empty plan reads no body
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
    if (!details) return;
    const toggle = () => {
      if (details.open === wasOpen.current) return;
      wasOpen.current = details.open;
      if (details.open && !empty) load(); else { ++request.current; setBody(null); setStatus(""); }
    };
    details.addEventListener("toggle", toggle);
    keepFold(details); toggle();
    return () => { ++request.current; wasOpen.current = false; details.removeEventListener("toggle", toggle); };
  }, [empty, shut]);
  // An open panel follows its row: a changed row means a stale body. The old one stays drawn until the new one is here.
  const row = JSON.stringify(plan), seen = useRef(row);
  useLayoutEffect(() => {
    if (seen.current === row) return;
    seen.current = row;
    if (wasOpen.current && !empty) load(true);
  }, [row]);
  const gaps = drift.length > 0 && <span class="plan-gaps" data-gaps>{drift.length} drift</span>;
  const started = planDate(plan?.startedAt), unit = plan?.startedAt ? "stories" : "steps";
  const answer = plan?.all
    ? <>{plan.done} of {plan.all} {unit} done{gaps && <>, {gaps}</>}</>
    : <>No plan chosen yet{now.length > 0 && `, ${now.length} in flight`}{gaps && <>, {gaps}</>}</>;
  const bar = plan?.all > 0 && <span class="h-share" role="img" aria-label={`Plan: ${plan.done} of ${plan.all} ${unit} done`}><i data-tone="green" style={{ width: `${Math.round(plan.done / plan.all * 100)}%` }} /></span>;
  const next = plan?.next && <span data-plan-next class="plan-next"><StoryLine line={false} id={plan.next.id ?? null} title={plan.next.short} lead={<span class="h-kind"><Glyph stage="todo" /></span>}
    facts={[plan.next.id != null && `#${plan.next.id}`, "next in the plan"]} /></span>;
  const goal = body?.goal && <span class="sline"><span class="h-kind"><Icon name="target" size={18} /></span><span class="b"><span title={body.goal.text || body.goal.title}>{body.goal.text || body.goal.title}</span><span>Goal</span></span></span>;
  return <Section name="plan" title="Plan" strip inert={shut} foldRef={fold} answer={answer} bar={bar}
    caption={started && <span data-plan-started title={started.exact}>started {started.relative}</span>} lead={{ closed: next, open: goal }}>
    <div class="fold-body">
      <PlanNow rows={now} stages={stagesOf(meta)} owner={meta.owner} clock={clock} />
      {status === "failed" && <p class="plan-error" role="alert">Could not load the plan · <button type="button" class="lk" data-retry onClick={() => load()}>Try again</button></p>}
      {!bare && <div class="plan-panel" data-goal={body?.goal ? "" : undefined}>
        {status === "loading" && <div class="plan-skeleton" data-plan-skeleton role="status" aria-label="Loading the plan"><i /><i /><i /><i /></div>}
        {body?.goal && <div class="plan-goal-column"><section data-plan-goal><Head icon="target" title="Goal" /><p title={body.goal.text || body.goal.title}>{body.goal.text || body.goal.title}</p></section><PlanSteps steps={body.steps || []}>{status && <Latest docs={docs} open={setDoc} />}</PlanSteps></div>}
        <PlanTracks tracks={body?.tracks || tracks} open={setDoc} showAll={showAll} />
      </div>}
      <div class="plan-tiles">
        <NeedsTile {...waits} />
        <DriftTile gaps={drift} />
        {body?.detours && <DetoursTile rows={body.detours} total={plan.detoursTotal ?? 0} />}
        {body?.done && plan.doneTotal != null && <DoneTile rows={body.done} total={plan.doneTotal} merged={plan.mergedTotal} clock={clock} />}
      </div>
      {list && <DocList track={list.track} open={setDoc} onClose={() => setList(null)} />}
      {doc && <DocWindow key={`${doc.dir}/${doc.name}`} doc={doc} onClose={() => setDoc(null)} />}
    </div>
  </Section>;
}
