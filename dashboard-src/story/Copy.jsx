// Clipboard refusal stays beside the selectable text; it never replaces the prompt or command.
import { useState } from "preact/hooks";
import { Icon } from "../shared/Icon.jsx";
import { Button } from "../shared/Button.jsx";
export const WARNING = "Collect runs the job's code on this PC with no sandbox. Read the changes first.";
export function Copy({ text, prompt = false, hint }) {
  const [result, setResult] = useState("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setResult("Copied"); }
    catch { setResult("The browser did not allow copying. Click the text, then press Ctrl C."); }
  };
  return <div class="story-copy" data-prompt={prompt ? "" : undefined}>
    <pre data-prompt-text={prompt ? "" : undefined} data-command={prompt ? undefined : ""} tabindex="0">{text}</pre>
    <div><Button small kind="primary" control={prompt ? "copy-prompt" : "copy-command"} onClick={copy}><Icon name="copy" />{result === "Copied" ? result : prompt ? "Copy prompt" : "Copy command"}</Button><span class="hint" role="status">{result === "Copied" ? hint : result || hint}</span></div>
  </div>;
}
