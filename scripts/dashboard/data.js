// Read one dashboard state from story, fact, agent, job and check records. Project-neutral; no markup.
const fs = require("node:fs");
const path = require("node:path");
const { openStore } = require("../story/store");
const { readFacts } = require("../story/facts");
const { readSession } = require("../story/handoffs");
const { readJson } = require("../lib/artifacts");
const { agentsOf } = require("./running");
const { columnOf } = require("./placement");
const { shownNeeds } = require("../story/steps");
const { stagesOf, extensionKinds } = require("../story/stages");

const { RUN_ID, readChecks } = require("../lib/check-runs"); // moved to lib/check-runs.js (#698)

/** No main stories (#1192): `parent` and `level` are never sent, so the page reads "no bigger story" */
const flat = ({ parent, level, ...item }) => item;
const stamp = (file) => { try { const one = fs.statSync(file); return `${one.size}:${one.mtimeMs}`; } catch { return "-"; } };

/** The state the sent rows are drawn from */
const unparented = (state) => ({ ...state, list: { ...state.list, items: state.list.items.map(flat) } });

/** The state a page draws from: { store, config, list, facts, kinds, agents, checks, session, now } */
function readState(root, { now = Date.now() } = {}) {
  const store = openStore(root);
  // taken before the reads: a write during them shows as a change at the next read (story-view.js keeps by these)
  const stamps = ["stories.json", "facts.jsonl", "view.json"].map((name) => stamp(path.join(store.dir, name))).join("|");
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
  const background = require("../story/agent-pulse").rowsOf(store.dir, now);
  const agents = agentsOf(readJson(path.join(store.dir, "agents-active.json"), [], { warn: () => {} }), { now, background })
    .filter((agent) => list.items.find((item) => item.id === agent.story)?.stage !== "done" && (agent.waits || !stoppedAfter(agent)));
  let names = [];
  try { names = fs.readdirSync(path.join(store.dir, "codex")).filter((name) => /^\d+\.json$/.test(name)); } catch { /* Codex has no jobs yet. */ }
  const jobs = names.map((name) => readJson(path.join(store.dir, "codex", name), null, { warn: () => {} })).filter(Boolean);
  let cards = [];
  try { cards = fs.readdirSync(path.join(store.dir, "cards")).filter((name) => name.endsWith(".json")).map((name) => {
    const card = readJson(path.join(store.dir, "cards", name), null, { warn: () => {} });
    return card && { ...card, story: Number(name.slice(0, -5)) };
  }).filter(Boolean); } catch { /* No Codex cards. */ }
  // a finished story that a project's stage after Merge still draws stays on the board (#1175)
  const stages = stagesOf(store.config?.extensions || []).stages, extra = extensionKinds(store.config);
  const waits = (item) => item.stage === "done" && columnOf(item, stages, kinds, null, extra) !== "done";
  // #1273 value 11: the page gets one open question a story; the list keeps its hidden `view` and `facts`
  const drawn = Object.create(Object.prototype, { ...Object.getOwnPropertyDescriptors(list), items: { value: list.items.map(shownNeeds), enumerable: true, writable: true, configurable: true } });
  // the story window names every waiting question, so it reads the needs-you lines `drawn` narrows (#1356)
  const needsOf = (id) => list.items.find((item) => item.id === id)?.needs;
  return { stamps, waits, needsOf, root, store, config: store.config, list: drawn, plan, drift, facts, kinds, agents, jobs, codexCards: cards, checks: readChecks(store.dir), agentRuns: require("../lib/agent-runs").readAgentRuns(store.dir, now), session: readSession(store.dir), now };
}

module.exports = { readState, readChecks, flat, unparented, RUN_ID };
