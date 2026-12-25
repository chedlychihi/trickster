// What the open Done section reads (docs/specs/done-section.md, value 9): GET /api/done while it is open and in view, again when the
// head's `rev` moves, and each list 20 at a time. While `hold.current()` (scrolled, or a line open) only the counts change. A failed
// read keeps what is shown; `failed` names it ("load", or the list) until `retry`. A list is named as its query: "fixed", "days",
// "merged&day=2026-12-21".
import { useLayoutEffect, useRef, useState } from "preact/hooks";

async function read(query) {
  const answer = await fetch(`/api/done?${query}`);
  if (!answer.ok) throw new Error("Read failed");
  return answer.json();
}
const keyOf = (row) => row.id ?? row.day; // a day row has no id
const after = (rows) => (rows.length ? `&after=${keyOf(rows.at(-1))}` : "");
const joined = (rows, next) => [...rows, ...next.filter((row) => !rows.some((one) => keyOf(one) === keyOf(row)))];
/** A list read on until it holds `want` rows, or all there are */
async function fill(name, since, rows, total, want) {
  while (rows.length < Math.min(want, total)) {
    const next = await read(`list=${name}&since=${since}&all=1${after(rows)}`), more = joined(rows, next.rows);
    if (more.length === rows.length) break;
    rows = more;
    total = next.total;
  }
  return { rows, total };
}

export function useDone(ref, open, since, rev, hold) {
  const [seen, setSeen] = useState(false), [got, set] = useState({}), [turn, setTurn] = useState(0);
  const now = useRef(got), busy = useRef(new Set()), asked = useRef(false);
  now.current = got;
  const on = open && seen;
  useLayoutEffect(() => {
    const observer = new IntersectionObserver((entries) => { if (entries.some((one) => one.isIntersecting)) setSeen(true); });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!on) return undefined;
    let stale = false;
    const old = now.current.since === since ? now.current : {};
    (async () => {
      const data = await read(`since=${since}`);
      if (old.data && hold.current() && !asked.current) {
        const { kinds, merged, closed } = data;
        // `empty`: the layout stays the one the lists were read for, also when the first story arrives
        if (!stale) set((was) => ({ ...was, failed: undefined, behind: true, data: { ...was.data, kinds, merged, closed, empty: was.data.empty ?? (!was.data.merged && !was.data.closed) } }));
        return;
      }
      const lists = { results: await fill("results", since, data.rows, data.kinds.new + data.kinds.better + data.kinds.none, old.lists?.results.rows.length || 0) };
      lists.days = await fill("days", since, data.days, data.dayTotal, old.lists?.days.rows.length || 0);
      // "results" and "days" come with the answer; the others were opened and are read again
      for (const [name, was] of Object.entries(old.lists || {})) if (!lists[name]) lists[name] = await fill(name, since, [], Infinity, was.rows.length || 1);
      if (!stale) { asked.current = false; set({ since, data, lists }); }
    })().catch(() => { if (!stale) set((was) => (was.since === since && was.data ? { ...was, failed: "load" } : { since, failed: "load" })); });
    return () => { stale = true; };
  }, [on, since, rev, turn]);

  /** The next page of a list, one read at a time */
  const more = async (name) => {
    const cur = now.current, list = cur.lists?.[name] || { rows: [], total: Infinity };
    if (!cur.data || cur.failed || busy.current.has(name) || list.rows.length >= list.total) return;
    busy.current.add(name);
    try {
      const next = await read(`list=${name}&since=${since}&all=1${after(list.rows)}`);
      set((was) => {
        const rows = was.lists?.[name]?.rows || [], all = joined(rows, next.rows);
        return was.since !== since ? was : { ...was, lists: { ...was.lists, [name]: { rows: all, total: all.length === rows.length ? all.length : next.total } } };
      });
    } catch { set((was) => ({ ...was, failed: name })); } finally { busy.current.delete(name); }
  };
  const retry = () => {
    const name = got.failed;
    set((was) => ({ ...was, failed: undefined }));
    if (name === "load") setTurn((n) => n + 1); else more(name);
  };
  /** Nothing is read any more: what was held back is read now */
  const release = () => { if (now.current.behind && !hold.current()) { set((was) => ({ ...was, behind: false })); setTurn((n) => n + 1); } };
  /** The foot was clicked: what was held back is read now, also with a line open (#1340) */
  const fresh = () => { if (now.current.behind) { asked.current = true; setTurn((n) => n + 1); } };
  return { ...(got.since === since ? got : {}), more, retry, release, fresh };
}
