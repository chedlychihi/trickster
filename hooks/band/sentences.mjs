// The section's words for a row (#1197, Spec values 1 and 10): state, time, and the one sentence a surface draws where a button is plain words.
export const STATE_WORDS = { failed: "Failed", long: "Taking long", wait: "Standing by", run: "Working", stopped: "Stopped", done: "Done" };

const hhmm = (ms) => { const at = new Date(ms); return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`; };

/** "failed 02:14, ran 12 min" (narrow "at 02:14"), "25 min, usually 10", "22 min, goes on by itself", "6 min" */
export function timeText(row, wide) {
  if (row.ended !== null) return wide ? `${STATE_WORDS[row.state].toLowerCase()} ${hhmm(row.ended)}${row.time ? `, ran ${row.time}` : ""}` : `at ${hhmm(row.ended)}`;
  if (!row.time) return "";
  if (row.state === "long") return `${row.time}, usually ${row.usual}`;
  return row.state === "wait" ? `${row.time}, goes on by itself` : row.time;
}

export const sentence = (row, title) => [`${STATE_WORDS[row.state]}: ${title}`, row.role.name, timeText(row, true)].filter(Boolean).join(", ");
