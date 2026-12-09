// The work profile and away (#813, docs/specs/work-profiles.md; the older modes Light / Normal / Turbo / Away, Night being
// Away's old name) and the owner (spec "Who can do what": the playbook's owner part is the owner's clone only, owner named in
// the config's `project.owner`). The profile is this clone's `git config trickster.work`, else an old `trickster.mode` value
// (light, normal, turbo, night), else the config's `work.default`; `currentMode` still answers "Away" or the profile's old
// name. Away is `trickster.mode=away` (an older pinned copy reads it) and ends at `trickster.awayUntil` (an
// ISO time: past or unreadable it reads as the default and the keys are unset, docs/specs/attended-away.md); with no
// awayUntil it is open-ended up to min(`trickster.awayStarted`, now) + 24 h (docs/specs/one-away-mode.md, value 4).
// Tests: test/phase2-config.test.js, test/attended-away.test.js, test/attended-away-rules.test.js, test/one-away-mode.test.js.
const { execFileSync } = require("node:child_process");
const { MODES } = require("./config");

const PROFILES = ["light", "normal", "turbo", "night"];
const cap = (name) => name[0].toUpperCase() + name.slice(1);
const named = (value) => (String(value || "").trim().toLowerCase() === "night" ? "Away" : MODES.find((mode) => mode.toLowerCase() === String(value || "").trim().toLowerCase()));

/** Pure: configured = this clone's setting (any case), else the config's default */
const resolveMode = ({ configured = "", config }) => named(configured) || cap(config.work.default);

const git = (root, ...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim();
const read = (root, key) => { try { return git(root, "config", "--get", key); } catch { return ""; } }; // not set: git exits 1
const present = (root, key) => { try { git(root, "config", "--get", key); return true; } catch { return false; } }; // an empty value is present
const unset = (root, key) => { try { git(root, "config", "--local", "--unset", key); } catch { /* already unset (another session) */ } };

/** The next time `morning` ("08:00", this PC's local time) comes round: today if it is still ahead, else tomorrow */
function nextMorning(morning = "08:00", now = new Date()) {
  const [hours, minutes] = morning.split(":").map(Number);
  const at = new Date(now);
  at.setHours(hours, minutes, 0, 0);
  if (at <= now) at.setDate(at.getDate() + 1);
  return at;
}

const DAY = 24 * 3600e3;
const setKey = (root, key, value) => git(root, "config", "--local", key, value);
/** setKey that never throws: a locked config is written by a later read */
const trySet = (root, key, value) => { try { setKey(root, key, value); return true; } catch { return false; } };

/** Ends Away: the keys go, the mode reads as the config's default again */
const endAway = (root) => {
  unset(root, "trickster.mode"); unset(root, "trickster.awayUntil"); unset(root, "trickster.awayStarted");
  if (read(root, "trickster.work").trim().toLowerCase() === "night") unset(root, "trickster.work"); // night is away: back returns to work.default
};

/** The profile name of this clone: trickster.work, else an old trickster.mode value, else work.default */
function profileName(root, config) {
  const pick = (value) => PROFILES.find((name) => name === String(value || "").trim().toLowerCase());
  return pick(read(root, "trickster.work")) || pick(read(root, "trickster.mode")) || config.work.default;
}
/** The profile's knobs: { name, builders, heavy, priority, stories } */
const profileOf = (root, config) => { const name = profileName(root, config); return { name, ...config.work.profiles[name] }; };

/** When Away's time ran out (docs/specs/switch-part-d.md, value 3): its end, recorded once; a failed write keeps Away for the next read */
function recordEnded(root, until) {
  // the start outlives the keys, for the return's summary (#692)
  const started = read(root, "trickster.awayStarted");
  if (started && !read(root, "trickster.awayEndedAt")) trySet(root, "trickster.awayEndedFrom", started); // a failed write: the summary takes the last 24 h
  try { if (!read(root, "trickster.awayEndedAt")) setKey(root, "trickster.awayEndedAt", new Date(Number.isFinite(until) ? until : Date.now()).toISOString()); return true; } catch { return false; } // false: the keys stay, the next read retries
}
/** The time Away ran out while the owner was away, or null: unreadable, future or Away on again counts as none; with
 * lapse (agent starts), also over 24 h old. Merge, approve and dashboard --restart hold without the lapse (#448, value 4) */
function awayEndedAt(root, now = Date.now(), { lapse = true } = {}) {
  const at = Date.parse(read(root, "trickster.awayEndedAt"));
  return Number.isFinite(at) && at <= now && (!lapse || now - at <= DAY) && named(read(root, "trickster.mode")) !== "Away" ? new Date(at) : null;
}
const clearEnded = (root) => { unset(root, "trickster.awayEndedAt"); unset(root, "trickster.awayEndedFrom"); };

/** The end of an Away that is on: awayUntil, else min(awayStarted, now) + 24 h (NaN: unreadable, Away ends); stamps an
 * absent awayStarted, never throwing (a failed write: Away, the next read stamps) */
function awayEnd(root, configured, config, now) {
  const rawUntil = read(root, "trickster.awayUntil");
  const until = Date.parse(rawUntil);
  if (Number.isFinite(until)) return until;
  if (configured.trim().toLowerCase() === "night" || read(root, "trickster.work").trim().toLowerCase() === "night") { // night: away until the next morning
    const morning = nextMorning(config.modes.morning, new Date(now)).getTime();
    setKey(root, "trickster.awayUntil", new Date(morning).toISOString());
    return morning;
  }
  if (rawUntil || present(root, "trickster.awayUntil")) return NaN; // present but unreadable: Away ends (only an absent key is open-ended)
  const rawStarted = read(root, "trickster.awayStarted");
  if (!rawStarted && !present(root, "trickster.awayStarted")) { trySet(root, "trickster.awayStarted", new Date(now).toISOString()); return now + DAY; }
  const started = Date.parse(rawStarted);
  if (!Number.isFinite(started)) return NaN; // present but unreadable: Away ends (one rule, no extension)
  if (started > now) trySet(root, "trickster.awayStarted", new Date(now).toISOString()); // locked: clamped again next read
  return Math.min(started, now) + DAY;
}

function currentMode(root, config, now = Date.now()) {
  let configured = read(root, "trickster.mode");
  if (configured.trim().toLowerCase() === "night") { // an old night is the profile night, with away on (value 7)
    if (!read(root, "trickster.work")) trySet(root, "trickster.work", "night");
    if (trySet(root, "trickster.mode", "away")) configured = "away";
  }
  if (named(configured) !== "Away") {
    if (read(root, "trickster.awayStarted")) unset(root, "trickster.awayStarted"); // a leftover never ends a later away at once
    return cap(profileName(root, config) === "night" ? config.work.default : profileName(root, config));
  }
  const until = awayEnd(root, configured, config, now);
  // set by hand with an end only: the first read is the start the return's summary counts from (#692)
  if (!present(root, "trickster.awayStarted")) trySet(root, "trickster.awayStarted", new Date(now).toISOString());
  if (until > now) return "Away";
  if (!recordEnded(root, until)) return "Away"; // Away ends only once the marker is written
  endAway(root);
  return cap(config.work.default);
}

/** When the Away that is on ends by itself (awayUntil, else the 24 h ceiling), or null */
function awayEndsAt(root) {
  const until = Date.parse(read(root, "trickster.awayUntil"));
  if (Number.isFinite(until)) return new Date(until);
  const started = Date.parse(read(root, "trickster.awayStarted"));
  return Number.isFinite(started) ? new Date(Math.min(started, Date.now()) + DAY) : null;
}

const WHAT = { merge: "Away never merges: only you merge", approve: "Away never approves a lane: only you approve", restart: "Away never restarts your dashboard: it keeps running" };
const ENDED = { merge: "merging", approve: "approving a lane", restart: "restarting the dashboard" };
/** A day and time, this PC's local time ("4 Dec, 14:05") */
const dayTime = (at) => at.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Why merge, approve or dashboard --restart waits (Away on, or its time ran out and the owner has not typed since), or null */
function awayHold(root, config, what) {
  if (currentMode(root, config) === "Away") {
    const ends = awayEndsAt(root);
    return `${WHAT[what]}. Say "back", "stop away" or "normal mode" to end Away (in a plain terminal: git config --unset trickster.mode)${ends ? `; it ends by itself at ${dayTime(ends)}` : ""}`;
  }
  const at = awayEndedAt(root, Date.now(), { lapse: false });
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

/** Away on, until `until` (a Date) or open-ended (24 h ceiling); the profile of an old trickster.mode value is kept in trickster.work first.
 * awayStarted and awayUntil are written before the mode: a crash between the writes reads as no away */
function startAway(root, { until } = {}) {
  const old = read(root, "trickster.mode").trim().toLowerCase();
  if (!read(root, "trickster.work") && PROFILES.includes(old)) setKey(root, "trickster.work", old);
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

module.exports = { PROFILES, profileName, profileOf, setProfile, startAway, statusCommand, awayEndedAt, awayEndsAt, awayHold, clearEnded, gitConfig: read, MODES, resolveMode, currentMode, setMode, endAway, nextMorning, isOwner, ownerPlaybook };
