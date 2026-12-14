// The toast (value 3): what was done, and Undo for `ms` (8 seconds by default); then it goes by itself and calls onDone, which is where a
// page sends what it held back. Undo calls onUndo and goes. The toast says what happened for a screen reader; `ok` puts the green dot first.
import { useEffect } from "preact/hooks";
import { Dot } from "./Dot.jsx";

export function Toast({ text, ok, onUndo, onDone, ms = 8000 }) {
  useEffect(() => { const timer = setTimeout(onDone, ms); return () => clearTimeout(timer); }, [text]);
  return (
    <div class="toast" role="status">
      {ok && <Dot status="green" />}
      <span>{text}</span>
      {onUndo && <button type="button" onClick={onUndo}>Undo</button>}
    </div>
  );
}
