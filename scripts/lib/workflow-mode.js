// Away and where agents check (#813, #1491; docs/specs/one-away.md): the one way to work unattended is Away, kept in
// <git dir>/trickster/away.json = { at, until, cap? }, written only by the user's chat message; it ends by no time
// limit. And the owner (spec "Who can do what": the playbook's owner part is the owner's clone only, owner named in the
// config's `project.owner`).
// Tests: test/lib/one-away-mode.test.js, test/unit/attended-away.test.js, test/lib/attended-away-rules.test.js.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { MODES } = require("./config");

const git = (root, ...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim();
/** A fresh settings reader, refreshable after a write. NUL ends a record; only its first newline divides key/value. */
function settingsOf(root) {
  let values;
  const refresh = () => {
    values = new Map();
    let output;
    try { output = git(root, "config", "-z", "--get-regexp", "^trickster\\."); } catch { return; } // no settings, or outside git
    for (const row of output.split("\0").filter(Boolean)) {
      const end = row.indexOf("\n");
      values.set((end < 0 ? row : row.slice(0, end)).toLowerCase(), end < 0 ? "" : row.slice(end + 1).trim());
    }
  };
  refresh();
  return { read: (key) => values.get(key.toLowerCase()) || "", present: (key) => values.has(key.toLowerCase()), refresh };
}

const settingsKept = new Map();
/** This clone's settings while its common git config keeps its stamp; 60 s also catches global settings. */
function keptSettings(root) {
  let common;
  try { common = path.resolve(require("./main-checkout").gitCommonDir(root).trim()); } catch { return settingsOf(root); }
  let key;
  try { const one = fs.statSync(path.join(common, "config")); key = `${one.size}:${one.mtimeMs}`; } catch { key = "-"; }
  const at = Date.now(), old = settingsKept.get(common);
  if (old?.key === key && at - old.at < 60000) return old.settings;
  const settings = settingsOf(root); // keep the stamp taken before the read: a concurrent write must invalidate it
  settingsKept.set(common, { key, at, settings });
  return settings;
}
const read = (root, key) => settingsOf(root).read(key);

/** The next time `morning` ("08:00", this PC's local time) comes round: today if it is still ahead, else tomorrow */
function nextMorning(morning = "08:00", now = new Date()) {
  const [hours, minutes] = morning.split(":").map(Number);
  const at = new Date(now);
  at.setHours(hours, minutes, 0, 0);
  if (at <= now) at.setDate(at.getDate() + 1);
  return at;
}

/** There is one work profile (#1491); its knobs: { name, builders, heavy, priority, stories } */
const profileName = () => "normal";
const profileOf = (root, config) => ({ name: "normal", runTokens: "off", ...config.work.profiles.normal });

/** Where the builder checks: clone, profile, else this PC (#1260: asked, never assumed). An unread base never enables GitHub. */
function checksSetting({ profile, clone, ci }) {
  const set = clone || profile || "pc", from = clone ? "clone" : profile ? "profile" : "default";
  return { value: set === "github" && ci !== "github" ? "pc" : set, set, from,
    ...(set === "github" && ci !== "github" ? { note: "checks run on the PC: the base's prGate.ci is not github (or could not be read)" } : {}) };
}
function checksOf(root, config, { ci, settings = settingsOf(root) } = {}) {
  const name = profileName(root, config, settings), work = config.work;
  const profile = work?.builderCheckOnSet?.includes(name) || !work?.builderCheckOnSet ? work?.profiles?.[name]?.builderCheckOn : undefined;
  if (ci === undefined) { try { ci = require("./config-base").loadBaseConfig(root).prGate.ci; } catch { ci = null; } }
  const clone = work?.builderCheckOnClone?.includes(name) ? profile : settings.read("trickster.builderCheckOn"); // loadConfig alone applies the layer
  return { ...checksSetting({ profile, clone, ci }), name, ci };
}
function setChecks(root, value, { args = ["work", "--checks", value] } = {}) {
  if (!["pc", "github", "default"].includes(value)) throw new Error("--checks: choose github, pc or default");
  require("./settings").change(root, { key: "work.builderCheckOn", value, clear: value === "default", args });
}

const DAY = 24 * 3600e3;
const awayFile = (root) => { const trust = require("./main-checkout").trustDir(root); return trust ? path.join(trust, "away.json") : null; };

/** away.json as { state: { since, until, cap } | null, why }; never throws. Unreadable or a link reads as not away */
function readAway(root) {
  try {
    const file = awayFile(root);
    if (!file) return { state: null, why: null };
    if (fs.lstatSync(file).isSymbolicLink()) return { state: null, why: "a link" };
    const raw = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    const since = new Date(String(raw?.at)), until = new Date(String(raw?.until));
    if (Number.isNaN(since.getTime()) || Number.isNaN(until.getTime())) return { state: null, why: "it must hold at and until" };
    return { state: { since, until, cap: raw.cap ?? null }, why: null };
  } catch (error) { return { state: null, why: error.code === "ENOENT" ? null : String(error.message).replace(/\s+/g, " ").slice(0, 160) }; }
}

/** null, else { since, until, over, cap }: `over`: the time is up (no new story starts; Away stays on) */
function away(root, now = Date.now()) {
  const { state } = readAway(root);
  return state && { ...state, over: now >= state.until.getTime() };
}
/** Why an away.json that is there does not count, or null */
const awayWhy = (root) => readAway(root).why;
/** That reason as an answer prints it, or "" (as a switch's line names its unreadable file) */
const awayNote = (root) => { const why = awayWhy(root); return why ? ` (away.json unreadable: ${why})` : ""; };

const currentMode = (root) => (readAway(root).state ? "Away" : "Normal");

const RUNNING = ["tests", "building", "checks", "look", "merge"];
/** Running work (value 5): an agent is on the story, it is between tests and merge, or it is a red main's repair */
const running = (item) => Boolean(item && (item.agent || RUNNING.includes(item.stage) || RUNNING.includes(item.history?.at(-1)?.stage) || (item.repair && require("../ship/main-red").activeRepair(item))));
/** Past Away's end, why no new work starts on `item` (none known: it is new), or null */
const timeUp = (root, item) => (away(root)?.over && !running(item) ? "Away's time is up: nothing new starts until the user is back" : null);

/** <state>/away-run.json: the run's first usage reading (the run limit); it goes with the run */
const runFile = (root) => {
  const config = require("./config").loadConfig(root) || require("./config").withDefaults({});
  return path.join(require("./main-checkout").stateDir(root, { config }), "away-run.json");
};

/** The run's own limit (#1491 value 13), for `story orchestrate --limits`; `used`: the week's plan usage the session just
 * read, in percent: the run's first is kept, a lower one (the weekly reset) replaces it. The lines, or null when not away */
function runLimit(root, used) {
  const state = away(root);
  if (!state) return null;
  const file = runFile(root);
  let kept;
  try {
    const one = JSON.parse(fs.readFileSync(file, "utf8"));
    if (Date.parse(one.at) >= state.since.getTime() && Number.isFinite(one.used)) kept = one.used;
  } catch { /* no reading yet */ }
  if (used !== undefined && !(used >= kept)) {
    require("./artifacts").writeJson(file, { at: new Date().toISOString(), used });
    kept = used;
  }
  const stop = (require("./config").loadConfig(root) || require("./config").withDefaults({})).modes.usageCap;
  const weekly = `weekly stop ${stop === "off" ? "off" : `${stop}%`}`;
  if (state.cap === "off") return "run limit: off for this run, only the weekly stop applies";
  const own = typeof state.cap === "number";
  if (!own && kept === undefined) return "run limit: usage not read, only the weekly stop applies";
  const limit = own ? state.cap : Math.min(kept + 12.5, stop === "off" ? 100 : stop); // one day's share: 100 / 8 days
  const line = `run limit: ${Math.round(limit)}% (${own ? "set at the start" : `${kept}% used at start + 12.5`}; ${weekly})`;
  return used >= limit ? `${line}\npaused: run limit ${Math.round(limit)}% reached` : line;
}

/** The user's start phrase (only scripts/hooks/switch-chat.js may call it): `until` a Date, or `hours`; `cap` 50-100 or
 * "off". While Away it only moves the end. → away(root) and `moved`: it was on already */
function startAwayFromChat(root, { hours, until, cap } = {}) {
  require("./chat-hook").fromChat("starts Away");
  const now = Date.now(), end = until ? new Date(until) : new Date(now + hours * 3600e3);
  if (!(end - now > 0 && end - now <= DAY)) throw new Error("away lasts at most 24 hours");
  if (cap !== undefined && cap !== "off" && !(Number.isInteger(cap) && cap >= 50 && cap <= 100)) throw new Error("cap takes 50 to 100, or off");
  const file = awayFile(root);
  if (!file) throw new Error("not in a git checkout");
  const { withLock, writeJson } = require("./artifacts");
  const moved = withLock(file, () => {
    const old = readAway(root).state;
    if (!old) fs.rmSync(runFile(root), { force: true });
    const kept = old ? old.cap : cap;
    writeJson(file, { at: (old ? old.since : new Date(now)).toISOString(), until: end.toISOString(), ...(kept === null || kept === undefined ? {} : { cap: kept }) });
    return Boolean(old);
  }, { timeoutMs: 3000 });
  return { ...away(root, now), moved };
}

/** The user's end phrase (only switch-chat.js): both files go → when the run started, or null when Away was not on */
function endAwayFromChat(root) {
  require("./chat-hook").fromChat("ends Away");
  const file = awayFile(root);
  if (!file) return null;
  return require("./artifacts").withLock(file, () => {
    const since = readAway(root).state?.since ?? null;
    fs.rmSync(file, { recursive: true, force: true });
    fs.rmSync(runFile(root), { force: true });
    return since;
  }, { timeoutMs: 3000 });
}

const ONLY = { merge: "merge", approve: "approve", restart: "restart", switch: "set a looser switch" };

/** Why merge, approve, dashboard --restart or a looser switch waits while away, or null */
const awayHold = (root, config, what) => (away(root) ? `Away is on: only you ${ONLY[what]}. Say "back".` : null);

/** The command that shows what happened since `from` (an Away's start, #698 value 25); unreadable: the plain view */
const statusCommand = (from) => (Number.isFinite(Date.parse(from)) ? `trickster story status --since ${new Date(Date.parse(from)).toISOString()}` : "trickster story status (it shows the last 24 hours)");

/** Pure: user (this PC's GitHub login) is the config's project.owner; an unread login or no owner is nobody */
function isOwner({ config, user = "" }) {
  const owner = String(config.project?.owner || "").trim().toLowerCase();
  return owner !== "" && owner === String(user).trim().toLowerCase();
}

/** The playbook's owner file on the owner's clone, else null */
const ownerPlaybook = ({ config, user }) => (isOwner({ config, user }) ? config.playbook.owner : null);

module.exports = { checksSetting, checksOf, setChecks, settingsOf, keptSettings, profileName, profileOf, away, awayWhy, awayNote, timeUp, runLimit, startAwayFromChat, endAwayFromChat, statusCommand, awayHold, gitConfig: read, MODES, currentMode, nextMorning, isOwner, ownerPlaybook };
