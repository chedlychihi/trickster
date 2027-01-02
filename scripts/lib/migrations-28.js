// Format 28 (#1492, docs/specs/planning-gets-simpler.md, value 12): what the removed parts left in a project goes. This
// clone's own settings of a removed key are deleted by REPAIR_SHIP (config-work.js).
const { dropOld } = require("./config-work");

const held = (raw) => Object.entries(raw?.work?.profiles || {})
  .filter(([, one]) => one?.pointsDays !== undefined).map(([name]) => `work.profiles.${name}.pointsDays`);

const STEP = {
  to: 28,
  report: true, // the state lines are what `state` returns
  state: (dir) => require("../story/migrate-planning").migrate(dir),
  notice: (raw) => (held(raw).length ? `removed ${held(raw).join(", ")}: the re-check of old points is gone` : null),
  config: dropOld, // also for a file read before its update: parseConfig runs the steps before the schema check
};

module.exports = { STEP };
