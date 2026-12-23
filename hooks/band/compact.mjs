// The compact view (#1197; #1258, value 7): one chip per agent and command under the button row, agents first, on two lines
// at most, then "+N more"; a chip reads role, title, number, progress. A pressed chip opens one line below.
import { chipWidth } from "./letters.mjs";
import { cut } from "./rows.mjs";
import { itemsOf, fit } from "./pages.mjs";
import { ROLE_ICONS, STATE_ICONS } from "./icons.mjs";
import { timeText } from "./sentences.mjs";

/** Where the opened line starts in an app: under its chip's words (7 px) */
const INDENT = 1;
const M = 60000;
const size = (text) => [...text].length;
const nameOf = (item) => `${item.group.length} ${item.kind === "agent" ? "agents" : "commands"}`;
const idOf = (item) => item.key ?? item.row.id;

/** rows (rowsOf) -> the lines; `open` is "label:<row id or group key>" or "label:more"; `cells`, `cutTo`: the full view's
 * measured widths; `chips`: an app draws labels as buttons; the buttons and texts of the opened line are the full view's */
export function compactLines(all, titleOf, { open = "", wide = false, columns = 80, chips = false, cells, cutTo, detailText, whyButton, dismissButton, colourOf }) {
  // the progress of a chip: "2 of 8 min", narrow "2 min"; over the usual "25 min, usually 10", narrow the time (with a clock when long)
  const progress = (r) => {
    const text = timeText(r, wide);
    return wide ? text.replace(" of about ", " of ") : r.state === "run" || r.state === "long" ? r.time : text;
  };
  const label = (item, cap) => {
    const key = `label:${idOf(item)}`, r = item.row, task = item.kind === "task";
    const failed = item.state === "failed", late = item.state === "long";
    const who = item.group ? nameOf(item) : task ? "" : r.role.name;
    const what = cut(item.group ? item.group.map(titleOf).join(", ") : titleOf(r), task ? Math.max(cap, 18) : cap);
    const ended = r && !failed && r.ended !== null;
    const tail = failed ? "failed" : ended ? r.state === "done" ? "done" : "stopped" : progress(r);
    const sign = failed ? "✗" : late && !wide ? "!" : "";
    const spans = [[who], [what, "words"], [r?.story, "time"], [tail, failed ? "failed" : late ? "long" : ended ? r.state : "time"]].filter(([text]) => text);
    const usual = r && !failed && !ended && r.usual && r.shown >= 1 ? Math.min(1, r.took / (r.usual * M)) : 0;
    const role = item.group ? { icon: task ? "run" : "robot", tone: "gray" } : r.role;
    return { key, spans, press: { open: key }, button: chips, lit: open === key,
      text: spans.map(([text], i) => (!chips && sign && i === spans.length - 1 ? `${sign} ${text}` : text)).join(" "),
      ...(chips ? { icon: { path: ROLE_ICONS[role.icon], box: 20 }, accent: role.tone, tone: failed ? "quiet" : role.tone, progress: failed ? undefined : late ? 1 : usual,
        mark: failed ? { path: STATE_ICONS.x[0], kind: "failed" } : late && !wide ? { path: STATE_ICONS.clock[0], kind: "long" } : undefined }
        : { color: r ? colourOf(r) : "error" }) };
  };
  const items = itemsOf(all).filter((item) => !item.grouped);
  // px in an app (a digit is at least 7.4 px wide, a chip has 35 px beside its words), cells in a terminal
  const full = chips ? columns * 7.4 : columns, wideOf = (part) => (chips ? chipWidth(part.text) + 35 + 4 + (part.mark ? 17 : 0) : size(part.text) + 1);
  const more = (n) => ({ key: "label:more", text: `+${n} more`, press: { open: "label:more" }, button: chips, tone: "gray", lit: open === "label:more" });
  const wrap = (parts) => {
    const lines = [[]];
    let used = 0;
    for (const part of parts) {
      if (used && used + wideOf(part) > full) { lines.push([]); used = 0; }
      lines.at(-1).push(part);
      used += wideOf(part);
    }
    return lines;
  };
  // the longest titles that still stand on two lines, else the short ones and the calmest as a count
  let wrapped = [26, 20, 16, 10].map((cap) => wrap(items.map((item) => label(item, cap)))).find((lines) => lines.length <= 2);
  let hidden = [];
  for (let keep = items.length - 1; !wrapped && keep >= 0; keep--) {
    const kept = fit(items, keep);
    hidden = items.filter((item) => !kept.includes(item));
    const lines = wrap([...kept.map((item) => label(item, 10)), more(hidden.length)]);
    if (lines.length <= 2) wrapped = lines;
  }
  if (!wrapped?.[0].length) return [];
  const apart = items.find((item) => item.kind === "task");
  const lines = wrapped.map((parts, i) => ({ key: `labels${i || ""}`, labels: true,
    parts: parts.map((part) => (apart && part.key === `label:${idOf(apart)}` && parts[0] !== part ? { ...part, apart: true } : part)) }));

  const opened = items.find((item) => open === `label:${idOf(item)}`);
  const line = (parts) => lines.push({ key: "open", flow: true, ...(chips && { indent: INDENT }), parts });
  if (opened?.group) {
    line([{ text: cutTo(opened.group.map(titleOf).join(", "), columns - 16) }, { key: "dismiss-all", text: "Dismiss all", button: true, tone: "gray", press: { dismiss: opened.group.map((r) => r.id) } }]);
  } else if (opened) {
    const r = opened.row, failed = r.state === "failed";
    // `end`: not part of the words' width; a `flow` line draws them right after the words
    const acts = failed ? [whyButton(r), dismissButton(r)].map((a) => ({ ...a, end: true })) : [];
    const time = timeText(r, true), story = r.story ? cells([r.story]) : 0, title = titleOf(r);
    // the title gives way; the command's text takes what it leaves
    // a button's own width: its picture in an app, `[ label ]` in a terminal
    const button = (a) => (chips ? (chipWidth(a.text) + 18) / 7.4 : size(a.text) + 4);
    const beside = cells([time]) + story + acts.reduce((n, a) => n + button(a), 0) + INDENT + 5;
    // the title gives way first: an agent's down to a word, a command's keeps more, its text is long
    const said = detailText(r, Math.max(10, columns - beside - Math.min(cells([title]), r.kind === "task" ? 20 : 8)));
    const w = Math.max(8, Math.min(cells([title]) * 1.04 + 1, columns - beside - cells([said])));
    line([{ w, text: cutTo(title, w / 1.04 - 0.01), bold: true }, ...(r.story ? [{ text: r.story, dim: true }] : []), { text: time, color: colourOf(r), dim: !colourOf(r) }, { text: said, dim: true }, ...acts]);
  } else if (open === "label:more" && hidden.length) {
    // short names, so that many fit: the role and the story, without one the title
    const names = hidden.map((item) => (item.group ? nameOf(item) : [item.kind === "task" ? "" : item.row.role.name, item.row.story || cut(titleOf(item.row), 18)].filter(Boolean).join(" ")));
    line([{ text: cutTo(names.join(", "), columns - 4), dim: true }]);
  }
  return lines;
}
