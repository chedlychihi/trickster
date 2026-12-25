// The section's lines (#1197, docs/specs/menu-section.md; #1258, docs/specs/section-by-kind.md): render() turns Claude
// Code's agent reports into lines of parts (column width in cells, text, colour, icon, what a press does) for every surface;
// null for nothing to show or any error. register.tsx only puts the parts on screen.
import { rowsOf, headOf, clean, cut, TONES } from "./rows.mjs";
import { ROLE_ICONS, STATE_ICONS } from "./icons.mjs";
import { pageOf } from "./pages.mjs";
import { compactLines } from "./compact.mjs";
import { STATE_WORDS, timeText, sentence } from "./sentences.mjs";
import { chipWidth } from "./letters.mjs";
import { storyOf } from "./work.mjs";

// The status line marks the rows of its agents with this (scripts/hooks/statusline.js AGENT_MARK); the band draws them itself and cuts them
const AGENT_MARK = "\x1b[22;55m";
export const cutAgentRows = (text) => String(text).split("\n").filter((line) => !line.startsWith(AGENT_MARK)).join("\n");

/** ui.scroll reports the whole tree. Keep adding overflow for this maxRows; a resize (or module reload) starts afresh. */
export function scrollCorrection(previous, maxRows, report = {}) {
  const over = previous && previous.maxRows === maxRows ? previous.over : 0;
  const extra = Number.isFinite(report.contentRows) && Number.isFinite(report.bodyRows) ? Math.max(0, report.contentRows - report.bodyRows) : 0;
  return { maxRows, over: over + extra };
}

const M = 60000;
// state: [terminal mark, icon, theme colour]
const MARKS = { failed: ["✗", "x", "error"], long: ["!", "clock", "warning"], wait: ["…", "hourglass"], stopped: ["■", "square"], done: ["✓", "check", "success"] };
const ICON_TONES = { error: "red", warning: "yellow", success: "green" };
export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const plain = (s) => clean(s).replace(/[<>]/g, "");
const size = (text) => [...text].length;
const widest = (texts) => Math.max(0, ...texts.map(size));
const hex = (rgb) => `#${rgb.map((n) => n.toString(16).padStart(2, "0")).join("")}`;
const KIND = { agent: ["agents", "robot"], task: ["commands", "run"] };

/** A 14 px icon in the tone's colour of a dark and a light app */
export function iconSvg(path, tone, box, filled = false) {
  const [dark, , light] = TONES[tone] || TONES.gray;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 ${box} ${box}"><style>svg{color:${dark}}@media(prefers-color-scheme:light){svg{color:${light}}}</style><path d="${esc(path)}" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="${box / 8}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
const stateSvg = (icon, color) => iconSvg(STATE_ICONS[icon][0], ICON_TONES[color] || "gray", 12, STATE_ICONS[icon][1]);

/** The progress bar: the share of the usual time, amber when taking long */
function barSvg(px, share, late) {
  const colours = (track, done, amber) => `.t{fill:${track}}.f{fill:${late ? amber : done}}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="8" viewBox="0 0 ${px} 8"><style>${colours("#48494f", "#b9bcc4", "#d9ab2b")}@media(prefers-color-scheme:light){${colours("#d9dade", "#6b6e76", "#b8860b")}}</style><rect class="t" width="${px}" height="8" rx="4"/><rect class="f" width="${Math.max(8, Math.round(px * share))}" height="8" rx="4"/></svg>`;
}

/** How far a working row is against its usual time, 0 to 1; null without one */
export const shareOf = (r) => (r.state === "long" ? 1 : r.state === "run" && r.usual && r.shown >= 1 ? Math.min(1, r.took / (r.usual * M)) : null);

function build(entries, now, view) {
  const terminal = view.surface === "terminal", words = view.surface === "vscode" || view.surface === "mobile";
  const columns = view.width || 80;
  const wide = terminal ? columns >= 115 : columns * 8 >= 760;
  const titles = view.titles || {}, dismissed = new Set(view.dismissed || []);
  const all = rowsOf(entries, now, view.usual).filter((r) => !dismissed.has(r.id)).map((r) => {
    const id = r.refs ? storyOf(r.refs, titles, view.prs) : null;
    return { ...r, role: { ...r.role, name: plain(r.role.name) }, command: plain(r.command), story: r.refs ? (id ? `#${id}` : null) : r.story };
  });
  if (!all.length) return null;
  const titleOf = (r) => plain(titles[r.story?.slice(1)] || r.title) || (r.kind === "task" ? "Background command" : "");
  const alt = `${headOf(all)}. ${all.map((r) => sentence(r, titleOf(r))).join("; ")}`;

  // no reason of a failure is stored: the row asks Claude, with the role, the job and the story; never a command's text
  const whyButton = (r) => ({ key: `why:${r.id}`, text: "Ask why", button: true, tone: "gray",
    press: { why: `Why did the ${r.kind === "task" ? "background command" : r.role.name} fail? Job: "${cut((plain(r.title) || "Background command").replace(/["“”„]/g, "'"), 200)}"${r.story ? ` (story ${plain(r.story)})` : ""}. Answer briefly and change nothing.` } });
  const dismissButton = (r) => ({ key: `dismiss:${r.id}`, text: "Dismiss", button: true, tone: "gray", press: { dismiss: [r.id] } });
  // in an app the name has its icon's colour; a terminal keeps its own
  const roleOf = (r) => ({ text: r.role.name, color: terminal || words ? hex(r.role.term) : TONES[r.role.tone][0],
    ...(terminal || words ? {} : { svg: iconSvg(ROLE_ICONS[r.role.icon], r.role.tone, 20), alt: r.role.icon, icon: { path: ROLE_ICONS[r.role.icon], box: 20 }, tone: r.role.tone }) });
  // a cell of an app is as wide as a digit; the table is for bold letters at 12 px: at the app's size they are up to 4 % wider (#1207)
  const icon = terminal ? 0 : 2.9, spare = terminal ? 0 : 1.3;
  const cells = (texts) => (terminal ? widest(texts) : Math.ceil((10.4 * Math.max(0, ...texts.map(chipWidth))) / chipWidth("0")) / 10);
  const cutTo = (text, room) => {
    let letters = terminal ? room : Math.min(size(text), Math.ceil(room * 2.5)); // the narrowest letter is under half a digit
    while (!terminal && letters > 1 && cells([cut(text, letters)]) > room) letters--;
    return cut(text, letters);
  };
  const colourOf = (r) => (r.state === "failed" || r.state === "long" || r.state === "done" ? MARKS[r.state][2] : undefined);
  /** The quiet words of an opened row: how long and which model, or how long and the command's own text */
  const detailText = (r, room) => {
    const ran = r.took === null ? "" : `Ran ${r.time}`;
    const usually = !wide && r.usual && r.shown > r.usual && r.state !== "failed" ? `usually ${r.usual}` : "";
    if (r.kind === "task") return cutTo([[ran, usually].filter(Boolean).join(", "), r.command].filter(Boolean).join(": "), room);
    return cutTo([ran, usually, r.model ? plain(r.model) : ""].filter(Boolean).join(", "), room);
  };

  if (view.compact) return { lines: compactLines(all, titleOf, { open: view.open, wide, columns, chips: !terminal, cells, cutTo, detailText, whyButton, dismissButton, colourOf }), page: 0, pages: 1, alt };

  // a place of maxRows also holds the frame, the button row and another plugin's line
  const places = Number.isFinite(view.maxRows) ? Math.max(2, Math.min(5, view.maxRows - (view.over || 0) - 3)) : 5;
  const page = pageOf(all, { page: view.page, open: view.open, lines: places, keep: view.keep ?? null });

  const rows = page.items.filter((i) => i.row).map((i) => i.row);
  const groups = page.items.filter((i) => i.group);
  const whoName = (item) => `${item.group.length} ${KIND[item.kind][0]}`;
  const inner = Math.max(20, columns - (terminal ? 4 : 3));
  // fixed columns, the same calm and in trouble: the role, the bar's place, the words beside it
  const who = terminal ? 18 : cells(["Security reviewer"]) + icon;
  const slot = terminal ? (wide ? 6 : 4) : wide ? 7 : 4;
  // one width per size, so bar and time stand still when a row opens or a time gets longer
  // shortcut: a narrow section widens for "Standing by N min", else every title there loses 6 cells for a rare state
  const said = cells([...(wide ? ["25 min, usually 10", "1 h 05, usually 45", "50 of about 70 min", "Standing by 59 min"] : ["Failed 02:14", "13 of 20 min"]), ...rows.map((r) => timeText(r, wide))]);
  // the letter table is for 12 px: the app's words are up to 4 % wider
  const spoken = terminal ? Math.max(wide ? 18 : 12, said) : Math.ceil(said * 10.5) / 10;
  const fit = (text, room) => cutTo(text, terminal ? room : room / 1.04 - 0.01);
  const number = rows.some((r) => r.story) ? cells(rows.map((r) => r.story || "")) + spare : 0;
  // three cells are gaps and padding: role to title, title to progress, inside the progress column
  const room = inner - who - slot - spoken - (number ? number + 1 : 0) - 3;
  const contents = cells(rows.map(titleOf)) * (terminal ? 1 : 1.04) + spare;
  // the title gives way; an app gives a short one the sheet's 32 cells, so title and progress stand apart
  const column = (buttons) => Math.min(Math.max(terminal ? 0 : 32, contents), Math.max(buttons ? 4 : 8, room - buttons));
  const BUTTONS = terminal ? 24 : 19; // Ask why, Dismiss and the gap before each

  const progress = (r, state = r.state) => {
    const share = state === "failed" ? null : shareOf(r);
    const mark = state === "failed" || state === "wait" || state === "stopped" || state === "done" || (state === "long" && !wide) ? MARKS[state] : null;
    const text = r ? timeText(r, wide) : "Failed";
    const color = r ? colourOf(r) : "error";
    if (terminal) {
      const full = share === null ? 0 : Math.max(1, Math.round(share * slot));
      const sign = mark ? mark[0] : share === null ? "" : "█".repeat(full) + "░".repeat(slot - full);
      return [{ w: slot, text: sign, color, dim: !color, end: true, right: true }, { w: spoken, text, color, dim: !color, end: true }];
    }
    const px = wide ? 52 : 30;
    const drawn = words ? {} : mark ? { svg: stateSvg(mark[1], mark[2]), alt: mark[1] }
      : share === null ? {} : { svg: barSvg(px, share, state === "long"), alt: `${Math.round(share * 100)} %`, svgW: px, svgH: 8 };
    return [{ w: slot + spoken + 1, slot, ...drawn, text, color, dim: !color, end: true }];
  };
  const failedGroup = () => {
    if (terminal) return [{ w: slot, text: MARKS.failed[0], color: "error", end: true, right: true }, { w: spoken, text: "Failed", color: "error", end: true }];
    return [{ w: slot + spoken + 1, slot, svg: stateSvg("x", "error"), alt: "x", text: "Failed", color: "error", end: true }];
  };

  const rowLine = (r, grouped) => {
    const acts = grouped ? [whyButton(r), dismissButton(r)] : [];
    if (words) return { key: r.id, id: r.id, parts: [{ key: `title:${r.id}`, text: sentence(r, titleOf(r)), press: { open: r.id } }, ...acts] };
    // a row of an opened group has its buttons right after its number
    const w = acts.length ? Math.min(column(BUTTONS), cells([titleOf(r)]) + spare) : column(0);
    return { key: r.id, id: r.id, parts: [
      { ...roleOf(r), w: who, text: cutTo(r.role.name, who - icon + 0.01) },
      { w, key: `title:${r.id}`, text: fit(titleOf(r), w), bold: true, press: { open: r.id } },
      ...(r.story ? [{ text: r.story, dim: true, join: true, room: number + (terminal ? 1 : 0) }] : []), // a terminal has no spare cell for the gap
      ...acts,
      ...progress(r),
    ] };
  };
  const groupLine = (item) => {
    const names = item.group.map(titleOf).join(", ");
    const key = `title:${item.key}`, press = { open: item.key };
    if (words) return { key: item.key, parts: [{ key, text: `${whoName(item)} failed: ${names}`, press }] };
    const [word, mark] = [whoName(item), KIND[item.kind][1]];
    const w = Math.max(8, room + (number ? number + 1 : 0));
    return { key: item.key, parts: [
      { w: who, text: word, color: hex(TONES.gray[4]), ...(terminal ? {} : { svg: iconSvg(ROLE_ICONS[mark], "gray", 20), alt: mark }) },
      { w, key, text: fit(names, w), bold: true, press },
      ...failedGroup(),
    ] };
  };
  const detail = (r) => {
    const failed = r.state === "failed";
    return { key: `detail:${r.id}`, parts: [{ w: who, text: "" }, { text: detailText(r, Math.max(12, inner - who - 1 - (failed ? BUTTONS : 0))), dim: true }, ...(failed ? [whyButton(r), dismissButton(r)] : [])] };
  };

  const lines = [];
  let kind = null;
  for (const item of page.items) {
    const line = item.group ? groupLine(item) : rowLine(item.row, item.grouped);
    // commands stand apart from the agents above them
    if (kind === "agent" && item.kind === "task") line.apart = true;
    kind = item.kind;
    lines.push(line);
    if (item === page.opened) lines.push(detail(item.row));
  }
  for (let i = 0; i < page.blank; i++) lines.push({ key: `blank:${i}`, parts: [{ text: " " }] });

  const buttons = [];
  const button = (key, text, press) => buttons.push({ key, text, press, button: true, ...(key === "dismiss-all" && { tone: "gray" }) });
  const held = page.expanded?.key ?? page.opened?.row.id ?? view.open;
  if (page.back) button("back", terminal ? page.back : `‹ ${page.back}`, { page: page.page - 1, open: held });
  if (page.expanded && page.items.includes(page.expanded)) {
    const { group } = page.expanded;
    const all = group.every((r) => rows.includes(r));
    button("dismiss-all", all ? "Dismiss all" : `Dismiss all ${group.length}`, { dismiss: group.map((r) => r.id) });
  }
  if (page.more) {
    const left = inner - who - buttons.reduce((n, b) => n + size(b.text) + 5, 0);
    const more = size(page.more) + 5 > left ? `${page.more.split(", ")[0]}…` : page.more;
    button("more", terminal ? more : `${more} ›`, { page: page.next, open: held });
  }
  if (buttons.length) lines.push({ key: "last", parts: [{ w: who, text: "" }, ...buttons] });

  return { lines, page: page.page, pages: page.pages, alt };
}

/**
 * entries (Claude Code's reports, see test/unit/agents-band.test.js), now (ms), view { surface, width: bodyColumns, open: row id,
 * "group", "group:tasks" or a compact label, compact, page, maxRows, over, keep: rows under a question, dismissed: ids, titles:
 * { story number: short title }, prs: { pull request: story }, usual: the store's `usual` } -> null | { lines, page, pages, alt }
 */
export function render(entries, now, view) {
  try { return view && typeof view === "object" ? build(entries, now, view) : null; } catch { return null; }
}
