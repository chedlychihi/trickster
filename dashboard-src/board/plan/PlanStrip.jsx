// Part B (#974): only the row arrives with the Board. Each open reads its own body; a late reply cannot replace a newer open.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Strip } from "../../shared/Strip.jsx";
import { keepFold } from "../../shared/keep.js";
import { Bar } from "../../shared/Bar.jsx";
import { Icon } from "../../shared/Icon.jsx";
import { Head } from "../../shared/Head.jsx";
import { Label } from "../../shared/Label.jsx";
import { plural } from "../../shared/words.js";
import { PlanSteps, StoryNumber } from "./PlanSteps.jsx";
import { PlanTracks } from "./PlanTracks.jsx";
import { PlanNow } from "./PlanNow.jsx";
import { DetoursTile, DoneTile, DriftTile, NeedsTile } from "./PlanTiles.jsx";
import { AllReports, DocList, DocWindow, Latest, useDocs } from "./Docs.jsx";
import { planDate, segmentsOf } from "./plan.js";

export function PlanStrip({ plan, now = [], clock, waits, drift = [], onOpen }) {
  const fold = useRef(null), request = useRef(0), wasOpen = useRef(false);
  const [body, setBody] = useState(null), [status, setStatus] = useState("");
  const [doc, setDoc] = useState(null), [list, setList] = useState(null); // list: { track } of the open full list
  const docs = useDocs(status ? "/api/reports" : null);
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
      onOpen(details.open);
      if (details.open && !empty) load(); else { ++request.current; setBody(null); setStatus(""); }
    };
    details.addEventListener("toggle", toggle);
    keepFold(details); toggle();
    return () => { ++request.current; wasOpen.current = false; onOpen(false); details.removeEventListener("toggle", toggle); };
  }, [empty, shut]);
  // An open panel follows its row: a changed row means a stale body. The old one stays drawn until the new one is here.
  const row = JSON.stringify(plan), seen = useRef(row);
  useLayoutEffect(() => {
    if (seen.current === row) return;
    seen.current = row;
    if (wasOpen.current && !empty) load(true);
  }, [row]);
  if (shut) return <Strip name="Plan" plain lead="No plan chosen yet" />;
  const gaps = drift.length > 0 && <span class="plan-gaps" data-gaps><Label tone="red">{plural(drift.length, "gap")}</Label></span>;
  const left = plan?.all - plan?.done, started = planDate(plan?.startedAt);
  return <details class="fold" data-fold="strip-plan" data-strip="plan" ref={fold}>
    <summary>
      <span class="chev"><Icon name="right" size={14} /></span><b>Plan</b>
      {plan?.all ? <>
      <Bar segments={segmentsOf(plan.done, plan.all, left > 0)} label={`Plan: ${plan.done} of ${plan.all} steps done`} />
      <span class="said"><b>{plan.done} of {plan.all} steps done</b>{started && <span data-plan-started title={started.exact}>started {started.relative}</span>}{gaps}</span>
      {plan.next ? <span class="plan-next" data-plan-next>Next: <b>{plan.next.short}</b> <StoryNumber id={plan.next.id} /></span> : <span class="when">{left > 0 ? `${left} left` : "All done"}</span>}
      </> : <><span class="lead">No plan chosen yet</span><span class="said">{now.length > 0 && <span>{now.length} in flight</span>}{gaps}</span></>}
    </summary>
    <div class="fold-body">
      {now.length > 0 && <PlanNow rows={now} clock={clock} />}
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
      {status !== "" && <AllReports docs={docs} open={setDoc} showAll={() => showAll()} />}
      {list && <DocList track={list.track} open={setDoc} onClose={() => setList(null)} />}
      {doc && <DocWindow key={`${doc.dir}/${doc.name}`} doc={doc} onClose={() => setDoc(null)} />}
    </div>
  </details>;
}
