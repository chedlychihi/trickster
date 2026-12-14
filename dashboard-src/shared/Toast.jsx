// The toast with Undo (value 3): what was done, and Undo for `ms` (8 seconds by default); then it goes by itself and calls onDone, which is
// where a page sends what it held back. Undo calls onUndo and goes. The toast says what happened for a screen reader.
import { useEffect } from "preact/hooks";

export function Toast({ text, onUndo, onDone, ms = 8000 }) {
  useEffect(() => { const timer = setTimeout(onDone, ms); return () => clearTimeout(timer); }, [text]);
  return (
    <div class="toast" role="status">
      <span>{text}</span>
      {onUndo && <button type="button" onClick={onUndo}>Undo</button>}
    </div>
  );
}
