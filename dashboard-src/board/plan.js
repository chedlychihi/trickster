export const segmentsOf = (done, all, next = false, size = Math.min(all, 24)) => Array.from({ length: size }, (_, at) => {
  const filled = all ? Math.round(done / all * size) : 0;
  return at < filled ? "green" : next && at === filled ? "blue" : null;
});

/** Local calendar days, including across daylight-saving changes. The original timestamp stays on hover. */
export function planDate(value, now = Date.now()) {
  const date = new Date(value), today = new Date(now);
  if (!value || !Number.isFinite(date.getTime())) return null;
  const day = (one) => Date.UTC(one.getFullYear(), one.getMonth(), one.getDate());
  const days = Math.floor((day(today) - day(date)) / 86400000);
  const relative = days === 0 ? `today ${date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : days === 1 ? "yesterday" : days > 1 && days < 7 ? `${days} days ago` : date.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return { relative, exact: date.toISOString() };
}
