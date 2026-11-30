// What session start leaves running in the background (the setup runner, graphify, the dashboard's watcher;
// docs/specs/switch-part-c.md, security review F5): the lanes' and Codex's environment scrub plus trickster's own
// variables and gh's login ones, and below-normal priority. Tests: test/switch-part-c-background.test.js.
const os = require("node:os");
const { scrubEnvironment } = require("../lanes/environment");

const GH = ["GH_TOKEN", "GITHUB_TOKEN", "GH_HOST", "GH_ENTERPRISE_TOKEN", "GH_CONFIG_DIR", "XDG_CONFIG_HOME"];

/**
 * The scrubbed environment: the lanes' list, plus gh's login variables (`gh: false` for a child that never calls gh:
 * the setup runner, graphify) and every TRICKSTER_* one (`trickster: false` for a third-party tool: graphify)
 */
const backgroundEnv = (env = process.env, { gh = true, trickster = true } = {}) => scrubEnvironment(env,
  [...(gh ? GH : []), ...(trickster ? Object.keys(env).filter((name) => /^TRICKSTER_/i.test(name)) : [])]);

/** Right after spawn: the child below normal; a vanished or fake pid is ignored */
function belowNormal(child) {
  if (!Number.isInteger(child?.pid) || child.pid <= 0) return;
  try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* the child already ended */ }
}

module.exports = { backgroundEnv, belowNormal };
