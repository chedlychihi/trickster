// The open steps of the clone (#1256 value 1): each story's snapshot from the facts and the run log, then the rows table
// (workflow-map-events.js). Closed stories are dropped first, so old state says nothing. Snapshot keys not known here (spec,
// card, agents, run, review, ...) come from the caller's `more`. Test: test/unit/workflow-map-events.test.js.
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { rowsOf } = require("./workflow-map-events");
const { isWork } = require("./facts");
const { remoteBase } = require("../lib/branches");
const { localIdOf } = require("./sync");

/** This story's ship rows newer than the fact (an older row counts by its branch) → { done: the latest that contains
 * `head`, last: that one, else the latest } */
function shipsOf(id, fact, branch, head, runs, contains) {
  const own = runs.filter((row) => row.kind === "ship" && (row.story ? String(row.story) === String(id) : row.branch === branch) && Date.parse(row.at) > Date.parse(fact.ts));
  const done = own.findLast((row) => contains(head, String(row.sha || "")));
  return { done, last: done || own.at(-1) };
}

/** The first fact of this kind for the same commit: a built or approval reported again does not ask for a second ship */
const firstOf = (facts, fact) => facts.find((one) => one.kind === fact.kind && (one.data?.commit ?? one.data?.sha) === (fact.data?.commit ?? fact.data?.sha)) || fact;

/** Is `sha` the commit `head`, or does it contain it */
const containsIn = (root) => (head, sha) => {
  if (!head || !sha) return false;
  if (sha.startsWith(head)) return true;
  try { execFileSync("git", ["merge-base", "--is-ancestor", head, sha], { cwd: root, windowsHide: true, timeout: 20000, stdio: "ignore" }); return true; } catch { return false; } // not an ancestor, or not in this clone
};

const grouped = new WeakMap();
/** local story id → its facts, in the log's order; grouped once per read of the store (22,000 facts a story was 40 passes) */
function factsBy(list, clone) {
  let byId = grouped.get(list.facts);
  if (byId) return byId;
  grouped.set(list.facts, (byId = new Map()));
  for (const fact of list.facts) {
    const id = localIdOf(fact, clone);
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(fact);
  }
  return byId;
}

/** The newest tip of `branch` (here or as fetched) that holds the built commit: the ship's base merge and an agent's fix move
 * the head on, and verdicts, run and ship are asked there; none: the built commit */
const tipOf = (root, contains) => (branch, built) => [`refs/heads/${branch}`, `refs/remotes/origin/${branch}`].reduce((head, ref) => {
  if (!branch || !built) return head;
  let sha = "";
  try { sha = execFileSync("git", ["rev-parse", "--verify", "--quiet", ref], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 20000, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return head; } // no such ref
  return sha !== head && contains(head, sha) ? sha : head;
}, built);

/** The story's own keys { route, head?, built?, ship?, pr? }, or null for a closed story. `facts`: this story's, in the
 * log's order; `runs`: the run log; `contains(head, sha)`: the commit `sha` is or contains `head`; `base`: the base's ref */
function snapshotOf(item, facts, runs, { now, retentionDays = 30, contains, tip, base }) {
  if (item.stage === "done" || item.stage === "hold" || item.hold || item.inbox || item.resolution) return null;
  const at = facts.findLastIndex((fact) => fact.kind === "built");
  const fact = facts[at];
  const pr = item.link?.pr || Number(facts.findLast((one) => one.kind === "pr")?.data?.pr) || null; // the list links it only once GitHub showed it
  const story = { route: item.route?.path || "normal", ...(pr ? { pr } : {}) };
  if (!fact) return story;
  // merged after its last built, or a built older than the run log keeps (its ship row is gone)
  if (facts.slice(at + 1).some(isWork) || now - Date.parse(fact.ts) > retentionDays * 86400000) return null;
  const built = String(fact.data?.commit || "");
  const branch = fact.data?.branch || item.link?.branch;
  const { done, last } = shipsOf(item.id, firstOf(facts, fact), branch, built, runs, contains);
  if (!done && base && contains(built, base)) return null; // merged with no fact here: on GitHub's page, or by another clone (#1462)
  return { ...story, head: tip?.(branch, built) || built, built: { head: built, concerns: fact.data?.concerns === true }, ...(last ? { ship: { head: done ? built : last.sha, status: last.status } } : {}) };
}

/** → [{ item, story (the snapshot), row, who, waits? }] over the open stories; `more(item, story, facts)`: further keys */
function openSteps(store, { list = store.read(), more = () => ({}) } = {}) {
  const { root, config } = store;
  const Mode = require("../lib/workflow-mode");
  const settings = Mode.settingsOf(root);
  const profile = Mode.profileOf(root, config, settings);
  const all = {
    ci: config.prGate.ci, builders: profile.builders,
    autoMerge: require("../lib/switches").get(root, "autoMerge").value === "on" && require("../ship/start-cli").startCli(require("../lib/main-checkout").mainCheckout(root) || root, store.dir) !== null, // no CLI to start it: the merge is a call
    unattended: Mode.currentMode(root, config, store.now(), settings) === "Away" || profile.name === "night",
  };
  const contains = containsIn(root);
  const runs = require("../lib/runs").read(path.join(store.dir, "runs.jsonl"));
  const byId = factsBy(list, store.clone());
  const tip = tipOf(root, contains);
  return list.items.flatMap((item) => {
    const facts = byId.get(item.id) || [];
    const own = snapshotOf(item, facts, runs, { now: store.now(), retentionDays: config.state.retentionDays, contains, tip, base: remoteBase(config.branches.base) });
    if (!own) return [];
    const story = { ...all, ...own };
    Object.assign(story, more(item, story, facts));
    return rowsOf(story).map((row) => ({ item, story, ...row }));
  });
}

module.exports = { openSteps, snapshotOf, shipsOf, containsIn, firstOf, factsBy, tipOf };
