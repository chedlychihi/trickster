// The Board's words and small readings of a story, in one place (docs/specs/new-dashboard.md, values 5 and 8). Plain text only: the page
// draws every string as text.
const MINUTE = 60000, HOUR = 3600000, DAY = 86400000;
export const STAGE_WORDS = { inbox: "Inbox", todo: "To do", spec: "Spec", tests: "Tests", building: "Building", checks: "Checks", look: "Look", merge: "Merge", hold: "On hold", done: "Done" };
/** Whole minutes an agent has been silent, from `limit` on (the config's quietMinutes; 0 = never); else null */
export function quietFor(doingAt, limit, now) {
  const silent = now - Date.parse(doingAt);
  return limit > 0 && silent >= limit * 60000 ? Math.floor(silent / 60000) : null;
}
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

export { titleOf } from "./title.js";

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
  if (minutes >= 1440) return plural(Math.floor(minutes / 1440), "day");
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** A story's and a run's time (cost-on-screen.md, value 2): rounded to the minute first, never days, no-break spaces inside */
export function took(seconds) {
  if (Math.round(seconds) < 60) return `${Math.max(0, Math.round(seconds))}\u00a0s`;
  const minutes = Math.round(seconds / 60), hours = Math.floor(minutes / 60), rest = minutes % 60;
  return [hours && `${hours}\u00a0h`, rest && `${rest}\u00a0min`].filter(Boolean).join("\u00a0");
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

/** "waits 26 min", "waits 9 h", "waits 1 day"; "" when the time is not known */
export function waitsFor(since, now) {
  const gone = now - Date.parse(since);
  if (!Number.isFinite(gone)) return "";
  if (gone < 3600000) return `waits ${Math.max(1, Math.floor(gone / 60000))} min`;
  return gone < 86400000 ? `waits ${Math.floor(gone / 3600000)} h` : `waits ${plural(Math.floor(gone / 86400000), "day")}`;
}

/** A needs line without its "Blocker:" or "Answer step 2:" lead */
export const asked = (text) => String(text || "").replace(/^(Blocker|Answer step \d+):\s*/, "");
/** The question alone, for the story window: its own list says the step and the part */
export const question = (text) => asked(text).replace(/^Part [^\s:]+:\s*/, "");
