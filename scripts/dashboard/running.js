// Active agent rows, with their story and last tool; stale or stopped agents are left out.
const STALE_MS = 12 * 3600000;
const storyOf = (job) => { const id = /^#(\d+)(?!\d)/.exec(String(job ?? ""))?.[1]; return id ? Number(id) : null; };

/** Pure: the agents of the list's entries: [{ role, story, job, doing, since, session_id? }] */
function agentsOf(entries, { now = Date.now(), background = [] } = {}) {
  return (Array.isArray(entries) ? entries : [])
    .filter((entry) => entry && typeof entry === "object" && typeof entry.role === "string" && now - (Date.parse(entry.since) || 0) < STALE_MS && require("../story/agent-pulse").listed(entry, background, now))
    .map((entry) => ({ ...(entry.stoppedAt ? { waits: true } : {}), role: entry.role, story: storyOf(entry.job), job: String(entry.job ?? ""), doing: entry.doing ? String(entry.doing) : null, since: entry.since || null, cloud: entry.cloud === true, doingAt: entry.doingAt || null, ...(entry.model ? { model: String(entry.model) } : {}), ...(entry.agentId ? { agentId: String(entry.agentId) } : {}), ...(entry.session_id ? { session_id: String(entry.session_id) } : {}) }));
}

module.exports = { agentsOf };
