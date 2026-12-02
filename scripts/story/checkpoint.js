// The session checkpoint's text, from the state alone (docs/specs/session-checkpoint.md, Flow 3): the batch goal, the
// path left, one line per story in progress, the running agents; at most 4000 characters. Also what "live work" means
// (the context warning's /compact line). Tests: test/session-checkpoint*.test.js.
const path = require("node:path");
const { readJson } = require("../lib/artifacts");

const LIVE_STAGES = ["doing", "tests", "building", "checks"];
const PAST = ["done", "merge"];
const MAX = 4000;
const STALE_MS = 12 * 3600000; // as the agents-status hook drops an entry
const one = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

/** The running agents (<state>/agents-active.json, the agents-status hook's), the stale ones left out */
function runningAgents(stateDir, now = Date.now()) {
  const read = readJson(path.join(stateDir, "agents-active.json"), [], { warn: () => {} });
  return (Array.isArray(read) ? read : []).filter((entry) => now - Date.parse(entry.since || 0) < STALE_MS);
}

const inProgress = (list) => (list.items || []).filter((item) => LIVE_STAGES.includes(item.stage));
const openStep = (item) => (item.steps || []).find((step) => !step.done);

/** Live work: an agent running, or a story in tests, building or checks with an open step */
const isLive = (list, agents) => agents.length > 0 || inProgress(list).some((item) => openStep(item));

/** The checkpoint text; titles leave the "Path left" line first, then the last "In flight" lines become a count */
function checkpointText(list, agents, { trigger, at }) {
  const batch = list.batch && Array.isArray(list.batch.ids) ? list.batch : null;
  const byId = (id) => (list.items || []).find((item) => item.id === id);
  const left = batch ? batch.ids.map(byId).filter((item) => item && !PAST.includes(item.stage)) : [];
  const pathLine = (titles) => `Path left: ${left.map((item) => `#${item.id}${titles ? ` (${one(item.title)})` : ""}`).join(", ")}`;
  const flight = inProgress(list).map((item) => `In flight: #${item.id} (${one(item.title)}): ${item.stage}, ${item.link?.branch || "no branch"}, next: ${one(openStep(item)?.text) || "none"}`);
  const agentLine = `Agents: ${agents.map((agent) => `${agent.role}${/^#(\d+)/.exec(agent.job || "") ? ` on #${/^#(\d+)/.exec(agent.job)[1]}` : ""}`).join(", ") || "none"}`;
  const build = (titles, shown) => [`Checkpoint (${trigger} compact, ${at})`, `Goal: ${one(batch?.goal || batch?.name) || "none"}`, ...(left.length ? [pathLine(titles)] : []),
    ...flight.slice(0, shown), agentLine, ...(shown < flight.length ? [`+${flight.length - shown} more (trickster story list)`] : [])].join("\n");
  for (const titles of [true, false]) {
    for (let shown = flight.length; shown >= (titles ? flight.length : 0); shown -= 1) {
      const text = build(titles, shown);
      if (text.length <= MAX) return text;
    }
  }
  return build(false, 0).slice(0, MAX); // shortcut: a path of hundreds of stories is cut blind; show its ids in the next version
}

module.exports = { LIVE_STAGES, runningAgents, isLive, checkpointText };
