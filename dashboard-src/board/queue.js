// What the owner answered and the page still holds back (docs/specs/new-dashboard.md, value 3): an answer folds its row to one line with
// Undo for 8 seconds; only then it is sent (at once when the page closes), so nothing written has to be taken back and nothing goes twice.
// An entry is "held" (Undo stands), "sending", "sent" (the server has it; it stays until the state is read again) or "failed" (the
// server's reason is in it and the row is as it was). `send(entry)` writes; `after(entry)` reads the state again. One entry for a story.
import { useEffect, useState } from "preact/hooks";

export const HOLD = 8000;

export function createQueue({ send, after }) {
  const entries = new Map(), subs = new Set();
  let version = 0;
  const changed = () => { version += 1; for (const fn of subs) fn(version); };

  async function flush(id, keepalive = false) {
    const entry = entries.get(id);
    if (!entry || entry.state !== "held") return; // already on its way: closing the page does not send it a second time
    clearTimeout(entry.timer);
    entry.state = "sending";
    changed();
    try {
      await send(entry, keepalive);
      entry.state = "sent";
      changed();
      await after(entry);
      if (entries.get(id) === entry) { entries.delete(id); changed(); }
    } catch (error) {
      entry.state = "failed";
      entry.reason = error.status || error.code ? error.message : "The server did not answer, so nothing was sent."; // a refusal says its own words
      changed();
      after(entry).catch(() => {}); // the row's next answer must carry the story's new updatedAt
    }
  }

  return {
    get: (id) => entries.get(id),
    all: () => [...entries.values()],
    /** Holds an answer: { id, label, address, body } */
    add(entry) {
      const old = entries.get(entry.id);
      if (old) clearTimeout(old.timer);
      const next = { ...entry, state: "held", due: Date.now() + HOLD, reason: "" };
      next.timer = setTimeout(() => flush(entry.id), HOLD);
      entries.set(entry.id, next);
      changed();
    },
    undo(id) { const entry = entries.get(id); if (entry?.state === "held") { clearTimeout(entry.timer); entries.delete(id); changed(); } },
    /** The page closes: everything held goes now, once */
    flushAll() { for (const [id, entry] of entries) if (entry.state === "held") flush(id, true); },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}

/** The queue's entries, drawn again when one changes */
export function useQueue(queue) {
  const [, again] = useState(0);
  useEffect(() => queue.subscribe(again), [queue]);
  return queue;
}
