import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Button } from "../shared/Button.jsx";
import { kindOf } from "../shared/kinds";
import { Copy } from "../shared/Copy.jsx";
import { Head } from "../shared/Head.jsx";

const MOVES = [["inbox", "Inbox"], ["todo", "To do"], ["spec", "Spec"], ["tests", "Tests"], ["building", "Building"], ["hold", "On hold"]];
const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function base64(bytes) {
  const out = [];
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    out.push(BASE64[(n >>> 18) & 63], BASE64[(n >>> 12) & 63], i + 1 < bytes.length ? BASE64[(n >>> 6) & 63] : "=", i + 2 < bytes.length ? BASE64[n & 63] : "=");
  }
  return out.join("");
}
function Form({ kind, row, data, send, close, saved, off, onDirty, draftHint }) {
  const form = useRef(null), file = useRef(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  useLayoutEffect(() => {
    // Initialize once: a live story refresh must leave what is being typed alone.
    if (kind === "edit") {
      form.current.querySelector('[data-field="title"]').value = data.title;
      form.current.querySelector('[data-field="details"]').value = data.details || "";
      for (const [name, value] of Object.entries({ doneWhen: (data.doneWhen || []).join("\n"), kind: row.kind })) form.current.querySelector(`[data-field="${name}"]`).value = value;
    }
    form.current.querySelector("input,textarea")?.focus();
  }, []);
  const submit = async (event) => {
    event.preventDefault();
    if (busy || off) return;
    setBusy(true); setError("");
    const value = (name) => form.current.querySelector(`[data-field="${name}"]`).value;
    try {
      let verb = kind === "step" ? "steps" : kind === "picture" ? "pictures" : kind;
      let fields = kind === "edit" ? { fields: { title: value("title"), details: value("details"), doneWhen: value("doneWhen").split("\n").map((line) => line.trim()).filter(Boolean), kind: value("kind") } } : { text: kind === "picture" ? "" : value("text") };
      if (kind === "picture") {
        const chosen = file.current?.files?.[0];
        if (!chosen) throw new Error("Choose a picture first.");
        if (chosen.size > 10 * 1024 * 1024) throw new Error("A picture is at most 10 MB.");
        fields = { type: chosen.type, data: base64(new Uint8Array(await chosen.arrayBuffer())) };
      }
      await send(verb, fields); saved?.(); close();
    } catch (reason) { setError(reason.message); } finally { setBusy(false); }
  };
  return <form class="story-form" data-form={kind} ref={form} onSubmit={submit} onInput={() => onDirty(true)} onChange={() => onDirty(true)} onKeyDown={(event) => { if (event.ctrlKey && event.key === "Enter") submit(event); }}>
    <Head title={kind === "edit" ? `Edit story #${row.id}` : `Add ${kind}`} />
    {kind === "edit" ? <><label>Title<input data-field="title" maxLength={120} required /></label><label>Details<textarea data-field="details" maxLength={60000} rows={6} /></label><label>Done when, one per line<textarea data-field="doneWhen" rows={4} /></label><div class="story-edit-fields"><label>Kind<select data-field="kind">{[...new Set(["feature", "fix", "chore", "docs", row.kind])].map((name) => <option key={name} value={name}>{name}</option>)}</select></label></div></>
      : kind === "picture" ? <label>Picture<input ref={file} data-field="file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" /></label>
        : <label>{kind === "note" ? "Note" : "Step"}<textarea data-field="text" maxLength={2000} rows={4} required /></label>}
    {error && <p class="err" role="alert">{error}</p>}
    {draftHint && <p class="hint" role="status">{draftHint}</p>}
    <div class="btns"><button type="button" class="btn" onClick={close}>Cancel</button><button type="submit" class="btn" data-kind="primary" data-submit disabled={busy || off} onClick={submit}>{kind === "edit" ? "Save" : "Add"}</button></div>
  </form>;
}
export function Actions({ row, data, queue, send, off, open, setOpen, closeForm, onSaved, onDirty, draftHint }) {
  const held = (said, verb, body) => { queue.add({ id: row.id, said, address: `/api/stories/${row.id}/${verb}`, body: { ...body, expect: row.updatedAt } }); setOpen(""); };
  const pending = ["held", "sending"].includes(queue.get(row.id)?.state);
  // #1493: closing as not doing closes the round-cap question itself, so it holds nothing back
  const openSteps = (data.steps || []).filter((step) => !step.done && !(step.by === "hook" && step.type === "question" && /^Round cap: #\d+/.test(step.text)));
  const running = data.runs?.some((run) => run.outcome === "running");
  const cannotClose = Boolean(off || pending || openSteps.length || running);
  const stage = row.hold ? "hold" : row.stage;
  const current = MOVES.find(([name]) => name === stage)?.[1] || stage;
  return <>
    <footer class="story-foot">
      <div class="story-menu-anchor"><Button control="add" off={off} onClick={() => setOpen(open === "add" ? "" : "add")} />
        {open === "add" && <div class="story-menu" role="menu" aria-label="Add">{["note", ...(!["inbox", "done"].includes(row.stage) ? ["step"] : []), "picture"].map((kind) => <Button key={kind} control={`add-${kind}`} off={off} onClick={() => setOpen(kind)} />)}</div>}
      </div>
      <Button control="edit" off={off} onClick={() => setOpen("edit")} />
      {row.stage !== "inbox" && <div class="story-menu-anchor"><Button control="move" off={off || pending} onClick={() => setOpen(open === "move" ? "" : "move")}>Move to…</Button>
        {open === "move" && <div class="story-menu" role="menu" aria-label="Move to"><h4>Now in {current}</h4>{MOVES.map(([name, label]) => <button type="button" data-move={name} role="menuitemradio" aria-checked={stage === name} disabled={off || pending} key={name} onClick={() => name === stage ? setOpen("") : held(`Moved to ${label}`, "stage", { stage: name })}><span class="menu-tick">{stage === name ? "✓" : ""}</span>{label}</button>)}<Button control="not-doing" tone="red" off={off || pending} onClick={() => setOpen("confirm")} /></div>}
      </div>}
    </footer>
    {open === "confirm" && <div class="story-confirm-scrim"><div class="story-confirm" data-confirm-dialog role="dialog" aria-modal="true" aria-label={`Close #${row.id} as not doing?`}><h3>Close #{row.id} as not doing?</h3><p>The story closes. Its work stays saved, and you can bring it back.</p>{data.docs?.pr && !data.docs.pr.over && <p data-left-open>Pull request {data.docs.pr.number} stays open: close it on GitHub.</p>}{openSteps.length > 0 && <><p class="err">#{row.id} has {openSteps.length} open {openSteps.length === 1 ? "step" : "steps"}. This command ends the story and its open steps:</p><Copy plain text={`trickster story end ${row.id} dropped --why "<text>"`} hint="Replace <text> first" /></>}{running && <p class="err">Stop the running agent or job before closing this story.</p>}<div class="btns"><button type="button" class="btn" data-cancel onClick={() => setOpen("")}>Keep it as it is</button><button type="button" class="btn" data-tone={kindOf("button", "tones", "red")} data-confirm ref={(el) => el?.toggleAttribute("disabled", cannotClose)} onClick={() => !cannotClose && held("Not doing", "not-doing", {})}>Close as not doing</button></div></div></div>}
    {["note", "step", "picture", "edit"].includes(open) && <div class="story-action"><Form key={open} kind={open} row={row} data={data} send={send} close={closeForm} saved={onSaved} off={off} onDirty={onDirty} draftHint={draftHint} /></div>}
  </>;
}
