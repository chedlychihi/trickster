// #1005: format 18 is state-only. Open stories without a track go to their parent's, a mapped one or General; overflow is
// deliberately left unfiled, including on later updates. Runs before the format 22 step, on plan.json.
// Tests: test/lib/plan-upkeep-migration.test.js, test/lib/story-general-full.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { withLock, writeJson } = require("../lib/artifacts");
const { readState } = require("../lib/state-read");
const { loadConfig } = require("../lib/config");
const { matches } = require("./filing");
const T = require("./tracks");

const closed = (item) => item.stage === "done" || item.doneAt || item.resolution;

/** Pure: parents first, the config's map in track order, then General → { plan, unfiled: ids with no room } */
function place(plan, list, ids, config = {}) {
  const active = T.activeOf(plan).map((one) => ({ ...one, stories: [...one.stories] }));
  const home = (id) => active.find((one) => one.stories.includes(id));
  const byId = new Map(list.items.map((item) => [item.id, item]));
  const wanted = new Set(ids), seen = new Set(), unfiled = [];
  const put = (id) => {
    if (seen.has(id)) return;
    seen.add(id);
    const item = byId.get(id);
    if (!item || closed(item) || home(id)) return;
    if (wanted.has(item.parent)) put(item.parent);
    let target = home(item.parent) || active.find((one) => Object.hasOwn(config.tracks || {}, one.id) && matches(item, config.tracks[one.id]));
    if (!target) {
      target = active.find((one) => one.id === "general");
      // Closed stories never fill the catch-all: a merged story leaves it when room is needed.
      if (target && target.stories.length >= T.MAX.stories) target.stories = target.stories.filter((one) => !(byId.has(one) && closed(byId.get(one))));
      if (!target && active.length < T.MAX.tracks) {
        target = { id: "general", name: "General", direction: "Stories with no other track", stories: [], retiredAt: null };
        active.push(target);
      }
    }
    if (!target || target.stories.length >= T.MAX.stories) { unfiled.push(id); return; }
    target.stories.push(id);
  };
  ids.forEach(put);
  return { plan: { ...plan, tracks: [...active, ...(plan.tracks || []).filter((one) => one.retiredAt)] }, unfiled };
}

function migrate(dir) {
  const file = path.join(dir, "stories.json"), planFile = path.join(dir, "plan.json");
  return withLock(file, () => {
    const list = readState(file, null);
    if (!Array.isArray(list?.items) || list.placementMigrated === 18) return null;
    let root = path.dirname(dir);
    while (!fs.existsSync(path.join(root, "trickster.config.json")) && path.dirname(root) !== root) root = path.dirname(root);
    const before = { version: 1, tracks: [], needs: [], ...readState(planFile, {}) };
    if (before.version > 1) throw new Error("plan.json was written by a newer trickster");
    const placed = place(before, list, list.items.map((item) => item.id), loadConfig(root) || {});
    if (JSON.stringify(placed.plan) !== JSON.stringify(before)) writeJson(planFile, placed.plan);
    writeJson(file, { ...list, placementMigrated: 18 });
    require("./copies").baseline(dir);
    return "stories: open trackless stories placed by parent, map or General; overflow stays unfiled";
  });
}

module.exports = { migrate, place };
