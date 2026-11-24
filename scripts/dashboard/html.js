// The dashboard's HTML pieces: escaping (every text from a story, a fact, a check or an agent goes through esc: agents
// and PR titles write them), the line icons (24 px paths in the text's colour) and the stage colours. Pages are drawn
// on the server, so the browser never builds HTML from story text. Tests: test/phase6-dashboard.test.js.
const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ESCAPES[char]);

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
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65M22 12.65l-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
};
/** An inline line icon; an unknown name draws an empty box */
const icon = (name, size = 16) => `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || ""}</svg>`;

// Each stage's colour (the Board's columns, the stepper, the pipeline); an extension stage takes the extension colour
const STAGE_COLOURS = { inbox: "#8a8f98", todo: "#b4bac4", spec: "#a78bfa", tests: "#a78bfa", building: "#5e9bf5", checks: "#e5b84a", look: "#f2994a", merge: "#2dd4bf", done: "#4cb782", hold: "#5c616b" };
const colourOf = (stage) => STAGE_COLOURS[stage] || "#38bdf8";

const MINUTE = 60000;
/** "just now", "12 min ago", "3 h ago", "2 d ago" */
function ago(iso, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / MINUTE));
  if (!Number.isFinite(minutes)) return "";
  return minutes < 1 ? "just now" : minutes < 60 ? `${minutes} min ago` : minutes < 1440 ? `${Math.floor(minutes / 60)} h ago` : `${Math.floor(minutes / 1440)} d ago`;
}
/** 3 d, 5 h, 20 min: how long something took */
const took = (ms) => (ms >= 1440 * MINUTE ? `${Math.floor(ms / (1440 * MINUTE))} d` : ms >= 60 * MINUTE ? `${Math.floor(ms / (60 * MINUTE))} h` : ms >= MINUTE ? `${Math.floor(ms / MINUTE)} min` : "<1 min");
const pad = (n) => String(n).padStart(2, "0");
/** 24-11 10:05 in this PC's time */
const day = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : `${pad(d.getDate())}-${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

module.exports = { esc, icon, ICONS: Object.keys(PATHS), colourOf, ago, took, day, plural };
