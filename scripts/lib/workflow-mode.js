// The work profile and away (#813; the older modes Light / Normal / Turbo / Away, Night being
// Away's old name) and the owner (spec "Who can do what": the playbook's owner part is the owner's clone only, owner named in
// the config's `project.owner`). The profile is this clone's `git config trickster.work`, else an old `trickster.mode` value
// (light, normal, turbo, night), else the config's `work.default`; `currentMode` still answers "Away" or the profile's old
// name. Away is `trickster.mode=away` (an older pinned copy reads it) and ends at `trickster.awayUntil` (an
// ISO time: past or unreadable it reads as the default and the keys are unset); with no
// awayUntil it is open-ended up to min(`trickster.awayStarted`, now) + 24 h (value 4).
// Tests: test/lib/phase2-config.test.js, test/unit/attended-away.test.js, test/lib/attended-away-rules.test.js, test/lib/one-away-mode.test.js.
const { execFileSync } = require("node:child_process");
const { MODES } = require("./config");

const PROFILES = ["light", "normal", "turbo", "night"];
const cap = (name) => name[0].toUpperCase() + name.slice(1);
const named = (value) => (String(value || "").trim().toLowerCase() === "night" ? "Away" : MODES.find((mode) => mode.toLowerCase() === String(value || "").trim().toLowerCase()));

/** Pure: configured = this clone's setting (any case), else the config's default */
const resolveMode = ({ configured = "", config }) => named(configured) || cap(config.work.default);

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
  const fs = require("node:fs"), path = require("node:path");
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
const unset = (root, key, settings) => {
  if (settings && !settings.present(key)) return; // nothing to unset: no git call
  try { git(root, "config", "--local", "--unset", key); } catch { /* already unset (another session) */ }
  settings?.refresh();
};

/** The next time `morning` ("08:00", this PC's local time) comes round: today if it is still ahead, else tomorrow */
function nextMorning(morning = "08:00", now = new Date()) {
  const [hours, minutes] = morning.split(":").map(Number);
  const at = new Date(now);
  at.setHours(hours, minutes, 0, 0);
  if (at <= now) at.setDate(at.getDate() + 1);
  return at;
}

const DAY = 24 * 3600e3;
const setKey = (root, key, value, settings) => {
  try { return git(root, "config", "--local", key, value); } finally { settings?.refresh(); }
};
/** setKey that never throws: a locked config is written by a later read */
const trySet = (root, key, value, settings) => { try { setKey(root, key, value, settings); return true; } catch { return false; } };

/** Ends Away: the keys go, the mode reads as the config's default again */
const endAway = (root, settings = settingsOf(root)) => {
  unset(root, "trickster.mode", settings); unset(root, "trickster.awayUntil", settings); unset(root, "trickster.awayStarted", settings);
  if (settings.read("trickster.work").trim().toLowerCase() === "night") unset(root, "trickster.work", settings); // night is away: back returns to work.default
  unset(root, "trickster.awayCap", settings); // a night's cap and the answers bound to its end lapse with it (#1072)
  try { require("./switches").dropUntil(root); } catch { /* an unreadable switches.json: its readers say so; an expired entry reads as the default anyway */ }
};

/** The profile name of this clone: trickster.work, else an old trickster.mode value, else work.default */
function profileName(root, config, settings = settingsOf(root)) {
  const pick = (value) => PROFILES.find((name) => name === String(value || "").trim().toLowerCase());
  return pick(settings.read("trickster.work")) || pick(settings.read("trickster.mode")) || config.work.default;
}
/** The profile's knobs: { name, builders, heavy, priority, stories } */
const profileOf = (root, config, settings) => { const name = profileName(root, config, settings); return { name, runTokens: "off", ...config.work.profiles[name] }; };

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

/** When Away's time ran out (docs/specs/switch-part-d.md, value 3): its end, recorded once; a failed write keeps Away for the next read */
function recordEnded(root, until, settings) {
  // the start outlives the keys, for the return's summary (#692)
  const started = settings.read("trickster.awayStarted");
  if (started && !settings.read("trickster.awayEndedAt")) trySet(root, "trickster.awayEndedFrom", started, settings); // a failed write: the summary takes the last 24 h
  try { if (!settings.read("trickster.awayEndedAt")) setKey(root, "trickster.awayEndedAt", new Date(Number.isFinite(until) ? until : Date.now()).toISOString(), settings); return true; } catch { return false; } // false: the keys stay, the next read retries
}
/** The time Away ran out while the owner was away, or null: unreadable, future or Away on again counts as none; with
 * lapse (agent starts), also over 24 h old. Merge, approve and dashboard --restart hold without the lapse (#448, value 4) */
function awayEndedAt(root, now = Date.now(), { lapse = true } = {}, settings = settingsOf(root)) {
  const at = Date.parse(settings.read("trickster.awayEndedAt"));
  return Number.isFinite(at) && at <= now && (!lapse || now - at <= DAY) && named(settings.read("trickster.mode")) !== "Away" ? new Date(at) : null;
}
const clearEnded = (root, settings) => { unset(root, "trickster.awayEndedAt", settings); unset(root, "trickster.awayEndedFrom", settings); };

/** The end of an Away that is on: awayUntil, else min(awayStarted, now) + 24 h (NaN: unreadable, Away ends); stamps an
 * absent awayStarted, never throwing (a failed write: Away, the next read stamps) */
function awayEnd(root, configured, config, now, settings) {
  const rawUntil = settings.read("trickster.awayUntil");
  const until = Date.parse(rawUntil);
  if (Number.isFinite(until)) return until;
  if (configured.trim().toLowerCase() === "night" || settings.read("trickster.work").trim().toLowerCase() === "night") { // night: away until the next morning
    const morning = nextMorning(config.work?.profiles?.night?.until || "12:00", new Date(now)).getTime(); // the night knob `until`, not modes.morning (#1072)
    setKey(root, "trickster.awayUntil", new Date(morning).toISOString(), settings);
    return morning;
  }
  if (rawUntil || settings.present("trickster.awayUntil")) return NaN; // present but unreadable: Away ends (only an absent key is open-ended)
  const rawStarted = settings.read("trickster.awayStarted");
  if (!rawStarted && !settings.present("trickster.awayStarted")) { trySet(root, "trickster.awayStarted", new Date(now).toISOString(), settings); return now + DAY; }
  const started = Date.parse(rawStarted);
  if (!Number.isFinite(started)) return NaN; // present but unreadable: Away ends (one rule, no extension)
  if (started > now) trySet(root, "trickster.awayStarted", new Date(now).toISOString(), settings); // locked: clamped again next read
  return Math.min(started, now) + DAY;
}

function currentMode(root, config, now = Date.now(), settings = settingsOf(root)) {
  let configured = settings.read("trickster.mode");
  if (configured.trim().toLowerCase() === "night") { // an old night is the profile night, with away on (value 7)
    if (!settings.read("trickster.work")) trySet(root, "trickster.work", "night", settings);
    if (trySet(root, "trickster.mode", "away", settings)) configured = settings.read("trickster.mode");
  }
  if (named(configured) !== "Away") {
    if (settings.read("trickster.awayStarted")) unset(root, "trickster.awayStarted", settings); // a leftover never ends a later away at once
    const profile = profileName(root, config, settings);
    return cap(profile === "night" ? config.work.default : profile);
  }
  const until = awayEnd(root, configured, config, now, settings);
  // set by hand with an end only: the first read is the start the return's summary counts from (#692)
  if (!settings.present("trickster.awayStarted")) trySet(root, "trickster.awayStarted", new Date(now).toISOString(), settings);
  if (until > now) return "Away";
  if (!recordEnded(root, until, settings)) return "Away"; // Away ends only once the marker is written
  endAway(root, settings);
  return cap(config.work.default);
}

/** When the Away that is on ends by itself (awayUntil, else the 24 h ceiling), or null */
function awayEndsAt(root, settings = settingsOf(root)) {
  const until = Date.parse(settings.read("trickster.awayUntil"));
  if (Number.isFinite(until)) return new Date(until);
  const started = Date.parse(settings.read("trickster.awayStarted"));
  return Number.isFinite(started) ? new Date(Math.min(started, Date.now()) + DAY) : null;
}

const WHAT = { merge: "Away never merges: only you merge", approve: "Away never approves a lane: only you approve", restart: "Away never restarts your dashboard: it keeps running", switch: "Away never loosens a switch: only you do" };
const ENDED = { merge: "merging", approve: "approving a lane", restart: "restarting the dashboard", switch: "setting a looser switch" };
/** A day and time, this PC's local time ("4 Dec, 14:05") */
const dayTime = (at) => at.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Why merge, approve or dashboard --restart waits (Away on, or its time ran out and the owner has not typed since), or null */
function awayHold(root, config, what) {
  const settings = settingsOf(root);
  if (currentMode(root, config, Date.now(), settings) === "Away") {
    const ends = awayEndsAt(root, settings);
    return `${WHAT[what]}. Say "back", "stop away" or "normal mode" to end Away (in a plain terminal: git config --unset trickster.mode)${ends ? `; it ends by itself at ${dayTime(ends)}` : ""}`;
  }
  const at = awayEndedAt(root, Date.now(), { lapse: false }, settings);
  return at ? `Away's time is up (${dayTime(at)}): ${ENDED[what]} waits for your next message (in a plain terminal: git config --unset trickster.awayEndedAt)` : null;
}

/** Stores the mode for this clone (worktrees share it); an unknown mode throws, naming the four. Away: until = a Date,
 * none is open-ended (24 h ceiling); "night" with none: the next morning. awayStarted and awayUntil are written before
 * the mode: a crash between the writes reads as the default */
function setMode(root, mode, { until, morning } = {}) {
  const found = named(mode);
  if (!found) throw new Error(`Mode: ${MODES.join(" | ")}`);
  clearEnded(root);
  if (found === "Away") {
    const end = until || (String(mode).trim().toLowerCase() === "night" ? nextMorning(morning) : null);
    setKey(root, "trickster.awayStarted", new Date().toISOString());
    if (end) setKey(root, "trickster.awayUntil", end.toISOString());
    else unset(root, "trickster.awayUntil");
  } else { unset(root, "trickster.awayUntil"); unset(root, "trickster.awayStarted"); }
  setKey(root, "trickster.mode", found.toLowerCase());
  return found;
}

/** Chooses the profile (trickster.work); never touches away or its marker (value 7) */
function setProfile(root, name) {
  if (!PROFILES.includes(name)) throw new Error(`Profile: ${PROFILES.join(" | ")}`);
  setKey(root, "trickster.work", name);
}

/** The owner's chat message (#1417), at most 3 s for the settings lock; only scripts/hooks/switch-chat.js may call it */
function setProfileFromChat(root, name) {
  require("./chat-hook").fromChat("chooses a profile");
  const file = `${require("./main-checkout").trustDir(root)}/switches.json`;
  require("./artifacts").withLock(file, () => setProfile(root, name), { timeoutMs: 3000 });
}

/** The clone's own profile goes, the project's counts again (#1211); away and night stay. Throws when git cannot write */
function clearProfile(root) {
  const settings = settingsOf(root);
  if (settings.present("trickster.work")) git(root, "config", "--local", "--unset", "trickster.work");
  if (["light", "normal", "turbo"].includes(settings.read("trickster.mode").toLowerCase())) git(root, "config", "--local", "--unset", "trickster.mode");
}

/** Away on, until `until` (a Date) or open-ended (24 h ceiling); the profile of an old trickster.mode value is kept in trickster.work first.
 * awayStarted and awayUntil are written before the mode: a crash between the writes reads as no away */
function startAway(root, { until } = {}) {
  const settings = settingsOf(root);
  const old = settings.read("trickster.mode").trim().toLowerCase();
  if (!settings.read("trickster.work") && PROFILES.includes(old)) setKey(root, "trickster.work", old, settings);
  clearEnded(root);
  setKey(root, "trickster.awayStarted", new Date().toISOString());
  if (until) setKey(root, "trickster.awayUntil", until.toISOString()); else unset(root, "trickster.awayUntil");
  setKey(root, "trickster.mode", "away");
}

/** The command that shows what happened since `from` (an Away's start, #698 value 25); unreadable: the plain view */
const statusCommand = (from) => (Number.isFinite(Date.parse(from)) ? `trickster story status --since ${new Date(Date.parse(from)).toISOString()}` : "trickster story status (it shows the last 24 hours)");

/** Pure: user (this PC's GitHub login) is the config's project.owner; an unread login or no owner is nobody */
function isOwner({ config, user = "" }) {
  const owner = String(config.project?.owner || "").trim().toLowerCase();
  return owner !== "" && owner === String(user).trim().toLowerCase();
}

/** The playbook's owner file on the owner's clone, else null */
const ownerPlaybook = ({ config, user }) => (isOwner({ config, user }) ? config.playbook.owner : null);

module.exports = { checksSetting, checksOf, setChecks, settingsOf, keptSettings, PROFILES, profileName, profileOf, setProfile, setProfileFromChat, clearProfile, startAway, statusCommand, awayEndedAt, awayEndsAt, awayHold, clearEnded, gitConfig: read, MODES, resolveMode, currentMode, setMode, endAway, nextMorning, isOwner, ownerPlaybook };
