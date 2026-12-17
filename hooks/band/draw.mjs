// The agents band's drawing (#937, docs/specs/agents-band.md): render() turns Claude Code's agent reports into a picture (svg) for the
// apps or text for a terminal; null for nothing to show or any error. A label is <g data-agent>, a Details row <g data-row>.
import { rowsOf, headOf, clean, cut, TONES } from "./rows.mjs";
import { ROLE_ICONS, STATE_ICONS } from "./icons.mjs";
import { termLines } from "./term.mjs";

// The status line marks the rows of its agents with this (scripts/hooks/statusline.js AGENT_MARK); the band draws them itself and cuts them
const AGENT_MARK = "\x1b[22;55m";
export const cutAgentRows = (text) => String(text).split("\n").filter((line) => !line.startsWith(AGENT_MARK)).join("\n");

const WIDE = { a: .51, b: .59, c: .46, d: .59, e: .52, f: .31, g: .59, h: .57, i: .24, j: .24, k: .5, l: .24, m: .86, n: .57, o: .59, p: .59, q: .59, r: .35, s: .42, t: .34, u: .57, v: .48, w: .72, x: .46, y: .48, z: .45, " ": .27, ".": .22, "'": .23 };
// shortcut: Segoe UI letter widths as a share of the size, a letter not listed counts as a digit; good to a few pixels, upgrade if a surface measures text
const tw = (text, size = 12) => [...text].reduce((sum, c) => sum + (WIDE[c] ?? (/[A-Z]/.test(c) ? .66 : .55)), 0) * size;
const fit = (text, px, size) => { if (px < tw("…", size)) return ""; let n = [...text].length; let out = text; while (n > 1 && tw(out, size) > px) out = cut(text, --n); return out; };
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const r1 = (n) => Math.round(n * 10) / 10;

const DARK = ".rg{fill:#252525}.s{fill:#f2f2f2}.tm{fill:#c2c2c2}.hd{fill:#9ea3ac}.wt{color:#d9ab2b}.dn{color:#5abd8c}.cf{fill:#ff8f86}.cft{fill:#2b0906}.ci{color:#2b0906}.cj{color:#e6e6e6}.cs{stroke:#a8a8a8}.cst{fill:#e6e6e6}.bt{fill:#3a3a3a}.bf{fill:#a6a6a6}";
const LIGHT = ".rg{fill:#f1f1ef}.s{fill:#161616}.tm{fill:#4a4a4a}.hd{fill:#62666e}.wt{color:#825d00}.dn{color:#137243}.cf{fill:#b3261e}.cft{fill:#fff}.ci{color:#fff}.cj{color:#2b2b2b}.cs{stroke:#6b6b6b}.cst{fill:#2b2b2b}.bt{fill:#d4d4d0}.bf{fill:#6e6e6e}";
const toneCss = (tones, dark) => [...tones].map((t) => `.g-${t}{fill:${TONES[t][dark ? 1 : 3]}}.x-${t}{color:${TONES[t][dark ? 0 : 2]}}`).join("");
const svgOf = (w, h, tones, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><style>text{font:12px "Segoe UI",system-ui,sans-serif;fill:currentColor}.b{font-weight:600}${DARK}${toneCss(tones, true)}@media(prefers-color-scheme:light){${LIGHT}${toneCss(tones, false)}}</style>${body}</svg>`;

const WORD = { run: "working", done: "done", failed: "failed", stopped: "stopped" };
const icon = (name, x, y, k, cls, extra = "") => `<g ${extra} class="${cls}" transform="translate(${r1(x)} ${r1(y)}) scale(${k})" fill="none" stroke="currentColor" stroke-width="${r1(1.6 / k)}" stroke-linecap="round" stroke-linejoin="round"><path d="${ROLE_ICONS[name]}"/></g>`;
const stateIcon = (name, x, y, cls) => `<g data-state-icon="${name}" class="${cls}" transform="translate(${r1(x)} ${r1(y)})" fill="${STATE_ICONS[name][1] ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="${STATE_ICONS[name][0]}"/></g>`;
const text = (part, x, y, s, cls = "", more = "") => `<text data-part="${part}" x="${r1(x)}" y="${y}" class="${cls}" ${more}>${esc(s)}</text>`;

/** The state at x (left edge), baseline y: [svg, width]. `long`: the words of Details; a label has none for running and waiting */
function stateBit(row, x, y, long) {
  const { state } = row;
  if (state === "run") {
    if (!long) return ["", 0];
    if (row.usual) {
      const word = `usually ${row.usual} min`, bar = 60, wd = tw(word);
      return [`${text("state", x, y, word, "tm")}<rect class="bt" x="${r1(x + wd + 8)}" y="${y - 8}" width="${bar}" height="5" rx="2.5"/><rect class="bf" x="${r1(x + wd + 8)}" y="${y - 8}" width="${r1(Math.max(5, bar * (row.part ?? 0)))}" height="5" rx="2.5"/>`, wd + 8 + bar];
    }
    return [`<circle cx="${r1(x + 3)}" cy="${y - 4}" r="3" class="x-${row.role.tone}" fill="currentColor"/>${text("state", x + 10, y, "working", "tm")}`, 10 + tw("working")];
  }
  const word = state === "wait" ? "waits for its own work" : WORD[state];
  const ic = { wait: "hourglass", done: "check", failed: "x", stopped: "square" }[state];
  if (state === "wait" || state === "done") return [`${stateIcon(ic, x, y - 10, state === "wait" ? "wt" : "dn")}${text("state", x + 16, y, word, `b ${state === "wait" ? "wt" : "dn"}`)}`, 16 + tw(word)];
  const w = 3 + 11 + 3 + tw(word) + 4, filled = state === "failed";
  return [`<rect data-chip="${filled ? "filled" : "outlined"}" class="${filled ? "cf" : "cs"}" ${filled ? "" : 'fill="none" stroke-width="1"'} x="${r1(x)}" y="${y - 13}" width="${r1(w)}" height="18" rx="5"/>${stateIcon(ic, x + 3, y - 10, filled ? "ci" : "cj")}${text("state", x + 17, y, word, `b ${filled ? "cft" : "cst"}`)}`, w];
};

/** One label: [svg, width]; `cap` cuts the job of a label without a story (0: leaves it out) */
function label(item, x, y, line, cap) {
  const { row } = item, t = row.role.tone;
  const what = item.count ? (item.count > 1 ? (cap >= 18 ? `${item.count} background tasks` : `${item.count} tasks`) : cut(row.title, cap || 10)) : row.story || (cap ? cut(row.title, cap) : "");
  let cx = 26, body = icon(row.role.icon, 6, 6, .7, `x-${t}`, `data-icon="${row.role.icon}"`);
  if (!item.count) { body += text("role", cx, 17.5, row.role.name, `b x-${t}`); cx += tw(row.role.name, 12.3) + 4; }
  if (what) { body += text(row.story && !item.count ? "story" : "job", cx, 17.5, what, row.story && !item.count ? "b s" : "s"); cx += tw(what) + 8; }
  let end;
  if (row.state === "run" || row.state === "wait") end = row.time ? [text("time", cx, 17.5, row.time, "tm"), tw(row.time)] : ["", -8];
  else end = stateBit(row, cx, 17.5, false);
  return [`<g data-agent="${esc(row.id)}" data-state="${row.state}" data-line="${line}" transform="translate(${r1(x)} ${line * 32})"><rect class="g-${t}" width="${r1(cx + end[1] + 4)}" height="26" rx="7"/>${body}${end[0]}</g>`, cx + end[1] + 4];
}

/** The thin band: tasks are one label; at most two lines; the richest cut of the jobs that still shows three labels (or all) wins */
function thin(rows, width) {
  const items = [];
  for (const row of rows) {
    if (row.kind !== "task") items.push({ row });
    else if (items.some((i) => i.count)) items.find((i) => i.count).count++;
    else items.push({ row, count: 1 });
  }
  let best = null;
  for (const cap of [20, 10, 0]) {
    const placed = []; let x = 0, line = 0;
    for (const item of items) {
      let [svg, w] = label(item, 0, 0, line, cap);
      if (x && x + w > width) { line++; x = 0; [svg, w] = label(item, 0, 0, line, cap); }
      if (line > 1) break;
      placed.push({ svg: svg.replace('translate(0 ', `translate(${r1(x)} `), x, w, line });
      x += w + 4;
    }
    if (!best || placed.length > best.length) best = placed;
    if (placed.length >= Math.min(items.length, 3)) { best = placed; break; }
  }
  const hidden = items.length - best.length, last = best[best.length - 1];
  let body = best.map((p) => p.svg).join(""), lines = last.line + 1, mx = last.x + last.w + 8;
  if (hidden) {
    const more = `+${hidden} more`;
    if (mx + tw(more) > width) { lines++; mx = 2; }
    body += text("more", mx, (lines - 1) * 32 + 17.5, more, "hd");
  }
  return { body, height: lines * 32 - 6, items, hidden };
}

/** The state of a Details row with its text ending exactly at `right` (text-anchor end); the icon, chip and bar sit by the estimated width */
function stateRight(row, right, y) {
  const w = stateBit(row, 0, y, true)[1], end = (part, s, cls) => text(part, right, y, s, cls, 'text-anchor="end"');
  const chip0 = row.state === "failed" || row.state === "stopped", [svg] = stateBit(row, right - w - (chip0 ? 6 : 5), y, true), word = /data-part="state"[^>]*>([^<]*)</.exec(svg)?.[1] ?? "";
  const plain = svg.replace(/<text data-part="state"[^>]*>[^<]*<\/text>/, "");
  const cls = /data-part="state" x="[^"]*" y="[^"]*" class="([^"]*)"/.exec(svg)?.[1] ?? "";
  const chip = row.state === "failed" || row.state === "stopped";
  const at = row.usual && row.state === "run" ? right - 68 : chip ? right - 8 : right;
  return plain + end("state", word.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'"), cls).replace(`x="${r1(right)}"`, `x="${r1(at)}"`);
}

const PX = { row: 20, other: 40, buttons: 28, head: 24, rich: 48, gap: 6, compact: 26, smallGap: 4 };
/** ui.scroll reports the whole tree. Keep adding overflow for this maxRows; a resize (or module reload) starts afresh. */
export function scrollCorrection(previous, maxRows, report = {}) {
  const over = previous && previous.maxRows === maxRows ? previous.over : 0;
  const extra = Number.isFinite(report.contentRows) && Number.isFinite(report.bodyRows) ? Math.max(0, report.contentRows - report.bodyRows) : 0;
  return { maxRows, over: over + extra };
}

function compactRow(row, width, y) {
  const t = row.role.tone, right = width - 10, word = row.state === "run" ? "" : row.state === "wait" ? "waits" : WORD[row.state];
  const stateEnd = right - (row.time ? tw(row.time) + 10 : 0), jobEnd = stateEnd - (word ? tw(word) + 10 : 0);
  let x = 32, body = icon(row.role.icon, 10, 6, .7, `x-${t}`, `data-icon="${row.role.icon}"`);
  const role = fit(row.role.name, Math.min(130, width / 4));
  body += text("role", x, 17.5, role, `b x-${t}`); x += tw(role, 12.3) + 8;
  if (row.story) { const story = fit(row.story, Math.min(100, Math.max(0, jobEnd - x - 12))); body += text("story", x, 17.5, story, `b x-${t}`); x += tw(story) + 8; }
  body += text("job", x, 17.5, fit(row.title, jobEnd - x - 8), "b s");
  if (word) body += text("state", stateEnd, 17.5, word, row.state === "wait" ? "b wt" : row.state === "done" ? "b dn" : row.state === "failed" ? "b cf" : "b s", 'text-anchor="end"');
  if (row.time) body += text("time", right, 17.5, row.time, "tm", 'text-anchor="end"');
  return `<g data-row="${esc(row.id)}" data-state="${row.state}" transform="translate(0 ${y})"><rect class="rg" width="${width}" height="${PX.compact}" rx="7"/>${body}</g>`;
}

function detail(rows, width, { maxRows, over = 0, page = 0 }) {
  const room = Number.isFinite(maxRows) ? (maxRows - over) * PX.row - PX.other - PX.buttons : Infinity;
  const compact = PX.head + rows.length * (PX.rich + PX.gap) - PX.gap > room;
  const h = compact ? PX.compact : PX.rich, gap = compact ? PX.smallGap : PX.gap, head = room >= PX.head + h ? PX.head : 0;
  const count = Number.isFinite(maxRows) ? Math.max(1, Math.floor((room - head + gap) / (h + gap))) : 5;
  const pages = Math.ceil(rows.length / count), at = Math.max(0, Math.min(pages - 1, Number.isFinite(page) ? Math.floor(page) : 0));
  const narrow = width < 480, shown = rows.slice(at * count, (at + 1) * count);
  let body = head ? text("head", 2, 15, headOf(rows), "b hd") : "";
  shown.forEach((row, i) => {
    const t = row.role.tone, y = head + i * (h + gap);
    if (compact) { body += compactRow(row, width, y); return; }
    let tx = 46, g = `<g data-row="${esc(row.id)}" data-state="${row.state}" transform="translate(0 ${y})"><rect class="rg" width="${width}" height="${h}" rx="8"/><rect class="x-${t}" fill="currentColor" x="0" y="8" width="3" height="${h - 16}" rx="1.5"/>`;
    g += `<rect class="g-${t}" x="10" y="9" width="26" height="26" rx="7"/>${icon(row.role.icon, 16, 15, .7, `x-${t}`, `data-icon="${row.role.icon}"`)}`;
    if (narrow) { g += text("role", tx, 18, row.role.name, `b x-${t}`); tx += tw(row.role.name, 12.3) + 8; }
    if (row.story) { g += `<rect class="g-${t}" x="${tx}" y="5" width="${r1(tw(row.story) + 10)}" height="17" rx="4"/>${text("story", tx + 5, 17.5, row.story, `b x-${t}`)}`; tx += tw(row.story) + 16; }
    const room = width - tx - 12 - (narrow ? 0 : 175);
    g += text("job", tx, 18, fit(narrow ? cut(row.title, 38) : row.title, room, 13), "b s", 'font-size="13"');
    if (narrow) {
      const stateEnd = width - 12 - (row.time ? tw(row.time, 13) + 12 : 0), stateWidth = stateBit(row, 0, 35, true)[1];
      if (row.model) g += text("model", 46, 35, fit(row.model, stateEnd - stateWidth - 60), "tm");
      g += (row.time ? text("time", width - 12, 35, row.time, "b s", 'font-size="13" text-anchor="end"') : "") + stateRight(row, stateEnd, 35);
    } else {
      g += text("role", 46, 35, row.role.name, `b x-${t}`) + (row.model ? `<text x="${r1(46 + tw(row.role.name, 12.3) + 6)}" y="35" class="tm">·</text>${text("model", 46 + tw(row.role.name, 12.3) + 15, 35, row.model, "tm")}` : "");
      g += (row.time ? text("time", width - 12, 18, row.time, "b s", 'font-size="13" text-anchor="end"') : "") + stateRight(row, width - 12, 35);
    }
    body += `${g}</g>`;
  });
  return { body, height: head + shown.length * (h + gap) - gap, hidden: rows.length - shown.length, pages, page: at };
}

const plain = (s) => clean(s).replace(/[<>]/g, "");
const wordsOf = (rows) => rows.map((r) => `${plain(r.role.name)}${r.kind === "task" ? "" : ":"} ${plain(r.story || r.title)}, ${r.state === "run" ? r.time || "working" : r.state === "wait" ? "waits for its own work" : r.state}`.trim()).join("; ");

/** entries (Claude Code's reports, see test/journeys/agents-band.test.js), now (ms), view { surface, width, open } -> null | { kind, ... } */
export function render(entries, now, view) {
  try {
    if (!view || typeof view !== "object") return null;
    const rows = rowsOf(entries, now);
    if (!rows.length) return null;
    if (view.surface === "terminal") return { kind: "text", lines: termLines(rows, Math.max(20, view.width || 80)) };
    const width = Math.max(240, Math.min(720, view.width || 640));
    const tones = new Set(rows.map((r) => r.role.tone));
    const part = view.open ? detail(rows, width, view) : thin(rows, width);
    return { kind: "svg", width, height: part.height, source: svgOf(width, part.height, tones, part.body), alt: `${plain(headOf(rows))}. ${wordsOf(rows)}`, more: part.hidden, ...(view.open ? { pages: part.pages, page: part.page } : {}) };
  } catch {
    return null;
  }
}
