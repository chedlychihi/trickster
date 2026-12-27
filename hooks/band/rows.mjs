// The agents band's facts (#937): roles, looks, times, rows. Plain data in, plain data out:
// no file, no clock, no program; the module (register.tsx) and the drawing (draw.mjs) stand on it.
import { runsOf, usualMin } from "./usual.mjs";

const M = 60000;
const SHOWN_MS = 3 * M; // a done row (after more than a minute of work) stays this long; failed and stopped never leave by time

// tone: [dark text, dark ground, light text, light ground, terminal rgb]; the text colours hold 5.0 on their own ground
export const TONES = {
  blue: ["#70a6f6", "#283547", "#3e66a2", "#e8f1fe", [86, 156, 214]], cyan: ["#33b6c1", "#1f3a3c", "#1d7077", "#e2f5f6", [86, 182, 194]],
  pink: ["#ea84bf", "#442e3b", "#944d76", "#fcecf5", [224, 108, 180]], red: ["#f07e7e", "#452727", "#ac4040", "#fce7e7", [224, 80, 80]],
  orange: ["#f2994a", "#463424", "#8f5a2c", "#fdf1e6", [230, 145, 56]], green: ["#51b986", "#253a30", "#307352", "#e6f5ee", [152, 195, 121]],
  yellow: ["#d9ab2b", "#41381e", "#7e6319", "#faf3e1", [229, 192, 123]], purple: ["#af95fa", "#373148", "#6d5aa2", "#f3effe", [198, 120, 221]],
  gray: ["#9ea3ac", "#313235", "#62666e", "#efeff1", [150, 150, 150]],
};
// The colour is the `color:` of agents/<role>.md (a test keeps the two together); icon and shown name are this table's
const ROLES = {
  builder: ["blue", "tool", "Builder"], researcher: ["blue", "find", "Researcher"], "test-writer": ["cyan", "test", "Test writer"],
  "spec-reviewer": ["cyan", "eye", "Spec critic"], "spec-writer": ["cyan", "doc", "Spec writer"], "module-reviewer": ["cyan", "eye", "Module reviewer"], "screens-checker": ["pink", "screen", "Screens checker"],
  "ux-reviewer": ["pink", "screen", "UX reviewer"], "security-reviewer": ["red", "shield", "Security reviewer"],
  retro: ["orange", "loop", "Retro"], "pr-shipper": ["green", "ship", "Shipper"], "ci-fixer": ["yellow", "tool", "Check fixer"], tracker: ["yellow", "list", "Tracker"],
  "qa-runner": ["yellow", "test", "Test runner"], "card-reviewer": ["purple", "eye", "Card reviewer"], "docs-checker": ["purple", "doc", "Docs checker"],
  "explore-cheap": ["gray", "find", "Explorer"], "prompt-reader": ["gray", "doc", "Prompt reader"], task: ["gray", "run", "Command"],
};

/** Text of a job, command, role or model: no escapes or control signs, never markup (the drawing escapes it again) */
export const clean = (value) => (typeof value === "string" ? value.replace(/\x1b\[[0-?]*[ -\/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)?/g, "")
  .replace(/[\t\r\n]+/g, " ").replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, "") : "");
export const cut = (text, n) => { const l = [...text]; return l.length > n ? `${l.slice(0, Math.max(0, n - 1)).join("").trimEnd()}…` : text; };

/** `trickster:builder` and `builder` are trickster's role; any other prefix is another plugin's */
export function roleOf(type) {
  const text = clean(type).trim();
  const at = text.lastIndexOf(":");
  const [plugin, name] = at < 0 ? ["trickster", text] : [text.slice(0, at), text.slice(at + 1)];
  return { name: name || "agent", own: plugin === "trickster" || plugin === "" };
}

export function look(role) {
  const own = role.own && Object.hasOwn(ROLES, role.name) ? ROLES[role.name] : undefined;
  const [tone, icon, name] = own || ["gray", "robot", role.name === "general-purpose" ? "Helper" : role.name.charAt(0).toUpperCase() + role.name.slice(1).replace(/-/g, " ")];
  const [dt, dg, lt, lg, term] = TONES[tone];
  return { tone, icon, name, dark: { text: dt, ground: dg }, light: { text: lt, ground: lg }, term };
}

/** The name a role's runs are remembered under: another plugin's role keeps its prefix */
export const usualKey = (type) => { const role = roleOf(type); return role.own ? role.name : clean(type).trim().slice(0, 80); };

/** `<1 min`, `N min` (rounded down), `1 h 05`; no start time, no time */
export function fmtTime(ms) {
  if (!Number.isFinite(ms)) return "";
  const min = Math.floor(Math.max(0, ms) / M);
  return min < 1 ? "<1 min" : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}

/** `claude-opus-5-5` -> `opus 5.5` */
const modelName = (id) => clean(id).replace(/^claude-/, "").replace(/\[.*\]$/, "").replace(/-(\d+)-(\d+).*$/, " $1.$2");

const STATES = { running: "run", pending: "run", waiting: "wait", completed: "done", idle: "done", failed: "failed", stopped: "stopped", killed: "stopped" };
const RANK = { failed: 0, long: 1, wait: 2, run: 3, stopped: 4, done: 5 };
const num = (v) => (Number.isFinite(v) ? v : null);

/** The entries (see the contract in test/unit/agents-band.test.js) as the rows to show: agents first, then commands, each
 * by state and longest first. `usual`: the store's remembered runs. Throws on a malformed entry: the drawing catches */
export function rowsOf(entries, now, usual) {
  const rows = [];
  for (const e of entries) {
    if (typeof e.id !== "string" || typeof e.status !== "string") throw new TypeError("not an agent report");
    const task = Boolean(e.backgroundTaskId);
    const state = STATES[e.status] || "run";
    const started = num(e.started), ended = num(e.ended);
    const lastRequest = num(e.lastRequest) ?? started;
    if (!task && state === "wait" && lastRequest !== null && now - lastRequest >= 60 * M) continue;
    const over = ended !== null && now - ended >= SHOWN_MS;
    if (task ? state === "done" || state === "stopped" : state === "done" && (over || ended === null || started === null || ended - started <= M)) continue;
    const role = task ? { name: "task", own: true } : roleOf(e.role);
    const done = state === "done" || state === "failed" || state === "stopped";
    const runs = runsOf(usual, task ? e.usualName : usualKey(e.role));
    const usually = usualMin(runs);
    // after a reload an ended one has no known end: it gets no length that would count on
    const took = started === null || (done && ended === null) ? null : Math.max(0, (done ? ended : now) - started);
    const shown = Math.floor((took ?? 0) / M);
    // taking long: more than twice the usual and longer than each remembered run, from three runs on
    const long = state === "run" && usually !== null && runs.length >= 3 && shown > 2 * usually && shown > Math.floor(Math.max(...runs) / M);
    rows.push({ id: clean(String(e.id)), kind: task ? "task" : "agent", state: long ? "long" : task && state === "wait" ? "run" : state, role: look(role), title: clean(e.job),
      command: task ? clean(e.command) : "", story: e.story ? clean(e.story) : null, refs: e.refs, model: modelName(e.model), started, ended: done ? ended : null, took, shown,
      time: took === null ? "" : fmtTime(took), usual: usually });
  }
  return rows.sort((a, b) => (a.kind === b.kind ? RANK[a.state] - RANK[b.state] || (a.started ?? Infinity) - (b.started ?? Infinity) : a.kind === "agent" ? -1 : 1));
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** The head of Details: agents and background commands counted apart */
export function headOf(rows) {
  const tasks = rows.filter((r) => r.kind === "task").length;
  const agents = rows.length - tasks;
  return [agents && `${plural(agents, "agent")} at work`, tasks && plural(tasks, "background task")].filter(Boolean).join(", ") || "No agents";
}

/** `agentsBand` of the project's config text: on unless it says false; an unreadable text leaves it on */
export function bandOn(text) {
  try { return JSON.parse(text)?.agentsBand !== false; } catch { return true; }
}
