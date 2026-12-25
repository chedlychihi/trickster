// One title rule for every dashboard screen, a handwritten short stays, a legacy cut short does not (#1346).
const MAX = 60;
/** An idea's "[Word] " in front is not shown */
export const bare = (text) => String(text || "").replace(/^\[[^\]]*\]\s*/, "");
export function cutTitle(title) {
  const text = String(title ?? "");
  if (text.length <= MAX) return text;
  const space = text.lastIndexOf(" ", MAX - 1);
  return `${text.slice(0, space > 0 ? space : MAX - 1).trimEnd()}…`;
}
export const titleOf = (row) => typeof row?.short === "string" && row.short && !row.short.endsWith("…") ? row.short : String(row?.title ?? "");
