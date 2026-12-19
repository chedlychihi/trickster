// Read one dashboard state from story, fact, agent, job and check records. Project-neutral; no markup.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { openStore } = require("../story/store");
const { readFacts } = require("../story/facts");
const { readSession } = require("../story/handoffs");
const { readJson } = require("../lib/artifacts");
const { agentsOf } = require("./running");

const { RUN_ID, readChecks } = require("../lib/check-runs"); // moved to lib/check-runs.js (#698)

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
  const plan = require("../story/tracks").readPlan(store.dir);
  const drift = require("../story/drift").storyDrift({ list, plan });
  const facts = list.facts || readFacts(store.factsFile).facts; // the facts this read already parsed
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
  // an agent shows between its start and its stop fact, never after its story is Done (#890); a stop before its start does not hide it
  const stoppedAfter = (agent) => facts.some((fact) => fact.kind === "agent-stopped" && fact.data?.role === agent.role && Date.parse(fact.ts) > (Date.parse(agent.since) || 0)
    && String(fact.story ?? "").replace(/^[^-]+-/, "") === String(agent.story));
  const agents = agentsOf(readJson(path.join(store.dir, "agents-active.json"), [], { warn: () => {} }), { now })
    .filter((agent) => list.items.find((item) => item.id === agent.story)?.stage !== "done" && !stoppedAfter(agent));
  let names = [];
  try { names = fs.readdirSync(path.join(store.dir, "codex")).filter((name) => /^\d+\.json$/.test(name)); } catch { /* Codex has no jobs yet. */ }
  const jobs = names.map((name) => readJson(path.join(store.dir, "codex", name), null, { warn: () => {} })).filter(Boolean);
  let cards = [];
  try { cards = fs.readdirSync(path.join(store.dir, "cards")).filter((name) => name.endsWith(".json")).map((name) => {
    const card = readJson(path.join(store.dir, "cards", name), null, { warn: () => {} });
    return card && { ...card, story: Number(name.slice(0, -5)) };
  }).filter(Boolean); } catch { /* No Codex cards. */ }
  return { root, store, config: store.config, list, plan, drift, facts, kinds, agents, jobs, codexCards: cards, checks: readChecks(store.dir), agentRuns: require("../lib/agent-runs").readAgentRuns(store.dir, now), session: readSession(store.dir), now };
}

module.exports = { readState, readChecks, versionOf, RUN_ID };
