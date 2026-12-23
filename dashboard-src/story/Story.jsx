import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { stageOfRow } from "../board/data.js";
import { Window } from "../shared/Window.jsx";
import { Label } from "../shared/Label.jsx";
import { Icon, Glyph } from "../shared/Icon.jsx";
import { Button } from "../shared/Button.jsx";
import { keyOf, LOOK, write } from "../shared/write.js";
import { useQueue } from "../shared/queue.js";
import { STAGE_WORDS, titleOf } from "../shared/words.js";
import { Stage } from "./Stage.jsx";
import { NowCard } from "./Now.jsx";
import { WAITS } from "../shared/pipeline.js";
import { Head } from "../shared/Head.jsx";
import { Docs, docRows } from "./Docs.jsx";
import { NeedRow } from "../board/needs/NeedRow.jsx";
import { Tabs } from "../shared/Tabs.jsx";
import { Actions } from "./Actions.jsx";
import { Contents, Life, History, WhatChanged } from "./Contents.jsx";
import { Runs } from "./Runs.jsx";

export function Story({ id, state, store, queue, onClose }) {
  const [data, setData] = useState(null), [error, setError] = useState("");
  const [action, setAction] = useState("");
  const [tab, setTab] = useState("story");
  const [dirty, setDirty] = useState(false), [draftHint, setDraftHint] = useState("");
  const chooseAction = (next) => { if (!dirty) { setAction(next); setDraftHint(""); } };
  const closeForm = () => { setDirty(false); setAction(""); setDraftHint(""); };
  const close = () => { if (dirty) setDraftHint("Save or cancel your changes before closing the story."); else onClose(); };
  const active = useRef(true), request = useRef(0);
  const row = state.rows[id] || data?.row, off = Boolean(state.age) || !keyOf(); // a finished story's row comes with its read
  useQueue(queue);
  const load = async () => {
    const n = ++request.current;
    try {
      const res = await fetch(`/api/state/story/${id}`), body = await res.json();
      if (!res.ok) throw new Error(body.error || "The story could not be read.");
      if (active.current && n === request.current) { setData(body); setError(""); }
    } catch (reason) { if (active.current && n === request.current) setError(reason.message); }
  };
  useLayoutEffect(() => { setTab("story"); }, [id]);
  useLayoutEffect(() => { active.current = true; load(); return () => { active.current = false; }; }, [id, state.rows[id]?.updatedAt, state.seq, state.meta]);
  const send = async (verb, fields) => {
    if (off) return;
    try { await write(`/api/stories/${id}/${verb}`, { ...fields, expect: row.updatedAt }); await store.reload(); await load(); setError(""); }
    catch (reason) { setError(reason.message); throw reason; }
  };
  const stage = !row || row.stage === "hold" ? row?.stage : stageOfRow(state.meta, row) || row.stage;
  const entry = queue.get(id), need = (state.meta.status?.needsList || []).find((one) => one.id === id && WAITS.includes(one.kind)), answer = Boolean(need);
  const checks = (state.meta.checks || []).filter((run) => run.story === id || (row?.link?.branch && run.branch === row.link.branch));
  const short = titleOf(row), title = data?.title || row?.title;
  const agent = state.meta.agents?.find((one) => one.story === id)?.role || row?.agent;
  const word = row?.hold ? "On hold" : STAGE_WORDS[stage] || state.meta.columns?.find((one) => one.id === stage)?.label || stage;
  const history = (data?.log?.length || 0) + (data?.facts?.length || 0);
  const count = (name, n) => <>{name} <Label tone={n ? undefined : "muted"}>{n}</Label></>;
  const tabs = [{ id: "story", label: "Story" }, { id: "docs", label: count("Documents", docRows(data?.docs)) }, { id: "runs", label: count("Runs", data?.runs?.length || 0) }, { id: "history", label: count("History", history) }];
  return <Window story label={`Story #${id}`} onClose={close}><article data-story-window={id}>
    <div class="story-pinned" data-pinned>
    <header class="story-head"><span class="pill" style={{ "--c": `var(--stage-${stage}, var(--accent))` }}><Glyph stage={stage || "todo"} />#{id}</span><h2 data-title data-win-title title={title}>{short}</h2>{row?.tag && <Label>{row.tag}</Label>}{stage && <Label>{STAGE_WORDS[stage] || state.meta.columns?.find((one) => one.id === stage)?.label || stage}</Label>}{agent && <Label tone="blue"><Icon name="agent" size={12} />{agent}</Label>}{row?.kind && <Label><Icon name={{ feature: "spark", fix: "wrench", docs: "file" }[row.kind] || "dots"} size={12} />{row.kind}</Label>}{row?.route?.path === "risky" && <Label tone="red"><Icon name="risk" size={12} />risky</Label>}{row && data && row.stage !== "done" && <Button control="edit" off={off} onClick={() => chooseAction("edit")} />}<Button control="close" label="Close story" onClick={close}>✕</Button></header>
      {row && data && <NowCard row={row} stage={stage} word={word} data={data} state={state} needs={answer || Boolean(row.needs)} />}
      {row && data && answer && <section class="story-card story-answer" data-needs-card><Head icon="alert" boxed="amber" title="Needs you" action={<b class="story-need-count">1</b>}><span class="story-need-kind">{need.kind}{agent && ["question", "blocker"].includes(need.kind) ? ` from the ${agent}` : ""}</span></Head><NeedRow item={{ need, row }} entry={entry} queue={queue} off={off} window /></section>}
      {entry && !answer && <div class={entry.state === "failed" ? "err story-queued" : "story-box story-queued"} role="status">{entry.state === "failed" ? entry.reason : entry.said}{entry.state === "held" && <button type="button" class="lk" data-undo onClick={() => queue.undo(id)}>Undo</button>}</div>}
      {(off || state.age) && <p class="why" data-why>{state.age ? "Answers wait until the connection is back" : LOOK}</p>}
      {row && data && <Tabs label="Story parts" tabs={tabs} value={tab} onChange={setTab} />}
    </div>
    <div class="story-body" role="tabpanel" key={tab}>
      {error && <p class="err" role="alert">{error} <button type="button" class="btn" onClick={load}>Try again</button></p>}
      {!data && !error && <p role="status">Reading the story…</p>}
      {row && data && tab === "story" && <>
        {row.stage === "done" && <WhatChanged row={row} data={data} />}
        <div class="story-panel">
          {data.textMissing && <p class="hint" data-text-missing>{data.textMissing}</p>}
          {data.details && <section class="story-card"><Head title="Details" /><p class="story-details">{data.details}</p></section>}
          <Life life={data.life} data={data} />
          <Stage row={row} stage={stage} data={data} state={state} reload={load} />
          <Contents row={row} data={data} checks={checks} off={off} send={send} />
        </div>
      </>}
      {row && data && tab === "docs" && <Docs id={id} docs={data.docs} />}
      {row && data && tab === "runs" && (data.runs?.length ? <Runs rows={data.runs} /> : <p class="hint" data-empty>No runs yet</p>)}
      {row && data && tab === "history" && <History log={data.log} facts={data.facts} />}
    </div>
    {row && data && row.stage !== "done" && <Actions row={row} data={data} queue={queue} off={off} send={send} open={action} setOpen={chooseAction} closeForm={closeForm} onSaved={() => setTab("story")} onDirty={setDirty} draftHint={draftHint} />}
  </article></Window>;
}
