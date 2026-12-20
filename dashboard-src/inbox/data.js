// New, Later and Old are disjoint. A held sort is an overlay until the server has answered it.
export const DAY = 86400000;
export { titleOf } from "../shared/title.js";
export const sourceOf = (row) => row.by === "you" || row.by === "owner" ? "mine" : row.by === "audit" || row.by?.startsWith("audit:") ? "audit" : "work";
export const sourceName = (row) => ({ mine: "Your idea", audit: "From the audit", work: "Found while working" })[sourceOf(row)];
/** "" for a time that cannot be read, never "Invalid Date" */
export const dayOf = (at) => Number.isNaN(Date.parse(at)) ? "" : new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const KINDS = { other: ["bulb", "Idea"], feature: ["star", "Feature"], fix: ["wrench", "Fix"], docs: ["file", "Docs"], chore: ["box", "Chore"] };
export function ideaKind(row) {
  if (/^(\[Retro\]|Weekly retro)/.test(row.title || "")) return { icon: "retro", word: "Retro" };
  const [icon, word] = Object.hasOwn(KINDS, row.kind) ? KINDS[row.kind] : ["bulb", row.kind || "Idea"];
  return { icon, word };
}
const AMBER_DAYS = 7;
export function ageOf(row, now) {
  const gone = now - Date.parse(row.addedAt || row.touchedAt);
  if (!(gone >= 0)) return null;
  const days = Math.floor(gone / DAY);
  return { text: days < 1 ? "today" : days < 14 ? `${days}d` : `${Math.floor(days / 7)}w`, tone: days >= AMBER_DAYS ? "amber" : "muted" };
}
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
