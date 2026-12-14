// A story's life (docs/specs/new-dashboard-data.md, Spec value 1; #947): when it was written, agreed, got its tests, was built, sent back,
// got a PR and merged, as ISO times; what is unknown is not a key. From the story, the facts and the agent runs only (never the checks folder).
// Tests: test/dashboard/new-data-fields.test.js.
const { allAgentRuns } = require("./numbers");

const FACTS = { agreed: "spec-agreed", tests: "tests-written", built: "built", pr: "pr", merged: "merged" };

function lifeOf(state, item) {
  const clone = state.store.clone();
  const mine = (fact) => { const found = /^(?:([a-z])-)?(\d+)$/.exec(String(fact.story ?? "")); return found && (!found[1] || found[1] === clone) && Number(found[2]) === item.id; };
  const facts = state.facts.filter(mine);
  const first = (kind) => facts.find((fact) => fact.kind === kind)?.ts;
  const back = allAgentRuns(state.store.dir, state.now).filter((row) => row.story === item.id && row.outcome === "CHANGES").map((row) => row.at).sort().pop();
  const life = { written: item.addedAt, ...Object.fromEntries(Object.entries(FACTS).map(([key, kind]) => [key, first(kind)])), sentBack: back };
  return Object.fromEntries(Object.entries(life).filter(([, at]) => Number.isFinite(Date.parse(at))));
}

module.exports = { lifeOf };
