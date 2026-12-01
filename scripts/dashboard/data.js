// What the dashboard's pages read, from trickster's own stores in the clone's state folder (spec "Created / changed"):
// the stories (store.js), the facts log, the running agents (<state>/agents-active.json, the agents-status hook's),
// the check results (<state>/checks/*.json, one per `trickster check`: { at, lanes: [{ name, status, seconds, … }] })
// and the session's hand-off. Read at each request; a file that is missing reads as nothing. Read-only but for the
// story changes the page's buttons make. Tests: test/phase6-dashboard.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { openStore } = require("../story/store");
const { readFacts } = require("../story/facts");
const { readSession } = require("../story/handoffs");
const { readJson } = require("../lib/artifacts");
const { agentsOf } = require("./running");

const RUN_ID = /^[\w-]{1,80}$/;

/** The check results newest first: [{ id, at, lanes, seconds, red }]; a file that does not parse is left out */
function readChecks(dir) {
  const folder = path.join(dir, "checks");
  let names = [];
  try { names = fs.readdirSync(folder).filter((name) => name.endsWith(".json")); } catch { return []; }
  const runs = [];
  for (const name of names) {
    const id = name.slice(0, -5);
    if (!RUN_ID.test(id)) continue;
    const run = readJson(path.join(folder, name), null, { warn: () => {} });
    if (!run || !Array.isArray(run.lanes)) continue;
    const lanes = run.lanes.filter((lane) => lane && typeof lane.name === "string");
    runs.push({ id, at: run.at || null, pid: run.pid, branch: run.branch, sha: run.sha, pr: run.pr, story: run.story, stopped: run.stopped,
      kind: run.kind, prs: Array.isArray(run.prs) ? run.prs : undefined, steps: Array.isArray(run.steps) ? run.steps : undefined, lanes, seconds: lanes.reduce((sum, lane) => sum + (Number(lane.seconds) || 0), 0), red: lanes.some((lane) => lane.status === "red") });
  }
  return runs.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0) || b.id.localeCompare(a.id));
}

/** One signature for every store the pages read, including edits within existing result/job files. */
function versionOf(dir) {
  const hash = crypto.createHash("sha256");
  const file = (name) => { hash.update(name); try { hash.update(fs.readFileSync(path.join(dir, name))); } catch { hash.update("-"); } };
  for (const name of ["stories.json", "facts.jsonl", "agents-active.json"]) file(name);
  for (const folder of ["checks", "handoffs", "cards", "codex"]) {
    let names = [];
    try { names = fs.readdirSync(path.join(dir, folder)).sort(); } catch { /* No records yet. */ }
    for (const name of names) if (/\.(json|md)$/.test(name)) file(path.join(folder, name));
  }
  return hash.digest("hex");
}

/** The state a page draws from: { store, config, list, facts, kinds, agents, checks, session, now } */
function readState(root, { now = Date.now() } = {}) {
  const store = openStore(root);
  const list = store.read();
  const facts = readFacts(store.factsFile).facts;
  const clone = store.clone();
  // Each story's fact kinds (an extension stage ends with one); a fact names a story "<clone>-<n>" or "<n>"
  const kinds = new Map();
  for (const fact of facts) {
    const found = /^(?:([a-z])-)?(\d+)$/.exec(String(fact.story ?? ""));
    if (!found || (found[1] && found[1] !== clone)) continue;
    const id = Number(found[2]);
    if (!kinds.has(id)) kinds.set(id, new Set());
    kinds.get(id).add(fact.kind);
  }
  const agents = agentsOf(readJson(path.join(store.dir, "agents-active.json"), [], { warn: () => {} }), { now });
  let names = [];
  try { names = fs.readdirSync(path.join(store.dir, "codex")).filter((name) => /^\d+\.json$/.test(name)); } catch { /* Codex has no jobs yet. */ }
  const jobs = names.map((name) => readJson(path.join(store.dir, "codex", name), null, { warn: () => {} })).filter(Boolean);
  let cards = [];
  try { cards = fs.readdirSync(path.join(store.dir, "cards")).filter((name) => name.endsWith(".json")).map((name) => {
    const card = readJson(path.join(store.dir, "cards", name), null, { warn: () => {} });
    return card && { ...card, story: Number(name.slice(0, -5)) };
  }).filter(Boolean); } catch { /* No Codex cards. */ }
  return { root, store, config: store.config, list, facts, kinds, agents, jobs, codexCards: cards, checks: readChecks(store.dir), agentRuns: require("../lib/agent-runs").readAgentRuns(store.dir, now), session: readSession(store.dir), now };
}

module.exports = { readState, readChecks, versionOf, RUN_ID };
