// Which CLI a merge or ship started by trickster itself runs (#1256): the main checkout's verified pinned copy, so a
// branch's own gate code never judges it. Test: test/unit/start-cli.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { verifyCopy, cloneVersion, gitPaths } = require("../../hooks/pinned");

const OWN = path.join(__dirname, "..", "..");
const same = (a, b) => { try { return fs.realpathSync.native(a) === fs.realpathSync.native(b); } catch { return false; } };

/** → the file to run, or null: no verified copy and this code is a checkout of that repository, so nothing is started */
function startCli(main, stateDir) {
  let raw = null;
  try { raw = JSON.parse(fs.readFileSync(path.join(main, "trickster.config.json"), "utf8")); } catch { raw = null; } // no config: no pin
  const pin = raw && cloneVersion(raw, stateDir);
  const copy = pin ? verifyCopy(stateDir, pin) : null;
  if (copy && !copy.problem) return path.join(copy.dir, "bin", "trickster.js");
  const here = gitPaths(OWN);
  return here && same(here.main, main) ? null : path.join(OWN, "bin", "trickster.js");
}

module.exports = { startCli };
