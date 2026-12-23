// The compact view (#1197, Spec value 4; #1207): one chip per agent under the button row, on two lines at most, then
// "+N more"; a pressed chip opens one line below. Lines and parts as draw.mjs makes them.
import { chipWidth } from "./letters.mjs";
import { cut } from "./rows.mjs";
import { STATE_WORDS, timeText } from "./sentences.mjs";

/** Where the opened line starts in an app: under its chip's words (18 px) */
const INDENT = 2.4;

const size = (text) => [...text].length;

/** rows and running background tasks (rowsOf) -> the lines; `open` is "label:<row id>", "label:tasks" or "label:more"; `cells`: an app's measured
 * widths, for the columns of the opened line; `chips`: an app draws labels as buttons; `stateOf` and `roleOf` are the full view's own parts */
export function compactLines(rows, tasks, titleOf, { open = "", wide = false, columns = 80, chips = false, cells, cutTo, icon: pic = 0, whyButton, stateOf, roleOf }) {
  // role, then the story or the job cut at `cap`, then the time; an ended agent has its state's word
  const label = (r, cap) => {
    const what = r.story || cut(titleOf(r), cap), state = stateOf(r.state, ""), ended = r.ended !== null || r.state === "failed";
    const spans = [[r.role.name], [what, "words"], [ended ? STATE_WORDS[r.state].toLowerCase() : r.time, ended || r.state === "long" ? r.state : "time"]].filter(([text]) => text);
    const { icon, tone } = roleOf(r);
    return { key: `label:${r.id}`, text: `${chips ? "" : state.text}${spans.map(([text]) => text).join(" ")}`, spans, icon, tone, color: chips ? undefined : state.color, press: { open: `label:${r.id}` }, button: chips, lit: open === `label:${r.id}` };
  };
  const background = (cap) => ({ key: "label:tasks", text: tasks.length > 1 ? `${tasks.length} background tasks` : cut(titleOf(tasks[0]), cap), press: { open: "label:tasks" }, button: chips, tone: "gray", lit: open === "label:tasks" });
  // px in an app (a digit is at least 7.4 px wide, a chip has 35 px beside its words), cells in a terminal
  const full = chips ? columns * 7.4 : columns, wideOf = (part) => (chips ? chipWidth(part.text) + 35 + 4 : size(part.text) + 1);
  const wrap = (cap) => {
    const lines = [[]];
    let used = 0;
    for (const part of [...rows.map((r) => label(r, cap)), ...(tasks.length ? [background(cap)] : [])]) {
      if (used && used + wideOf(part) > full) { lines.push([]); used = 0; }
      lines.at(-1).push(part);
      used += wideOf(part);
    }
    return lines;
  };
  // the longest jobs that still stand on two lines, else the short ones and the rest as a count
  let wrapped = [20, 10].map(wrap).find((lines) => lines.length <= 2);
  const hidden = [];
  if (!wrapped) {
    const [first, second, ...rest] = wrap(10);
    const more = () => {
      const n = hidden.length + (hidden.some((p) => p.key === "label:tasks") ? tasks.length - 1 : 0);
      return { key: "label:more", text: `+${n} more`, press: { open: "label:more" }, button: chips, tone: "gray", lit: open === "label:more" };
    };
    hidden.push(...rest.flat());
    while (second.length > 1 && [...second, more()].reduce((sum, part) => sum + wideOf(part), 0) > full) hidden.unshift(second.pop());
    wrapped = [first, [...second, more()]];
  }
  if (!wrapped[0].length) return [];
  const lines = wrapped.map((parts, i) => ({ key: `labels${i || ""}`, labels: true, parts }));

  const short = (text) => (cutTo ? cutTo(text, columns - 1) : cut(text, columns - 1));
  const one = rows.find((r) => open === `label:${r.id}`);
  if (one) {
    const failed = one.state === "failed";
    const full = timeText(one, true), late = one.state === "long", title = titleOf(one);
    const time = wide || one.ended === null ? full : full.replace(/^\S+/, "at");
    // an app gives the line the full view's columns; the title gives way
    const w = cells && { state: cells(["Standing by"]) + pic, story: one.story ? cells([one.story]) + 1.3 : 0, role: Math.max(cells([one.role.name]) + pic, wide ? 18 : 0) };
    if (w) w.title = Math.max(8, Math.min(Math.max(32, cells([title]) + 1), columns - INDENT - w.state - w.story - w.role - cells([time]) - (failed ? 18 : 0) - 5));
    lines.push({ key: "open", ...(w && { indent: INDENT }), parts: [{ w: w?.state, ...stateOf(one.state) }, ...(wide ? [{ w: w?.title, text: w ? cutTo(title, w.title) : title, bold: true }, ...(one.story ? [{ w: w?.story, text: one.story, dim: true }] : [])] : []), { w: w?.role, ...roleOf(one) },
      { text: time, color: late ? "warning" : undefined, dim: !late },
      ...(failed ? [whyButton(one), { key: `dismiss:${one.id}`, text: "Dismiss", press: { dismiss: [one.id] }, button: true, end: true }] : [])] });
  } else if (open === "label:more" && hidden.length) lines.push({ key: "open", parts: [{ text: short(hidden.map((p) => (p.spans ? p.spans.slice(0, -1).map(([text]) => text).join(" ") : p.text)).join(", ")), dim: true }] });
  else if (open === "label:tasks" && tasks.length) lines.push({ key: "open", parts: [{ text: short(tasks.map(titleOf).join(", ")), dim: true }] });
  return lines;
}
