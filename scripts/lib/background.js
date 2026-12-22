// What session start leaves running in the background (the setup runner, the dashboard's watcher;
// docs/specs/switch-part-c.md, security review F5): the lanes' and Codex's environment scrub plus trickster's own
// variables and gh's login ones, and below-normal priority. Tests: test/install/switch-part-c-background.test.js.
const os = require("node:os");
const { scrubEnvironment } = require("../lanes/environment");
const { putBack } = require("./own-temp");

const GH = ["GH_TOKEN", "GITHUB_TOKEN", "GH_HOST", "GH_ENTERPRISE_TOKEN", "GH_CONFIG_DIR", "XDG_CONFIG_HOME"];
// no secrets: a proxy, its CA certificates and gh's Linux keyring session (POSIX compares names case-sensitively)
const NETWORK = ["HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "ALL_PROXY"].flatMap((name) => [name, name.toLowerCase()])
  .concat(["SSL_CERT_FILE", "SSL_CERT_DIR", "NODE_EXTRA_CA_CERTS", "DBUS_SESSION_BUS_ADDRESS", "XDG_RUNTIME_DIR"]);

/**
 * The scrubbed environment: the lanes' list, plus gh's login variables (`gh: false` for a child that never calls gh:
 * the setup runner) and every TRICKSTER_* one (`trickster: false` for a third-party tool)
 */
const backgroundEnv = (env = process.env, { gh = true, trickster = true } = {}) => putBack(scrubEnvironment(env, // #920: the system's temp values back, the program makes its own folder
  [...NETWORK, ...(gh ? GH : []), ...(trickster ? Object.keys(env).filter((name) => /^TRICKSTER_/i.test(name)) : [])]), env);

/** Right after spawn: the child at `level`; a vanished or fake pid is ignored */
function setLevel(child, level) {
  if (!Number.isInteger(child?.pid) || child.pid <= 0) return;
  try { os.setPriority(child.pid, level); } catch { return; } // the child already ended
}
const belowNormal = (child) => setLevel(child, os.constants.priority.PRIORITY_BELOW_NORMAL);
/** Normal, whatever class this process inherited (Windows children inherit it, #634); on POSIX best effort: raising needs privilege */
const atNormal = (child) => setLevel(child, os.constants.priority.PRIORITY_NORMAL);

module.exports = { backgroundEnv, belowNormal, atNormal };
