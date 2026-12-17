// A single append cursor is shared by the live preview and window. Drain every byte piece, then poll only while the part runs.
import { useLayoutEffect, useState } from "preact/hooks";

export function useLog(id, place, enabled) {
  const source = `${id}/${place}`;
  const empty = { source, text: "", loading: true, running: false, error: "" };
  const [log, setLog] = useState(empty);
  const [attempt, setAttempt] = useState(0);
  useLayoutEffect(() => {
    if (!enabled) return;
    let closed = false, timer, cursor = 0, text = "";
    async function read() {
      try {
        while (!closed) {
          const res = await fetch(`/api/checks/${encodeURIComponent(id)}/log/${place}?from=${cursor}`);
          const answer = await res.json();
          if (!res.ok) throw new Error(answer.error || `Log unavailable (${res.status})`);
          if (closed) return;
          if (!Number.isSafeInteger(answer.next) || answer.next < cursor || typeof answer.text !== "string") throw new Error("The log position could not be read.");
          const advanced = answer.next > cursor;
          text += answer.text; cursor = answer.next;
          if (advanced && answer.text) continue; // even a finished log can have more than one 64 KB piece
          setLog({ source, text, loading: false, running: answer.running, error: "" });
          if (answer.running) timer = setTimeout(read, 1500);
          return;
        }
      } catch (reason) {
        if (!closed) setLog({ source, text, loading: false, running: false, error: reason.message });
      }
    }
    read();
    return () => { closed = true; clearTimeout(timer); };
  }, [id, place, enabled, attempt]);
  return { ...(log.source === source ? log : empty), retry: () => setAttempt((one) => one + 1) };
}
