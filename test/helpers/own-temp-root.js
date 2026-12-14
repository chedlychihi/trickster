// Preloaded with `node --require` into a spawned bin/trickster.js by test/helpers/own-temp.js (#920): the child takes the test's
// root in-process (useRoot), so it never reaches the owner's real ~/.trickster, and writes what its temp folder was at exit.
// Registered first, so its exit listener runs before the run folder is removed.
const fs = require("node:fs");
const os = require("node:os");

require("../../scripts/lib/own-temp").useRoot(process.env.TRICKSTER_TEST_ROOT);
process.on("exit", () => {
  try {
    fs.writeFileSync(process.env.TRICKSTER_TEST_LOG, JSON.stringify({ temp: process.env.TEMP, tmpdir: os.tmpdir(), there: fs.existsSync(os.tmpdir()), run: process.env.TRICKSTER_RUN_TEMP || null }));
  } catch { /* the test sees no log */ }
});
