// The same + Idea window in every new frame. All text is rendered by Preact; all writes use write.js.
import { useRef, useState } from "preact/hooks";
import { Button } from "../shared/Button.jsx";
import { Window } from "../shared/Window.jsx";
import { LOOK, keyOf, write } from "../shared/write.js";

export function Idea({ state, store }) {
  const [open, setOpen] = useState(false), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const field = useRef(null);
  const off = Boolean(state.age) || !keyOf();
  const submit = async (event) => {
    event.preventDefault();
    if (off || busy) return;
    const text = String(field.current.value || "").trim();
    if (!text) { setError("Write the idea first"); field.current.focus(); return; }
    setBusy(true); setError("");
    try { await write("/api/stories", { text }); await store.reload(); setOpen(false); }
    catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  };
  return <>
    <Button control="idea" kind="primary" off={off} onClick={() => { setError(""); setOpen(true); }}>+ Idea</Button>
    {open && <Window idea label="New idea" onClose={() => !busy && setOpen(false)}>
      <form class="idea-form" onSubmit={submit} onKeyDown={(event) => { if ((event.ctrlKey || event.metaKey) && event.key === "Enter") submit(event); }}>
        <h2>New idea</h2><textarea ref={field} data-field="text" aria-label="Your idea" placeholder="What should be better?" />
        {error && <p class="err" data-reason role="alert">{error}</p>}
        {off && <p class="why" data-why>{keyOf() ? "Changes wait until the connection is back" : LOOK}</p>}
        <div class="idea-foot"><span class="sub">It appears under Idea</span><button type="button" class="btn" onClick={() => setOpen(false)} disabled={busy}>Cancel</button><button type="submit" class="btn" data-kind="primary" data-submit disabled={off || busy} onClick={submit}>Add <kbd>Ctrl Enter</kbd></button></div>
      </form>
    </Window>}
  </>;
}
