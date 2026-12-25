// The section's words for a row (#1197; #1258, values 2 and 10): state, time and usual time, and the one sentence a surface
// draws where a button is plain words.
export const STATE_WORDS = { failed: "Failed", long: "Taking long", wait: "Standing by", run: "Working", stopped: "Stopped", done: "Done" };

const hhmm = (ms) => { const at = new Date(ms); return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`; };

/** "Failed 02:14", "2 of about 8 min", "15 min, usually 10", "Standing by 6 min", "6 min"; a narrow place (`wide` false)
 * leaves out "about" and "usually" */
export function timeText(row, wide) {
  if (row.state === "failed") return row.ended === null ? "Failed" : `Failed ${hhmm(row.ended)}`;
  if (row.state !== "run" && row.state !== "long") return [STATE_WORDS[row.state], row.time].filter(Boolean).join(" ");
  if (!row.usual || row.shown < 1) return row.time;
  if (row.shown > row.usual) return wide ? `${row.time}, usually ${row.usual}` : row.time;
  return `${row.shown} of ${wide ? "about " : ""}${row.usual} min`;
}

export const sentence = (row, title) => [`${STATE_WORDS[row.state]}: ${title}`, row.role.name, timeText(row, true)].filter(Boolean).join(", ");
