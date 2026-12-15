import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Window } from "../shared/Window.jsx";
import { Label } from "../shared/Label.jsx";
import { Icon, Glyph } from "../shared/Icon.jsx";
import { Button } from "../shared/Button.jsx";
import { keyOf, LOOK, write } from "../shared/write.js";
import { useQueue } from "../board/queue.js";
import { STAGE_WORDS, titleOf } from "../board/words.js";
import { Stage } from "./Stage.jsx";
import { Actions } from "./Actions.jsx";
import { Contents, Life, History } from "./Contents.jsx";
import { Runs } from "./Runs.jsx";

export function Story({ id, state, store, queue, onClose }) {
  const [data, setData] = useState(null), [error, setError] = useState("");
  const [action, setAction] = useState("");
  const [dirty, setDirty] = useState(false), [draftHint, setDraftHint] = useState("");
  const chooseAction = (next) => { if (!dirty) { setAction(next); setDraftHint(""); } };
  const closeForm = () => { setDirty(false); setAction(""); setDraftHint(""); };
  const close = () => { if (dirty) setDraftHint("Save or cancel your changes before closing the story."); else onClose(); };
  const active = useRef(true), request = useRef(0);
  const row = state.rows[id], off = Boolean(state.age) || !keyOf();
  useQueue(queue);
  const load = async () => {
    const n = ++request.current;
    try {
      const res = await fetch(`/api/state/story/${id}`), body = await res.json();
      if (!res.ok) throw new Error(body.error || "The story could not be read.");
      if (active.current && n === request.current) { setData(body); setError(""); }
    } catch (reason) { if (active.current && n === request.current) setError(reason.message); }
  };
  useLayoutEffect(() => { active.current = true; load(); return () => { active.current = false; }; }, [id, row?.updatedAt, state.seq, state.meta]);
  const send = async (verb, fields) => {
    if (off) return;
    try { await write(`/api/stories/${id}/${verb}`, { ...fields, expect: row.updatedAt }); await store.reload(); await load(); setError(""); }
    catch (reason) { setError(reason.message); throw reason; }
  };
  const placed = state.meta.placed?.[id], stage = placed && placed[0] === row?.stage ? placed[1] || row?.stage : row?.stage;
  const entry = queue.get(id), answer = (state.meta.status?.needsList || []).some((one) => one.id === id && ["question", "blocker", "round cap", "look", "merge", "proposal"].includes(one.kind));
  const checks = (state.meta.checks || []).filter((run) => run.story === id || (row?.link?.branch && run.branch === row.link.branch));
  const short = titleOf(row), title = data?.title || row?.title;
  const agent = state.meta.agents?.find((one) => one.story === id)?.role || row?.agent;
  return <Window story label={`Story #${id}`} onClose={close}><article data-story-window={id}>
    <header class="story-head"><span class="pill" style={{ "--c": `var(--stage-${stage}, var(--accent))` }}><Glyph stage={stage || "todo"} />#{id}</span>{row?.tag && <Label>{row.tag}</Label>}{stage && <Label>{STAGE_WORDS[stage] || state.meta.columns?.find((one) => one.id === stage)?.label || stage}</Label>}{agent && <Label tone="blue"><Icon name="agent" size={12} />{agent}</Label>}{row?.kind && <Label><Icon name={{ feature: "spark", fix: "wrench", docs: "file" }[row.kind] || "dots"} size={12} />{row.kind}</Label>}{row?.route?.path === "risky" && <Label tone="red"><Icon name="risk" size={12} />risky</Label>}{row && data && row.stage !== "done" && <Button control="edit" off={off} onClick={() => chooseAction("edit")} />}<Button control="close" label="Close story" onClick={close}>✕</Button></header>
    <div class="story-body">
      {error && <p class="err" role="alert">{error} <button type="button" class="btn" onClick={load}>Try again</button></p>}
      {!data && !error && <p role="status">Reading the story…</p>}
      {row && data && <>
        <section><h2 data-win-title={short === title ? "" : undefined}>{short}</h2>{short !== title && <p class="story-short" data-win-title>{title}</p>}<p class="story-details">{data.details}</p></section>
        <Life life={data.life} data={data} />
        {(off || state.age) && <p class="why" data-why>{state.age ? "Answers wait until the connection is back" : LOOK}</p>}
        {entry && !answer && <div class={entry.state === "failed" ? "err" : "story-box"} role="status">{entry.state === "failed" ? entry.reason : entry.said}{entry.state === "held" && <button type="button" class="lk" data-undo onClick={() => queue.undo(id)}>Undo</button>}</div>}
        <Stage row={row} stage={stage} data={data} state={state} queue={queue} off={off} reload={load} />
        <Contents row={row} data={data} checks={checks} off={off} send={send} />
        <Runs rows={data.runs} />
        <History id={id} log={data.log} />
      </>}
    </div>
    {row && data && row.stage !== "done" && <Actions row={row} data={data} queue={queue} off={off} send={send} open={action} setOpen={chooseAction} closeForm={closeForm} onDirty={setDirty} draftHint={draftHint} />}
  </article></Window>;
}
