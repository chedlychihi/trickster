// Done's rows (docs/specs/keep-light.md, value 3): asked from GET /api/done when Done comes into view, for a range, for "Show more"
// and when the count of finished stories changes. A new range is a first load; a re-read keeps as many rows and is quiet if it fails.
import { useLayoutEffect, useRef, useState } from "preact/hooks";

const DAY = 86400000;

export function useDone(ref, range, base, count) {
  const [seen, setSeen] = useState(false), [got, set] = useState({}), [turn, setTurn] = useState(0);
  const held = useRef(got), current = useRef(range);
  held.current = got;
  current.current = range;
  useLayoutEffect(() => {
    const observer = new IntersectionObserver((entries) => { if (entries.some((one) => one.isIntersecting)) setSeen(true); });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  const read = async (after) => {
    const since = range === "since" ? base : range === "7d" ? Date.now() - 7 * DAY : 0;
    const last = after ? `&after=${encodeURIComponent(`${after.doneAt || ""},${after.id}`)}` : "";
    const answer = await fetch(`/api/done?since=${since}${last}`);
    if (!answer.ok) throw new Error("Read failed");
    return answer.json();
  };
  useLayoutEffect(() => {
    if (!seen) return undefined;
    let stale = false;
    const keep = held.current.range === range ? held.current.rows?.length || 0 : 0;
    if (!keep) set({ range });
    (async () => {
      let { rows, total } = await read();
      while (rows.length < Math.min(keep, total)) {
        const next = (await read(rows.at(-1))).rows;
        if (!next.length) break;
        rows = [...rows, ...next];
      }
      if (!stale) set({ range, rows, total });
    })().catch(() => { if (!stale && !keep) set({ range, failed: true }); });
    return () => { stale = true; };
  }, [seen, range, count, turn]);
  const mine = got.range === range ? got : {};
  const showMore = async () => {
    set((old) => ({ ...old, more: "loading" }));
    try {
      const next = await read(mine.rows.at(-1));
      if (current.current === range) set((old) => ({ range, total: next.total, rows: [...old.rows, ...next.rows.filter((row) => !old.rows.some((one) => one.id === row.id))] }));
    } catch { if (current.current === range) set((old) => ({ ...old, more: "failed" })); }
  };
  return { ...mine, showMore, retry: () => setTurn(turn + 1) };
}
