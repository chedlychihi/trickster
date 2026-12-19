// Derive story life points from facts, retaining their original times.
const { allAgentRuns } = require("./numbers");

const FACTS = { agreed: "spec-agreed", tests: "tests-written", built: "built", pr: "pr", merged: "merged" };

function factsOf(state, item) {
  const clone = state.store.clone();
  return state.facts.filter((fact) => { const found = /^(?:([a-z])-)?(\d+)$/.exec(String(fact.story ?? "")); return found && (!found[1] || found[1] === clone) && Number(found[2]) === item.id; });
}

function lifeOf(state, item) {
  const facts = factsOf(state, item);
  const first = (kind) => facts.find((fact) => fact.kind === kind)?.ts;
  const back = allAgentRuns(state.store.dir, state.now).filter((row) => row.story === item.id && row.outcome === "CHANGES").map((row) => row.at).sort().pop();
  const approved = facts.filter((fact) => fact.kind === "approved" && !fact.data?.carried && fact.via !== "forced").map((fact) => fact.ts).sort().pop();
  const life = { written: item.addedAt, ...Object.fromEntries(Object.entries(FACTS).map(([key, kind]) => [key, first(kind)])), approved, sentBack: back };
  return Object.fromEntries(Object.entries(life).filter(([, at]) => Number.isFinite(Date.parse(at))));
}

module.exports = { lifeOf, factsOf };
