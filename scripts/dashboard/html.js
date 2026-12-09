// The dashboard's HTML pieces: escaping (every text from a story, a fact, a check or an agent goes through esc: agents
// and PR titles write them), the line icons (24 px paths in the text's colour) and the stage colours. Pages are drawn
// on the server, so the browser never builds HTML from story text. Tests: test/phase6-dashboard.test.js.
const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ESCAPES[char]);
const { stageMark, glyphSymbols } = require("./stages");

const PATHS = {
  board: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18M15 3v18"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  play: '<polygon points="7 4 19 12 7 20 7 4" fill="currentColor"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M16 13H8M16 17H8"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  pr: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7M6 9v12"/>',
  branch: '<path d="M6 3v12"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65M22 12.65l-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  out: '<path d="M7 17 17 7M8 7h9v9"/>',
  merge: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/>',
  spark: '<path d="M12 3l1.9 5.8L20 10.7l-6.1 1.9L12 18.4l-1.9-5.8L4 10.7l6.1-1.9z"/>',
  question: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  cal: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  up: '<path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/>',
  dn: '<path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M10.73 5.08a10.74 10.74 0 0 1 11.2 6.57 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-1.44 2.49"/><path d="M14.08 14.16a3 3 0 0 1-4.24-4.24"/><path d="M17.48 17.5a10.75 10.75 0 0 1-15.42-5.15 1 1 0 0 1 0-.7 10.75 10.75 0 0 1 4.45-5.14"/><path d="m2 2 20 20"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  terminal: '<path d="m7 11 2-2-2-2"/><path d="M11 13h4"/><rect width="18" height="18" x="3" y="3" rx="2"/>',
  pointer: '<path d="M9.04 9.69a.5.5 0 0 1 .65-.65l11 4.5a.5.5 0 0 1-.07.95l-4.35 1.04a1 1 0 0 0-.74.74l-1.04 4.35a.5.5 0 0 1-.95.07z"/><path d="M14 4.1 12 6M5.1 8l-2.9-.8M6 12l-1.9 2M7.2 2.2 8 5.1"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  square: '<rect width="18" height="18" x="3" y="3" rx="3"/>',
  checked: '<rect width="18" height="18" x="3" y="3" rx="3"/><path d="m8 12 3 3 5-6"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  stopc: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8"/>',
  risk: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  agent: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2M20 14h2M15 13v2M9 13v2"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  dots: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>',
  bulb: '<path d="M12 3a6 6 0 0 0-3 11.25V16.5h6v-2.25A6 6 0 0 0 12 3zM9.75 20.25h4.5"/>',
};
const ICON_NAMES = Object.freeze(Object.keys(PATHS));
const LINE = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
// The icons a Board card repeats: drawn once in the page (iconSprite), each card points at it, so the first page stays small
const SPRITED = Object.freeze(["agent", "pr", "check", "x", "clock", "stop", "risk", "route", "spark", "wrench", "file", "dots"]);
const iconSprite = () => `<svg data-icon-sprite width="0" height="0" style="position:absolute" aria-hidden="true">${SPRITED.map((name) => `<symbol id="ico-${name}" ${LINE}>${PATHS[name]}</symbol>`).join("")}${glyphSymbols()}</svg>`;
/** A line icon, inline or (`sprite`) pointing at the page's one drawing of it; an unknown name draws an empty box */
function icon(name, size = 16, sprite = false) {
  const px = typeof size === "number" && Number.isFinite(size) && size >= 8 && size <= 64 ? size : 16;
  const drawing = typeof name === "string" && Object.hasOwn(PATHS, name) ? PATHS[name] : "";
  return sprite && SPRITED.includes(name) ? `<svg class="ico" width="${px}" height="${px}" aria-hidden="true"><use href="#ico-${name}"/></svg>`
    : `<svg class="ico" width="${px}" height="${px}" ${LINE} aria-hidden="true">${drawing}</svg>`;
}

// Each stage's colour (the Board's columns, the stepper, the pipeline); an extension stage takes the extension colour
const colourOf = (stage) => stageMark(stage).colour;

const MINUTE = 60000;
/** "just now", "12 min ago", "3 h ago", "2 d ago" */
function ago(iso, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / MINUTE));
  if (!Number.isFinite(minutes)) return "";
  return minutes < 1 ? "just now" : minutes < 60 ? `${minutes} min ago` : minutes < 1440 ? `${Math.floor(minutes / 60)} h ago` : `${Math.floor(minutes / 1440)} d ago`;
}
/** The attributes of a running time or an age: live.js counts the label from `at` itself ("ago", "floor" or rounded minutes) */
const sinceAttrs = (at, as) => `data-since="${esc(at)}"${as ? ` data-as="${as}"` : ""}`;
/** 3 d, 5 h, 20 min: how long something took */
const took = (ms) => (ms >= 1440 * MINUTE ? `${Math.floor(ms / (1440 * MINUTE))} d` : ms >= 60 * MINUTE ? `${Math.floor(ms / (60 * MINUTE))} h` : ms >= MINUTE ? `${Math.floor(ms / MINUTE)} min` : "<1 min");
const pad = (n) => String(n).padStart(2, "0");
/** "7 Nov": day and short month, "" for an invalid date */
const dayLabel = (at) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };
/** A lane's seconds as m:ss */
const laneTime = (seconds) => `${Math.floor((seconds || 0) / 60)}:${pad(Math.round((seconds || 0) % 60))}`;
/** The story's newest check by story id, then by branch; null when none */
const checkOf = (item, state) => state.checks.find((one) => one.story === item.id || (one.branch && one.branch === item.link?.branch)) || null;
/** The GitHub pull URL for "owner/name" and a PR number; "" for a repo or number that is not plain (the caller draws text) */
const githubPrUrl = (repo, pr) => (/^[\w.-]+\/[\w.-]+$/.test(String(repo ?? "")) && /^\d+$/.test(String(pr ?? "")) ? `https://github.com/${repo}/pull/${pr}` : "");
/** 24-11 10:05 in this PC's time */
const day = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : `${pad(d.getDate())}-${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** An agent's last tool line cut for the page (#363): a file tool its name and file name ("Edit: C:/x/a.js" → "Edit a.js"); a command its
 * first words after any leading `cd` (path words cut to their last part, at most 3 words, "…" when more follows: "git log --oneline…");
 * a command never shows its tool name or a raw path. shortcut: a file name with spaces is not seen; a clipped line may end mid-word */
function briefOf(text) {
  let rest = String(text ?? "").trim();
  const tool = /^([A-Z][\w-]*):?\s+(?=\S)/.exec(rest)?.[1] || "";
  if (tool) rest = rest.replace(/^[^\s]+\s+/, "");
  const last = (word) => word.replace(/^['"`(]+|['"`),;]+$/g, "").split(/[\\/]/).filter(Boolean).pop() || "";
  if (/^(Edit|Read|Write|MultiEdit|NotebookEdit)$/.test(tool)) return `${tool} ${last(rest.split(/\s+/).findLast((word) => /\.\w{1,8}\b/.test(word)) || rest)}`;
  if (!tool && !/\s/.test(rest)) return last(rest);
  const parts = rest.split(/&&|\|\||;|\|/).map((one) => one.trim()).filter((one) => one && !/^(cd|Set-Location)\b/i.test(one));
  const words = (parts[0] || "").split(/\s+/).filter(Boolean).map(last).filter(Boolean);
  return words.slice(0, 3).join(" ") + (words.length > 3 ? "…" : "");
}
const { shortTitle } = require("../story/text"); // moved to story/text.js (#698); the dashboard's callers keep requiring it here

const part = (id, body) => `<div data-part="${esc(id)}">${body}</div>`;

module.exports = { esc, icon, iconSprite, ICON_NAMES, colourOf, ago, sinceAttrs, took, day, pad, dayLabel, laneTime, checkOf, githubPrUrl, plural, shortTitle, briefOf, part };
