// What "live work" means (the context warning's /compact line) and which agents run. The checkpoint text is gone: a compact
// writes status.md (#698 part 2). Tests: test/*/session-checkpoint*.test.js.
const path = require("node:path");
const { readJson } = require("../lib/artifacts");

const LIVE_STAGES = ["doing", "tests", "building", "checks"];
const STALE_MS = 12 * 3600000; // as the agents-status hook drops an entry

/** The running agents (<state>/agents-active.json, the agents-status hook's), the stale ones left out */
function runningAgents(stateDir, now = Date.now()) {
  const read = readJson(path.join(stateDir, "agents-active.json"), [], { warn: () => {} });
  return (Array.isArray(read) ? read : []).filter((entry) => now - Date.parse(entry.since || 0) < STALE_MS);
}

/** Live work: an agent running, or a story in tests, building or checks with an open step */
const isLive = (list, agents) => agents.length > 0 || (list.items || []).some((item) => LIVE_STAGES.includes(item.stage) && (item.steps || []).some((step) => !step.done));

module.exports = { LIVE_STAGES, runningAgents, isLive };
