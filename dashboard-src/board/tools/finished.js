// The search's finished matches (docs/specs/keep-light.md, value 4): asked 200 ms after the words stop, at once on "Try again".
import { useLayoutEffect, useRef, useState } from "preact/hooks";

const WAIT = 200;

/** { rows } | { failed } | { loading }, and `retry`; nothing for no words */
export function useFinished(query) {
  const q = query.trim(), [got, set] = useState({}), [turn, setTurn] = useState(0), last = useRef("");
  useLayoutEffect(() => {
    const wait = last.current === q ? 0 : WAIT; // the same words again: "Try again"
    last.current = q;
    if (!q) return undefined;
    let stale = false;
    set({});
    const ask = () => fetch(`/api/find?q=${encodeURIComponent(q)}`).then((answer) => { if (!answer.ok) throw new Error("Read failed"); return answer.json(); })
      .then((body) => { if (!stale) set({ q, rows: body.rows }); }, () => { if (!stale) set({ q, failed: true }); });
    const timer = wait ? setTimeout(ask, wait) : void ask();
    return () => { stale = true; clearTimeout(timer); };
  }, [q, turn]);
  return { ...(got.q === q ? got : { loading: Boolean(q) }), retry: () => setTurn(turn + 1) };
}
