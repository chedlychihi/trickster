// The merge's final watcher tick: one PR, the already-open store, no global sync/view/agent work.
const { readFacts } = require("./facts");

function repair(store, number, { env, cwd }) {
  const { closedPrs, factsOf } = require("./watcher");
  let prs;
  try { prs = closedPrs({ env, cwd }).filter((pr) => pr.number === number && pr.state === "MERGED"); }
  catch (error) { return { error: `GitHub not read: ${error.message}` }; }
  if (!prs.length) return { error: `PR #${number} merge not observed` };
  const known = readFacts(store.factsFile).facts;
  // Match even a previously recorded merge so an interrupted reconcile can finish without a second fact.
  const found = factsOf(store.read(), prs, [], store.clone(), store.dir).facts.filter((fact) => fact.own);
  let recorded = 0;
  for (const { own, ...fact } of found) {
    if (known.some((one) => one.kind === fact.kind && one.data?.pr === number && String(one.story) === fact.story)) continue;
    const done = store.record(fact, { reconcile: false });
    if (done.error) return done;
    recorded += 1;
  }
  const only = found.map((fact) => require("./clone").parseRef(fact.story).id);
  const done = only.length ? store.reconcile({ only }) : {};
  return done.error ? done : { status: 200, recorded, foreign: 0, refusals: done.refusals || [] };
}

module.exports = { repair };
