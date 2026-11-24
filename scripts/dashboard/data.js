// What the dashboard's pages read, from trickster's own stores in the clone's state folder (spec "Created / changed"):
// the stories (store.js), the facts log, the running agents (<state>/agents-active.json, the agents-status hook's),
// the check results (<state>/checks/*.json, one per `trickster check`: { at, lanes: [{ name, status, seconds, … }] })
// and the session's hand-off. Read at each request; a file that is missing reads as nothing. Read-only but for the
// story changes the page's buttons make. Tests: test/phase6-dashboard.test.js.
const fs = require("node:fs");
const path = require("node:path");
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
    runs.push({ id, at: run.at || null, lanes, seconds: lanes.reduce((sum, lane) => sum + (Number(lane.seconds) || 0), 0), red: lanes.some((lane) => lane.status === "red") });
  }
  return runs.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0) || b.id.localeCompare(a.id));
}

/** A stamp that changes when any store the pages read changes (the page's live reload asks for it) */
function versionOf(dir) {
  const stat = (...parts) => { try { const one = fs.statSync(path.join(dir, ...parts)); return `${one.mtimeMs}:${one.size}`; } catch { return "-"; } };
  return [stat("stories.json"), stat("facts.jsonl"), stat("agents-active.json"), stat("checks"), stat("handoffs", "session.json")].join("|");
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
  return { store, config: store.config, list, facts, kinds, agents, checks: readChecks(store.dir), session: readSession(store.dir), now };
}

module.exports = { readState, readChecks, versionOf, RUN_ID };
