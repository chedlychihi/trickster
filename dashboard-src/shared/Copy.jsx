// Clipboard refusal stays beside the selectable text; it never replaces the prompt or command.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Button } from "./Button.jsx";
import { Icon } from "./Icon.jsx";
export const WARNING = "Collect runs the job's code on this PC with no sandbox. Read the changes first.";
/** `line`: a small box for a narrow card: the whole command wraps, with the copy icon in place; it takes whole 48px rows (#1096) */
export function Copy({ text, prompt = false, hint, plain, line, row }) {
  const [result, setResult] = useState("");
  const box = useRef(null);
  useLayoutEffect(() => {
    if (!line || typeof ResizeObserver === "undefined") return;
    const el = box.current, pre = el.firstChild;
    // 12px: the box's margin, border and padding
    const watch = new ResizeObserver(() => { el.style.height = `${Math.ceil((pre.scrollHeight + 12) / 48) * 48 - 10}px`; });
    watch.observe(pre);
    return () => watch.disconnect();
  }, [text, line]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setResult("Copied"); }
    catch { setResult("The browser did not allow copying. Click the text, then press Ctrl C."); }
  };
  if (line) return <div class="story-copy" data-narrow>
    <div ref={box}><pre data-command tabindex="0">{text}</pre><Button control="copy-command" label="Copy command" onClick={copy}><Icon name={result === "Copied" ? "done" : "copy"} size={13} /></Button></div>
    {result !== "" && <span class={result === "Copied" ? "vh" : "hint"} role="status">{result}</span>}
  </div>;
  // one line beside its button (the story window's wait block, #1186)
  if (row) return <div class="story-copy" data-row data-prompt={prompt ? "" : undefined}>
    <div><pre data-prompt-text={prompt ? "" : undefined} data-command={prompt ? undefined : ""} tabindex="0">{text}</pre><Button control={prompt ? "copy-prompt" : "copy-command"} onClick={copy}>{result === "Copied" ? "✓ Copied" : "Copy"}</Button></div>
    {(hint || (result && result !== "Copied")) && <span class="hint" role="status">{result && result !== "Copied" ? result : hint}</span>}
  </div>;
  return <div class="story-copy" data-prompt={prompt ? "" : undefined}>
    <pre data-prompt-text={prompt ? "" : undefined} data-command={prompt ? undefined : ""} tabindex="0">{text}</pre>
    <div><Button small kind={plain ? undefined : "primary"} control={prompt ? "copy-prompt" : "copy-command"} onClick={copy}>{result === "Copied" ? result : prompt ? "Copy prompt" : "Copy command"}</Button><span class="hint" role="status">{result === "Copied" ? hint : result || hint}</span></div>
  </div>;
}

/** A story line's small button: copies `#<id>`, shown on pointing at the line or on keyboard focus (parts.css) */
export function CopyNumber({ id }) {
  const [said, set] = useState("");
  const label = said || `Copy story number #${id}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(`#${id}`); set(`Copied #${id}`); }
    catch { set("The browser did not allow copying"); }
  };
  return <button type="button" class="copy-n" title={label} aria-label={label} onClick={copy} onBlur={() => set("")}><Icon name={said.startsWith("Copied") ? "done" : "copy"} size={13} /></button>;
}
