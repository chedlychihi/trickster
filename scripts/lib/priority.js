// Process priority while the user is away (docs/specs/attended-away.md, "Priority"): lane and Codex processes start below
// normal (Windows below-normal class, nice 10 on Unix; their children inherit it), so a game or the browser stays smooth.
// `modes.awayPriority: "normal"` turns it off. Tests: test/attended-away-rules.test.js.
const os = require("node:os");

function awayPriority(root) {
  try { return require("./config").loadConfig(root)?.modes.awayPriority; } catch { return "below-normal"; } // an unreadable config keeps the default
}

/** Right after spawn: the child runs below normal, unless the config says normal; a vanished pid is ignored */
function lowerPriority(child, root = process.cwd()) {
  if (!child?.pid || awayPriority(root) === "normal") return;
  try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* the child already ended */ }
}

/** lowerPriority, only while this clone's mode is Away */
function lowerWhenAway(child, root) {
  try {
    const { currentMode } = require("./workflow-mode");
    const config = require("./config").loadConfig(root);
    if (config && currentMode(root, config) === "Away") lowerPriority(child, root);
  } catch { /* no git or no config: not away */ }
}

module.exports = { lowerPriority, lowerWhenAway };
