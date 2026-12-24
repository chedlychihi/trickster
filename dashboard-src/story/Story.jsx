import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { stageOfRow } from "../board/data.js";
import { Window } from "../shared/Window.jsx";
import { Label } from "../shared/Label.jsx";
import { Icon, Glyph } from "../shared/Icon.jsx";
import { Button } from "../shared/Button.jsx";
import { keyOf, LOOK, write } from "../shared/write.js";
import { useQueue } from "../shared/queue.js";
import { ago } from "../shared/words.js";
import { Stage } from "./Stage.jsx";
import { Wait, waitOf, endedWords } from "./Now.jsx";
import { Codex } from "./Codex.jsx";
import { Pictures } from "./Pictures.jsx";
import { Head } from "../shared/Head.jsx";
import { Docs, docRows } from "./Docs.jsx";
import { Tabs } from "../shared/Tabs.jsx";
import { Actions } from "./Actions.jsx";
import { Contents, History, WhatChanged } from "./Contents.jsx";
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
  // the stage the board's record names (without a hold); a finished story has no record
  const record = state.meta.views?.[id] || {}, held = Boolean(row?.hold) || row?.stage === "hold";
  const ended = row?.stage === "done" && !record.stage, stage = record.stage || (row && !held ? stageOfRow(state.meta, row) || row.stage : row?.stage);
  const entry = queue.get(id), look = !keyOf();
  const wait = row && data ? waitOf({ row, record, data, meta: state.meta, ended }) : null;
  const answering = ["question", "blocker", "round-cap", "look"].includes(wait?.kind);
  const tone = wait?.kind === "check" ? "bad" : wait?.need ? "you" : undefined;
  const checks = (state.meta.checks || []).filter((run) => run.story === id || (row?.link?.branch && run.branch === row.link.branch));
  const title = data?.title || row?.title, track = record.track?.name || data?.track;
  const history = (data?.log?.length || 0) + (data?.facts?.length || 0);
  const count = (name, n) => <>{name} <Label tone={n ? undefined : "muted"}>{n}</Label></>;
  const tabs = [{ id: "story", label: "Story" }, { id: "docs", label: count("Documents", docRows(data?.docs)) }, { id: "runs", label: count("Runs", data?.runs?.length || 0) }, { id: "history", label: count("History", history) }];
  return <Window story label={`Story #${id}`} onClose={close}><article data-story-window={id}>
    <div class="story-pinned" data-pinned>
    <header class="story-head">
      <span class="story-sign" style={{ "--c": `var(--stage-${ended ? "done" : stage}, var(--muted))` }}>{ended ? "✓" : <Glyph stage={stage || "todo"} />}</span>
      <div><h2 data-title data-win-title title={title}>{title}</h2>
        {row && <p class="story-sub"><span>#{id}</span><span class="story-track"><Icon name="flag" size={12} />{track || "No track"}</span>
          {row.link?.pr && !ended && <span>PR {row.link.pr}</span>}{row.route?.path === "risky" && <span>security</span>}
          {stage === "inbox" && <span> {row.addedAt ? `idea since ${ago(row.addedAt, state.now)}, sorted in chat.` : "idea, sorted in chat."}</span>}
          {ended && data && <span class="story-ended" data-win-wait="ended">{endedWords(data, row, state.now)}</span>}</p>}
      </div>
      <Button control="close" label="Close story" onClick={close}><Icon name="x" size={14} />Close</Button>
    </header>
      {row && !ended && <Stage stage={stage} state={state} id={id} held={held} tone={tone} />}
      {row && data && <Wait wait={wait} row={row} record={record} data={data} state={state} queue={queue} off={off} look={look} />}
      {entry && !answering && <div class={entry.state === "failed" ? "err story-queued" : "story-box story-queued"} role="status">{entry.state === "failed" ? entry.reason : entry.said}{entry.state === "held" && <button type="button" class="lk" data-undo onClick={() => queue.undo(id)}>Undo</button>}</div>}
      {state.age && <p class="why" data-why>Answers wait until the connection is back</p>}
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
          <Codex job={data.codex} id={row.id} reload={load} now={state.now} />
          <Pictures pictures={row.pictures} />
          <Contents row={row} data={data} checks={checks} off={off} send={send} />
        </div>
      </>}
      {row && data && tab === "docs" && <Docs id={id} docs={data.docs} />}
      {row && data && tab === "runs" && (data.runs?.length ? <Runs rows={data.runs} /> : <p class="hint" data-empty>No runs yet</p>)}
      {row && data && tab === "history" && <History log={data.log} facts={data.facts} />}
    </div>
    {row && data && row.stage !== "done" && (look ? <footer class="story-foot story-look" data-why>{LOOK}</footer>
      : <Actions row={row} data={data} queue={queue} off={off} send={send} open={action} setOpen={chooseAction} closeForm={closeForm} onSaved={() => setTab("story")} onDirty={setDirty} draftHint={draftHint} />)}
  </article></Window>;
}
