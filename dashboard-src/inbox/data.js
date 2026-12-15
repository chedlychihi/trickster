// New, Later and Old are disjoint. A held sort is an overlay until the server has answered it.
export const DAY = 86400000;
export const titleOf = (row) => row?.short || row?.title || "";
export const sourceOf = (row) => row.by === "you" || row.by === "owner" ? "mine" : row.by === "audit" || row.by?.startsWith("audit:") ? "audit" : "work";
export const sourceName = (row) => ({ mine: "Your idea", audit: "From the audit", work: "Found while working" })[sourceOf(row)];
export const dayOf = (at) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const held = (queue, id) => ["held", "sending", "sent"].includes(queue.get(id)?.state);
export function tabOf(row, now) {
  if (row.snoozeOn || Date.parse(row.snoozeUntil) > now) return "later";
  return now - Date.parse(row.addedAt || row.touchedAt) > 14 * DAY ? "old" : "new";
}
export function ideasOf(state, queue) {
  return Object.values(state.rows).filter((row) => row.stage === "inbox" && row.level !== "main").map((row) => {
    const entry = queue.get(row.id);
    return held(queue, row.id) && entry.body.exit === "snooze" ? { ...row, snoozeUntil: entry.body.until } : row;
  }).filter((row) => !held(queue, row.id) || queue.get(row.id).body.exit === "snooze");
}
export function countsOf(state, queue) {
  const counts = { new: 0, later: 0, old: 0 };
  for (const row of ideasOf(state, queue)) counts[tabOf(row, state.now)] += 1;
  return counts;
}
