import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Button } from "../shared/Button.jsx";
import { kindOf } from "../shared/kinds";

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
function Form({ kind, row, data, send, close, off }) {
  const form = useRef(null), file = useRef(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  useLayoutEffect(() => {
    // Initialize once: a live story refresh must leave what is being typed alone.
    if (kind === "edit") {
      form.current.querySelector('[data-field="title"]').value = data.title;
      form.current.querySelector('[data-field="details"]').value = data.details || "";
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
      let fields = kind === "edit" ? { fields: { title: value("title"), details: value("details") } } : { text: kind === "picture" ? "" : value("text") };
      if (kind === "picture") {
        const chosen = file.current?.files?.[0];
        if (!chosen) throw new Error("Choose a picture first.");
        if (chosen.size > 10 * 1024 * 1024) throw new Error("A picture is at most 10 MB.");
        fields = { type: chosen.type, data: base64(new Uint8Array(await chosen.arrayBuffer())) };
      }
      await send(verb, fields); close();
    } catch (reason) { setError(reason.message); } finally { setBusy(false); }
  };
  return <form class="story-form" data-form={kind} ref={form} onSubmit={submit} onKeyDown={(event) => { if (event.ctrlKey && event.key === "Enter") submit(event); }}>
    <h3>{kind === "edit" ? "Edit story" : `Add ${kind}`}</h3>
    {kind === "edit" ? <><label>Title<input data-field="title" maxLength={120} required /></label><label>Details<textarea data-field="details" maxLength={60000} rows={6} /></label></>
      : kind === "picture" ? <label>Picture<input ref={file} data-field="file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" /></label>
        : <label>{kind === "note" ? "Note" : "Step"}<textarea data-field="text" maxLength={2000} rows={4} required /></label>}
    {error && <p class="err" role="alert">{error}</p>}
    <div class="btns"><button type="button" class="btn" onClick={close}>Cancel</button><button type="submit" class="btn" data-kind="primary" data-submit disabled={busy || off} onClick={submit}>{kind === "edit" ? "Save" : "Add"}</button></div>
  </form>;
}
export function Actions({ row, data, queue, send, off, open, setOpen }) {
  const held = (said, verb, body) => { queue.add({ id: row.id, said, address: `/api/stories/${row.id}/${verb}`, body: { ...body, expect: row.updatedAt } }); setOpen(""); };
  return <>
    <footer class="story-foot">
      <Button control="add" off={off} onClick={() => setOpen(open === "add" ? "" : "add")} />
      {row.stage !== "done" && <Button control="not-doing" tone="red" off={off} onClick={() => setOpen("confirm")} />}
      <Button control="move" off={off} onClick={() => setOpen(open === "move" ? "" : "move")} />
    </footer>
    {open && <div class="story-action">
      {open === "add" && <div class="btns">{["note", ...(!["inbox", "done"].includes(row.stage) ? ["step"] : []), "picture"].map((kind) => <Button key={kind} control={`add-${kind}`} off={off} onClick={() => setOpen(kind)} />)}</div>}
      {open === "move" && <div role="menu" aria-label="Move to">{MOVES.map(([stage, label]) => <button type="button" class="btn" data-move={stage} role="menuitemradio" aria-checked={row.stage === stage} disabled={off} key={stage} onClick={() => held(`Moved to ${label}`, "stage", { stage })}>{label}</button>)}</div>}
      {open === "confirm" && <><h3>Not doing this story?</h3><p>Close #{row.id} ({row.title}) as not doing.</p><div class="btns"><button type="button" class="btn" data-cancel onClick={() => setOpen("")}>Keep it as it is</button><button type="button" class="btn" data-tone={kindOf("button", "tones", "red")} data-confirm disabled={off} onClick={() => held("Not doing", "not-doing", {})}>Not doing</button></div></>}
      {["note", "step", "picture", "edit"].includes(open) && <Form key={open} kind={open} row={row} data={data} send={send} close={() => setOpen("")} off={off} />}
    </div>}
  </>;
}
