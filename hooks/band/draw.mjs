// The section's lines (#1197, docs/specs/menu-section.md; agents band #937): render() turns Claude Code's agent reports into
// lines of parts (column width in cells, text, colour, icon, what a press does) for every surface; null for nothing to show or
// any error. register.tsx only puts the parts on screen.
import { rowsOf, headOf, clean, cut, TONES } from "./rows.mjs";
import { ROLE_ICONS, STATE_ICONS } from "./icons.mjs";
import { pageOf } from "./pages.mjs";
import { compactLines } from "./compact.mjs";
import { STATE_WORDS, timeText, sentence } from "./sentences.mjs";
import { chipWidth } from "./letters.mjs";

// The status line marks the rows of its agents with this (scripts/hooks/statusline.js AGENT_MARK); the band draws them itself and cuts them
const AGENT_MARK = "\x1b[22;55m";
export const cutAgentRows = (text) => String(text).split("\n").filter((line) => !line.startsWith(AGENT_MARK)).join("\n");

/** ui.scroll reports the whole tree. Keep adding overflow for this maxRows; a resize (or module reload) starts afresh. */
export function scrollCorrection(previous, maxRows, report = {}) {
  const over = previous && previous.maxRows === maxRows ? previous.over : 0;
  const extra = Number.isFinite(report.contentRows) && Number.isFinite(report.bodyRows) ? Math.max(0, report.contentRows - report.bodyRows) : 0;
  return { maxRows, over: over + extra };
}

// state: [terminal mark, icon, theme colour]
const MARKS = { failed: ["✗", "x", "error"], long: ["!", "clock", "warning"], wait: ["…", "hourglass"], run: ["●", "dot"], stopped: ["■", "square"], done: ["✓", "check", "success"] };
const ICON_TONES = { error: "red", warning: "yellow", success: "green" };
export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const plain = (s) => clean(s).replace(/[<>]/g, "");
const size = (text) => [...text].length;
const widest = (texts) => Math.max(0, ...texts.map(size));

/** A 14 px icon in the tone's colour of a dark and a light app */
export function iconSvg(path, tone, box, filled = false) {
  const [dark, , light] = TONES[tone] || TONES.gray;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 ${box} ${box}"><style>svg{color:${dark}}@media(prefers-color-scheme:light){svg{color:${light}}}</style><path d="${esc(path)}" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="${box / 8}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
const stateSvg = (icon, color) => iconSvg(STATE_ICONS[icon][0], ICON_TONES[color] || "gray", 12, STATE_ICONS[icon][1]);

function build(entries, now, view) {
  const terminal = view.surface === "terminal", words = view.surface === "vscode" || view.surface === "mobile";
  const columns = view.width || 80;
  const wide = terminal ? columns >= 115 : columns * 8 >= 760;
  const titles = view.titles || {}, dismissed = new Set(view.dismissed || []);
  const all = rowsOf(entries, now).filter((r) => !dismissed.has(r.id)).map((r) => ({ ...r, role: { ...r.role, name: plain(r.role.name) } }));
  if (!all.length) return null;
  const titleOf = (r) => plain(titles[r.story?.slice(1)] || r.title);
  const tasks = all.filter((r) => r.kind === "task" && r.state === "run");
  const rows = all.filter((r) => !tasks.includes(r));
  const alt = `${headOf(all)}. ${all.map((r) => sentence(r, titleOf(r))).join("; ")}`;
  // no reason of a failure is stored: the row asks Claude, with the role, the job and the story
  const whyButton = (r) => ({ key: `why:${r.id}`, text: "Ask why", button: true, end: true,
    press: { why: `Why did the ${r.role.name} fail? Job: "${cut(plain(r.title).replace(/["“”„]/g, "'"), 200)}"${r.story ? ` (story ${plain(r.story)})` : ""}. Answer briefly and change nothing.` } });
  const stateOf = (state, text = STATE_WORDS[state]) => {
    const [sign, mark, color] = MARKS[state];
    // `icon` and `tone`: the same picture where the part is a button's chip
    const [path, filled] = STATE_ICONS[mark] || [];
    return { text: terminal ? `${sign} ${text}` : text, color, dim: !color, ...(terminal || words ? {} : { svg: stateSvg(mark, color), alt: mark, icon: { path, filled, box: 12 }, tone: ICON_TONES[color] || "gray" }) };
  };
  const roleOf = (r) => ({ text: r.role.name, color: `#${r.role.term.map((n) => n.toString(16).padStart(2, "0")).join("")}`,
    ...(terminal || words ? {} : { svg: iconSvg(ROLE_ICONS[r.role.icon], r.role.tone, 20), alt: r.role.icon, icon: { path: ROLE_ICONS[r.role.icon], box: 20 }, tone: r.role.tone }) });
  // a cell of an app is as wide as a digit; the table is for bold letters at 12 px: at the app's size they are up to 4 % wider (#1207)
  const icon = terminal ? 0 : 2.9, spare = terminal ? 0 : 1.3;
  const cells = (texts) => (terminal ? widest(texts) : Math.ceil((10.4 * Math.max(0, ...texts.map(chipWidth)) / chipWidth("0"))) / 10);
  const cutTo = (text, room) => {
    let letters = terminal ? room : Math.min(size(text), Math.ceil(room * 2.5)); // the narrowest letter is under half a digit
    while (!terminal && letters > 1 && cells([cut(text, letters)]) > room) letters--;
    return cut(text, letters);
  };
  if (view.compact) return { lines: compactLines(rows, tasks, titleOf, { open: view.open, wide, columns, chips: !terminal, cells: terminal || words ? undefined : cells, cutTo, icon, whyButton, stateOf, roleOf }), page: 0, pages: 1, alt };
  // a place of maxRows also holds the frame, the button row, the last line and another plugin's line
  const places = Number.isFinite(view.maxRows) ? Math.max(1, Math.min(4, view.maxRows - (view.over || 0) - 4)) : 4;
  const page = pageOf(rows, { page: view.page, open: view.open, size: places });

  const singles = page.items.filter((i) => i.row).map((i) => i.row);
  const groupState = (n) => stateOf("failed", `${n} failed`);
  const col = {
    state: Math.max(terminal ? 13 : cells(["Standing by"]), cells(page.items.map((i) => (i.group ? groupState(i.group.length) : stateOf(i.row.state)).text))) + icon,
    story: wide && singles.some((r) => r.story) ? cells(singles.map((r) => r.story || "")) + spare : 0,
    role: cells(singles.map((r) => r.role.name)) + icon,
    time: cells(singles.filter((r) => r.state !== "failed").map((r) => timeText(r, wide))),
  };
  const inner = Math.max(20, columns - (terminal ? 4 : 3));
  // the title gives way: whatever sign, the other columns, the gaps and Dismiss leave, at least 8
  const fixed = 1 + col.state + col.story + col.role + Math.max(col.time, ...singles.filter((r) => r.state === "failed").map((r) => cells([timeText(r, wide)]) + (terminal ? 12 : 9))) + (col.story ? 5 : 4);
  // an app gives a short title the sheet's 32 cells too, so the columns stand apart
  col.title = Math.min(Math.max(terminal ? 0 : 32, cells(singles.map(titleOf)) + spare), Math.max(8, inner - fixed));

  const sign = (id, open) => ({ w: 1, key: `sign:${id}`, text: open ? "⌄" : "›", press: { open: id } });
  const rowLine = (r, open) => {
    const button = r.state === "failed" ? [{ key: `dismiss:${r.id}`, text: "Dismiss", press: { dismiss: [r.id] }, button: true, end: true }] : [];
    if (words) return { key: r.id, id: r.id, parts: [{ key: `title:${r.id}`, text: sentence(r, titleOf(r)), press: { open: r.id } }, ...button] };
    return { key: r.id, id: r.id, parts: [
      sign(r.id, open),
      { w: col.state, ...stateOf(r.state) },
      { w: col.title, key: `title:${r.id}`, text: cutTo(titleOf(r), col.title), bold: true, press: { open: r.id } },
      ...(col.story ? [{ w: col.story, text: r.story || "", dim: true }] : []),
      { w: col.role, ...roleOf(r) },
      { w: r.state === "failed" ? undefined : col.time, text: timeText(r, wide), color: r.state === "long" ? "warning" : undefined, dim: r.state !== "long" },
      ...button,
    ] };
  };
  const groupLine = (group, open) => {
    const names = group.map(titleOf).join(", ");
    if (words) return { key: "group", parts: [{ key: "title:group", text: `${group.length} failed: ${names}`, press: { open: "group" } }] };
    return { key: "group", parts: [sign("group", open), { w: col.state, ...groupState(group.length) }, { key: "title:group", text: cut(names, Math.max(8, inner - col.state - 3)), bold: true, press: { open: "group" } }] };
  };
  const detail = (r, asked = 0) => {
    const failed = r.state === "failed";
    const rest = wide ? r.model && `Model: ${plain(r.model)}` : r.story && `Story ${plain(r.story)}`;
    // a failed row: "Reason not known." before and "Ask why" after; narrow has its time where the job stands
    const taken = (rest ? size(rest) + 1 : 0) + (failed ? 31 : 0) + asked;
    const job = failed && !wide ? r.time && `Ran ${r.time}.` : cut(`Job: ${plain(r.title)}`, Math.max(12, inner - col.state - 3 - taken));
    const texts = [failed && "Reason not known.", job, rest].filter(Boolean);
    return [{ w: col.state + 2, text: "" }, ...texts.map((text) => ({ text, dim: true })), ...(failed ? [whyButton(r)] : [])];
  };

  const buttons = [];
  const button = (key, text, press) => buttons.push({ key, text, press, button: true, end: true });
  const asked = () => buttons.reduce((n, b) => n + size(b.text) + 5, 0);
  const waiting = !page.page && !page.expanded && tasks.length > 0;
  if (page.back) button("back", terminal ? page.back : `‹ ${page.back}`, { page: page.page - 1 });
  const failures = page.expanded && page.items.find((i) => i.group);
  if (failures) button("dismiss-all", "Dismiss all", { dismiss: failures.group.map((r) => r.id) });
  if (page.more) {
    // the calmer counts go where a row's detail or the background tasks need the line
    const room = inner - asked() - (waiting || page.opened === page.items.length - 1 ? 36 : 0);
    const more = size(page.more) + 5 > room ? `${page.more.split(", ")[0]}…` : page.more;
    button("more", terminal ? more : `${more} ›`, { page: page.next });
  }

  const lines = [];
  let below = null;
  page.items.forEach((item, i) => {
    const open = i === page.opened;
    lines.push(item.group ? groupLine(item.group, page.expanded) : rowLine(item.row, open));
    if (!open || !item.row) return;
    if (i === page.items.length - 1) below = detail(item.row, asked());
    else lines.push({ key: `detail:${item.row.id}`, parts: detail(item.row) });
  });
  for (let i = 0; i < page.blank; i++) lines.push({ key: `blank:${i}`, parts: [{ text: " " }] });

  let left = below || [];
  if (!below && waiting) {
    const count = `${tasks.length} background`;
    const names = inner - size(count) - 6 - asked();
    left = [{ text: terminal ? `  » ${count}` : count, dim: true, ...(terminal ? {} : { svg: stateSvg("run"), alt: "background" }) }, { text: cut(tasks.map(titleOf).join(", "), Math.max(8, names)) }];
  }
  if (left.length || buttons.length) lines.push({ key: "last", parts: [...left, ...buttons] });

  return { lines, page: page.page, pages: page.pages, alt };
}

/**
 * entries (Claude Code's reports, see test/unit/agents-band.test.js), now (ms), view { surface, width: bodyColumns, open: row id or
 * "group" or a compact label, compact, page, maxRows, over, dismissed: ids, titles: { story number: short title } } -> null | { lines, page, pages, alt }
 */
export function render(entries, now, view) {
  try { return view && typeof view === "object" ? build(entries, now, view) : null; } catch { return null; }
}
