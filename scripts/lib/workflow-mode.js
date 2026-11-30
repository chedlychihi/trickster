// The orchestration mode (spec round 2: Light / Normal / Turbo / Away; Night is Away's old name) and the owner (spec "Who
// can do what": the playbook's owner part is the owner's clone only, owner named in the config's `project.owner`). The mode
// is this clone's `git config trickster.mode`, else the config's `modes.default`. Away also needs `trickster.awayUntil`
// (an ISO time): read lazily, past or unreadable it reads as the default and both keys are unset (docs/specs/attended-away.md).
// Tests: test/phase2-config.test.js, test/attended-away.test.js, test/attended-away-rules.test.js.
const { execFileSync } = require("node:child_process");
const { MODES } = require("./config");

const named = (value) => (String(value || "").trim().toLowerCase() === "night" ? "Away" : MODES.find((mode) => mode.toLowerCase() === String(value || "").trim().toLowerCase()));

/** Pure: configured = this clone's setting (any case), else the config's default */
const resolveMode = ({ configured = "", config }) => named(configured) || config.modes.default;

const git = (root, ...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim();
const read = (root, key) => { try { return git(root, "config", "--get", key); } catch { return ""; } }; // not set: git exits 1
const unset = (root, key) => { try { git(root, "config", "--local", "--unset", key); } catch { /* already unset (another session) */ } };

/** The next time `morning` ("08:00", this PC's local time) comes round: today if it is still ahead, else tomorrow */
function nextMorning(morning = "08:00", now = new Date()) {
  const [hours, minutes] = morning.split(":").map(Number);
  const at = new Date(now);
  at.setHours(hours, minutes, 0, 0);
  if (at <= now) at.setDate(at.getDate() + 1);
  return at;
}

/** Ends Away: the keys go, the mode reads as the config's default again */
const endAway = (root) => { unset(root, "trickster.mode"); unset(root, "trickster.awayUntil"); };

/** When Away's time ran out (docs/specs/switch-part-d.md, value 3): its awayUntil, recorded once; a failed write never blocks (fail open) */
function recordEnded(root, until) {
  try { if (!read(root, "trickster.awayEndedAt")) git(root, "config", "--local", "trickster.awayEndedAt", new Date(Number.isFinite(until) ? until : Date.now()).toISOString()); } catch { /* read-only or locked config: Away still ends */ }
}
/** The time Away ran out while the owner was away, or null: unreadable, future, over 24 h old, or Away on again counts as none */
function awayEndedAt(root, now = Date.now()) {
  const at = Date.parse(read(root, "trickster.awayEndedAt"));
  return Number.isFinite(at) && at <= now && now - at <= 24 * 3600e3 && read(root, "trickster.mode").trim().toLowerCase() !== "away" ? new Date(at) : null;
}
const clearEnded = (root) => unset(root, "trickster.awayEndedAt");

function currentMode(root, config) {
  const configured = read(root, "trickster.mode");
  if (named(configured) !== "Away") return resolveMode({ configured, config });
  let until = Date.parse(read(root, "trickster.awayUntil"));
  if (!Number.isFinite(until) && configured.trim().toLowerCase() === "night") { // set by hand: away until the next morning
    until = nextMorning(config.modes.morning).getTime();
    git(root, "config", "--local", "trickster.awayUntil", new Date(until).toISOString());
  }
  if (until > Date.now()) return "Away";
  recordEnded(root, until);
  endAway(root);
  return config.modes.default;
}

/** Stores the mode for this clone (worktrees share it); an unknown mode throws, naming the four. Away: until = a Date
 * (default: the next morning). The mode is written before awayUntil: one without the other reads as the default */
function setMode(root, mode, { until, morning } = {}) {
  const found = named(mode);
  if (!found) throw new Error(`Mode: ${MODES.join(" | ")}`);
  clearEnded(root);
  git(root, "config", "--local", "trickster.mode", found.toLowerCase());
  if (found === "Away") git(root, "config", "--local", "trickster.awayUntil", (until || nextMorning(morning)).toISOString());
  else unset(root, "trickster.awayUntil");
  return found;
}

/** Pure: user (this PC's GitHub login) is the config's project.owner; an unread login or no owner is nobody */
function isOwner({ config, user = "" }) {
  const owner = String(config.project?.owner || "").trim().toLowerCase();
  return owner !== "" && owner === String(user).trim().toLowerCase();
}

/** The playbook's owner file on the owner's clone, else null */
const ownerPlaybook = ({ config, user }) => (isOwner({ config, user }) ? config.playbook.owner : null);

module.exports = { awayEndedAt, clearEnded, gitConfig: read, MODES, resolveMode, currentMode, setMode, endAway, nextMorning, isOwner, ownerPlaybook };
