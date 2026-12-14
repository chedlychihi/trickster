// Running now: the agents at work, from the agents-status hook's list (<state>/agents-active.json: { role, job, since,
// doing, session_id }), each with its story ("#<id> <title>" in its job) and what it does; an entry over 12 h old is left out (the
// hook drops it at its next write). Drawn on the Board; run-rows.js owns check records and the combined strip.
// Tests: test/phase6-dashboard.test.js.
const STALE_MS = 12 * 3600000;
const storyOf = (job) => { const id = /^#(\d+)(?!\d)/.exec(String(job ?? ""))?.[1]; return id ? Number(id) : null; };

/** Pure: the agents of the list's entries: [{ role, story, job, doing, since, session_id? }] */
function agentsOf(entries, { now = Date.now() } = {}) {
  return (Array.isArray(entries) ? entries : [])
    .filter((entry) => entry && typeof entry === "object" && typeof entry.role === "string" && now - (Date.parse(entry.since) || 0) < STALE_MS)
    .map((entry) => ({ role: entry.role, story: storyOf(entry.job), job: String(entry.job ?? ""), doing: entry.doing ? String(entry.doing) : null, since: entry.since || null, cloud: entry.cloud === true, ...(entry.agentId ? { agentId: String(entry.agentId) } : {}), ...(entry.session_id ? { session_id: String(entry.session_id) } : {}) }));
}

module.exports = { agentsOf };
