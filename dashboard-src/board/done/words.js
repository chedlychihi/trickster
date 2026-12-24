// The Done section's day and time words, by this PC's calendar (docs/specs/done-section-look.md, "Where picture and text differ"). No markup.
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const two = (n) => String(n).padStart(2, "0");
const day = (ms) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); };

/** "today, 05:37" | "yesterday 23:00" | "Wednesday 16-12" */
export function timeWords(at, now) {
  const date = new Date(at), gone = Math.round((day(now) - day(at)) / 86400000), time = `${two(date.getHours())}:${two(date.getMinutes())}`;
  if (gone <= 0) return `today, ${time}`;
  return gone === 1 ? `yesterday ${time}` : `${DAYS[date.getDay()]} ${two(date.getDate())}-${two(date.getMonth() + 1)}`;
}
