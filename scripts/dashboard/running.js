// Running now: the agents at work, from the agents-status hook's list (<state>/agents-active.json: { role, job, since,
// doing }), each with its story ("#<id> <title>" in its job) and what it does; an entry over 12 h old is left out (the
// hook drops it at its next write). Drawn on the Board's strip, on Today and on its own page.
// Tests: test/phase6-dashboard.test.js.
const { esc, ago, icon } = require("./html");

const STALE_MS = 12 * 3600000;
const storyOf = (job) => { const id = /^#(\d+)(?!\d)/.exec(String(job ?? ""))?.[1]; return id ? Number(id) : null; };

/** Pure: the agents of the list's entries: [{ role, story, job, doing, since }] */
function agentsOf(entries, { now = Date.now() } = {}) {
  return (Array.isArray(entries) ? entries : [])
    .filter((entry) => entry && typeof entry === "object" && typeof entry.role === "string" && now - (Date.parse(entry.since) || 0) < STALE_MS)
    .map((entry) => ({ role: entry.role, story: storyOf(entry.job), job: String(entry.job ?? ""), doing: entry.doing ? String(entry.doing) : null, since: entry.since || null }));
}

/** The agents as rows; none: a quiet line */
function runningRows(agents, { now = Date.now() } = {}) {
  if (!agents.length) return '<p class="empty" data-running-none>No agent at work.</p>';
  return `<ul class="running" data-running>${agents.map((agent) => `<li data-agent="${esc(agent.role)}">${icon("play", 12)}<b>${esc(agent.role)}</b>`
    + `${agent.story ? ` <a href="/story/${agent.story}">${esc(agent.job)}</a>` : ` <span>${esc(agent.job)}</span>`}`
    + `${agent.doing ? ` <span class="muted">${esc(agent.doing)}</span>` : ""}<span class="faint">${agent.since ? esc(ago(agent.since, now)) : ""}</span></li>`).join("")}</ul>`;
}

/** The Running now page */
const runningPage = (state) => `<section class="card"><h2>Agents at work</h2>${runningRows(state.agents, state)}</section>`;

module.exports = { agentsOf, runningRows, runningPage };
