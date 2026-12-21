// Stale versions (#293 "What changed"): a running dashboard or a loaded plugin older than
// the version the main checkout pins (trickster.config.json `trickster`). Named in the dashboard header and at session
// start with its fix. Tests: test/dashboard/what-changed.test.js.
const { compareVersions } = require("./dev-version");
const { mainCheckout } = require("./main-checkout");

const VERSION = require("../../package.json").version;

/** The version main pins, or null (no main checkout, no config, no pin) */
function mainPin(root) {
  try { // the raw config (migration drops the format-13 pin) exact version, else the clone's own (current.json): docs/specs/update-no-chore-pr.md
    const main = mainCheckout(root) || root;
    return require("../../hooks/pinned").cloneVersion(JSON.parse(require("node:fs").readFileSync(require("node:path").join(main, "trickster.config.json"), "utf8")), require("./main-checkout").stateDir(main)) || null;
  } catch { return null; }
}

/** True when `running` sorts before `pin` (either unreadable: false) */
function older(running, pin) {
  try { return Boolean(running && pin) && compareVersions(running, pin) < 0; } catch { return false; }
}

const dashboardFix = "trickster dashboard --restart";

/** The session-start line for a running dashboard older than main's pin, or "" */
const dashboardLine = (running, pin) => (older(running, pin) ? `! The running dashboard is ${running}, main pins ${pin}: ${dashboardFix}` : "");

/** #337: a loaded plugin needs a reload only when its saved copy differs from TRICKSTER_RELOAD in a watched area. */
function pluginLine(stateDir, loaded, reload) {
  if (!reload) return "";
  const { needed, area } = require("./reload-needed").reloadNeeded(stateDir, loaded, reload);
  return needed ? `! The loaded plugin is older than ${reload}: type /reload-plugins (${area} changed)` : "";
}

module.exports = { VERSION, mainPin, older, dashboardFix, dashboardLine, pluginLine };
