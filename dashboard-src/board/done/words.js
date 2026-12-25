// The Done section's day and time words, by this PC's calendar (docs/specs/done-section-look.md, "Where picture and text differ"). No markup.
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const two = (n) => String(n).padStart(2, "0");
const day = (ms) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };

const dateOf = (date) => `${two(date.getDate())}-${two(date.getMonth() + 1)}`;

/** "Today 23-12" | "Monday 21-12" | "No date"; `name`: "YYYY-MM-DD" or "none" */
export function dayName(name, now) {
  if (name === "none") return "No date";
  const [year, month, date] = name.split("-").map(Number), at = new Date(year, month - 1, date);
  return `${day(at) === day(now) ? "Today" : DAYS[at.getDay()]} ${dateOf(at)}`;
}

/** How many of the first names are shown: the most, at most 3, for which `fits(those names)` is true */
export function namesThatFit(names, fits) {
  let shown = Math.min(names.length, 3);
  while (shown > 0 && !fits(names.slice(0, shown))) shown -= 1;
  return shown;
}

/** "today, 05:37" | "yesterday 23:00" | "Wednesday 16-12" */
export function timeWords(at, now) {
  const date = new Date(at), gone = Math.round((day(now) - day(at)) / 86400000), time = `${two(date.getHours())}:${two(date.getMinutes())}`;
  if (gone <= 0) return `today, ${time}`;
  return gone === 1 ? `yesterday ${time}` : `${DAYS[date.getDay()]} ${dateOf(date)}`;
}

/** "1 more new, 13 better, 12 closed": what lies below the left half; a count of 0 is left out */
export const countWords = (parts) => parts.filter(([n]) => n > 0).map(([n, word], at) => `${n}${at ? "" : " more"} ${word}`.trim()).join(", ");
const days = (n) => (n === 1 ? "day" : "days");
/** The right half's footer: the open day's rest, then the days after it; else the days alone */
export function daysWords(open, weekday, after) {
  if (open > 0) return `${open} more ${weekday}${after > 0 ? `, then ${after} ${days(after)}` : ""}`;
  return after > 0 ? `${after} more ${days(after)}` : "";
}
