// What session start leaves running in the background (the setup runner, graphify, the dashboard's watcher;
// docs/specs/switch-part-c.md, security review F5): the lanes' and Codex's environment scrub plus trickster's own
// variables and gh's login ones, and below-normal priority. Tests: test/switch-part-c-background.test.js.
const os = require("node:os");
const { scrubEnvironment } = require("../lanes/environment");

const GH = ["GH_TOKEN", "GITHUB_TOKEN", "GH_HOST", "GH_ENTERPRISE_TOKEN", "GH_CONFIG_DIR", "XDG_CONFIG_HOME"];
// no secrets: a proxy, its CA certificates and gh's Linux keyring session (POSIX compares names case-sensitively)
const NETWORK = ["HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "ALL_PROXY"].flatMap((name) => [name, name.toLowerCase()])
  .concat(["SSL_CERT_FILE", "SSL_CERT_DIR", "NODE_EXTRA_CA_CERTS", "DBUS_SESSION_BUS_ADDRESS", "XDG_RUNTIME_DIR"]);

/**
 * The scrubbed environment: the lanes' list, plus gh's login variables (`gh: false` for a child that never calls gh:
 * the setup runner, graphify) and every TRICKSTER_* one (`trickster: false` for a third-party tool: graphify)
 */
const backgroundEnv = (env = process.env, { gh = true, trickster = true } = {}) => scrubEnvironment(env,
  [...NETWORK, ...(gh ? GH : []), ...(trickster ? Object.keys(env).filter((name) => /^TRICKSTER_/i.test(name)) : [])]);

/** Right after spawn: the child below normal; a vanished or fake pid is ignored */
function belowNormal(child) {
  if (!Number.isInteger(child?.pid) || child.pid <= 0) return;
  try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* the child already ended */ }
}

/** Right after spawn: the child at normal priority, whatever class this process inherited (Windows children inherit it, #634) */
function atNormal(child) {
  if (!Number.isInteger(child?.pid) || child.pid <= 0) return;
  try { os.setPriority(child.pid, os.constants.priority.PRIORITY_NORMAL); } catch { /* the child already ended */ }
}

module.exports = { backgroundEnv, belowNormal, atNormal };
