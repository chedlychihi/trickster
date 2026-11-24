// The orchestration mode (spec round 2: Light / Normal / Turbo / Night) and the owner (spec "Who can do what": the
// playbook's owner part is the owner's clone only, owner named in the config's `project.owner`). The mode is this
// clone's `git config trickster.mode`, else the config's `modes.default`. Tests: test/phase2-config.test.js.
const { execFileSync } = require("node:child_process");
const { MODES } = require("./config");

const named = (value) => MODES.find((mode) => mode.toLowerCase() === String(value || "").trim().toLowerCase());

/** Pure: configured = this clone's setting (any case), else the config's default */
const resolveMode = ({ configured = "", config }) => named(configured) || config.modes.default;

const git = (root, ...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim();

function currentMode(root, config) {
  let configured = "";
  try { configured = git(root, "config", "--get", "trickster.mode"); } catch { /* not set (git exits 1): the default */ }
  return resolveMode({ configured, config });
}

/** Stores the mode for this clone (worktrees share it); an unknown mode throws, naming the four */
function setMode(root, mode) {
  const found = named(mode);
  if (!found) throw new Error(`Mode: ${MODES.join(" | ")}`);
  git(root, "config", "--local", "trickster.mode", found.toLowerCase());
  return found;
}

/** Pure: user (this PC's GitHub login) is the config's project.owner; an unread login or no owner is nobody */
function isOwner({ config, user = "" }) {
  const owner = String(config.project?.owner || "").trim().toLowerCase();
  return owner !== "" && owner === String(user).trim().toLowerCase();
}

/** The playbook's owner file on the owner's clone, else null */
const ownerPlaybook = ({ config, user }) => (isOwner({ config, user }) ? config.playbook.owner : null);

module.exports = { MODES, resolveMode, currentMode, setMode, isOwner, ownerPlaybook };
