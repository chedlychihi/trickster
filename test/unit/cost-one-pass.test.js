// #1390: the cost count goes through the facts once, not once per agent.
const test = require("node:test");
const assert = require("node:assert/strict");
const { measured } = require("../../scripts/lib/cost");

test("the facts are read once, however many agents were measured", { timeout: 120000 }, () => {
  let reads = 0;
  const stop = (agentId, ts) => ({ ts, data: { agentId }, get kind() { reads += 1; return "agent-stopped"; } });
  const rows = ["a", "b", "c", "d"].map((agentId) => ({ kind: "agent", agentId, at: "2026-01-02T00:00:00Z", seconds: 60, tokens: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } }));
  // "b" stopped before this run and again after it: the earlier stop decides, its tokens are cumulative
  const facts = [stop("b", "2026-01-03T00:00:00Z"), stop("b", "2026-01-01T00:00:00Z"), stop("c", "2026-01-03T00:00:00Z"), stop("d", "unreadable")];
  const out = measured(rows, facts);
  assert.deepEqual(out.map((one) => one.tokens?.output ?? null), [2, null, 2, 2]);
  assert.equal(reads, facts.length);
});
