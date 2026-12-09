// Process priority for agents' own work under a profile whose `priority` is low (#813, docs/specs/work-profiles.md; before: away):
// a child starts below normal (Windows below-normal class, nice 10 on Unix; its children inherit it), so a game or the
// browser stays smooth. The caller decides (the profile's priority knob); check, ship and merge lanes never use it (#281).
// Tests: test/attended-away-rules.test.js.
const os = require("node:os");

/** Right after spawn: the child runs below normal; a vanished pid is ignored */
function lowerPriority(child) {
  if (!child?.pid) return;
  try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* the child already ended */ }
}

module.exports = { lowerPriority };
