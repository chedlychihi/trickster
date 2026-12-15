// The Board's words and small readings of a story, in one place (docs/specs/new-dashboard.md, values 5 and 8). Plain text only: the page
// draws every string as text.
const MINUTE = 60000, HOUR = 3600000, DAY = 86400000;
export const STAGE_WORDS = { inbox: "Inbox", todo: "To do", spec: "Spec", tests: "Tests", building: "Building", checks: "Checks", look: "Look", merge: "Merge", hold: "On hold", done: "Done" };
export const stageWord = (column) => STAGE_WORDS[column.id] || column.label || column.id;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The text cut at a word with "…" over `max` characters */
export function cut(text, max) {
  const one = String(text ?? "").replace(/\s+/g, " ").trim();
  if (one.length <= max) return one;
  const space = one.lastIndexOf(" ", max);
  return `${one.slice(0, space > max / 3 ? space : max).trimEnd()}…`;
}

/** The short title, else the title cut at a word at 60 characters (data spec, value 3) */
export const titleOf = (row) => (row ? row.short || cut(row.title, 60) : "");

/** "just now", "12 min ago", "3 h ago", then the date; `now` is the page's clock in minutes */
export function ago(iso, now) {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  const gone = Math.max(0, now - at);
  if (gone < MINUTE) return "just now";
  if (gone < HOUR) return `${Math.floor(gone / MINUTE)} min ago`;
  if (gone < DAY) return `${Math.floor(gone / HOUR)} h ago`;
  const date = new Date(at);
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** How long, in the drawing's words: "38 min", "1 h 5 min", "40 s" */
export function span(ms) {
  if (ms < MINUTE) return `${Math.max(0, Math.round(ms / 1000))} s`;
  const minutes = Math.floor(ms / MINUTE);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** "1:20" for seconds, as a check part shows its time */
export const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

const startOfDay = (ms) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
export { startOfDay };
/** A day in plain words: { word: "Today", date: "14 Dec" }, a week day for the last week, else the date with its week day */
export function dayWords(ms, now) {
  const gone = Math.round((startOfDay(now) - startOfDay(ms)) / DAY), date = new Date(ms), label = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  if (gone <= 0) return { word: "Today", date: label };
  if (gone === 1) return { word: "Yesterday", date: label };
  return { word: label, date: WEEKDAYS[date.getDay()] };
}
