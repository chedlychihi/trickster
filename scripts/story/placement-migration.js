// #1005: format 18 is state-only. Overflow is deliberately left unfiled, including on later updates.
const fs = require("node:fs");
const path = require("node:path");
const { withLock, writeJson } = require("../lib/artifacts");
const { readState } = require("../lib/state-read");
const { loadConfig } = require("../lib/config");
const P = require("./placement");

function migrate(dir) {
  const file = path.join(dir, "stories.json");
  return withLock(file, () => {
    const list = readState(file, null);
    if (!Array.isArray(list?.items)) return null;
    if (list.placementMigrated === 18) { P.project(dir, list.trackPlacement); return null; }
    let root = path.dirname(dir);
    while (!fs.existsSync(path.join(root, "trickster.config.json")) && path.dirname(root) !== root) root = path.dirname(root);
    const config = loadConfig(root) || {};
    const prepared = P.prepare(dir, { list }, list.items.map((item) => item.id), { config, overflow: true });
    if (prepared.error) throw prepared.stateError || new Error(prepared.error);
    writeJson(file, { ...prepared.list, placementMigrated: 18 });
    P.project(dir, prepared.list.trackPlacement);
    require("./copies").baseline(dir);
    return "stories: open trackless stories placed by parent, map or General; overflow stays unfiled";
  });
}

module.exports = { migrate };
