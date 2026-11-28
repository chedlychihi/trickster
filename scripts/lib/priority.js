// Process priority for agents' own work while the user is away (docs/specs/attended-away.md, "Priority"): a child starts
// below normal (Windows below-normal class, nice 10 on Unix; its children inherit it), so a game or the browser stays
// smooth. Check, ship and merge lanes never use it (#281). `modes.awayPriority: "normal"` turns it off. Tests:
// test/attended-away-rules.test.js.
const os = require("node:os");

function awayPriority(root) {
  try { return require("./config").loadConfig(root)?.modes.awayPriority; } catch { return "below-normal"; } // an unreadable config keeps the default
}

/** Right after spawn: the child runs below normal, unless the config says normal; a vanished pid is ignored */
function lowerPriority(child, root = process.cwd()) {
  if (!child?.pid || awayPriority(root) === "normal") return;
  try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* the child already ended */ }
}

module.exports = { lowerPriority };
