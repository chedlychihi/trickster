// The agents band as text for a terminal (#937, Spec value 5): one line per agent, at most 5, then `+N more`. Only the mark of a state is
// coloured (24-bit, like scripts/hooks/statusline.js); the words keep the terminal's own colour. Never wraps: the job is cut first, then `usually` goes.
import { cut } from "./rows.mjs";

const MAX_ROWS = 5, MIN_JOB = 20, BAR = 6;
const GREY = [150, 150, 150];
const MARKS = { wait: ["…", [230, 145, 56]], done: ["✓", [152, 195, 121]], failed: ["✗", [224, 80, 80]], stopped: ["■", GREY] };
const paint = (rgb, text) => `\x1b[38;2;${rgb.join(";")}m${text}\x1b[39m`;
const size = (text) => [...text].length;
const pad = (text, n) => text + " ".repeat(Math.max(0, n - size(text)));

const stateText = (row, withUsual) => {
  if (row.state === "wait") return "waits for its own work";
  if (row.state !== "run") return row.state === "done" ? "done" : row.state;
  if (!withUsual || !row.usual) return "working";
  const filled = Math.round(BAR * (row.part ?? 0));
  return `usually ${row.usual} min ${"━".repeat(filled)}${"╌".repeat(BAR - filled)}`;
};

/** rows (rowsOf) -> the lines to draw; `cols` is the width of the terminal in columns */
export function termLines(all, cols) {
  const rows = all.map((r) => ({ ...r, role: { ...r.role, name: cut(r.role.name, 18) } }));
  const shown = rows.slice(0, MAX_ROWS);
  const roleW = Math.max(...shown.map((r) => size(r.role.name)), 0);
  const storyW = Math.max(...shown.map((r) => size(r.story || "")), 0);
  const timeW = Math.max(...shown.map((r) => size(r.time)), 0);
  const jobMax = Math.max(...shown.map((r) => size(r.title)), 0);
  let withUsual = true, room = 0, states = [];
  for (const attempt of [true, false]) {
    withUsual = attempt;
    states = shown.map((r) => stateText(r, attempt));
    room = cols - (2 + roleW + 1 + (storyW ? storyW + 1 : 0) + 2 + timeW + 2 + Math.max(...states.map(size), 0));
    if (room >= Math.min(jobMax, MIN_JOB)) break;
  }
  const jobW = Math.max(1, Math.min(jobMax, room));
  const lines = shown.map((r, i) => {
    const [mark, rgb] = r.state === "run" ? ["●", r.role.term] : MARKS[r.state];
    const story = storyW ? `${pad(r.story || "", storyW)} ` : "";
    return `${paint(rgb, mark)} ${pad(r.role.name, roleW)} ${story}${pad(cut(r.title, jobW), jobW)}  ${pad(r.time, timeW)}  ${states[i]}`.trimEnd();
  });
  if (rows.length > shown.length) lines.push(`+${rows.length - shown.length} more`);
  return lines;
}
