// #404 part 1 budgets (docs/specs/dashboard-plan.md "Spec values"): a fixture of 230 stories, 4,000 facts and 310 check
// records. The gate is the counts (state reads, draws, bytes); the ms checks carry a 2x margin and take the best of
// three, since a shared machine's clock is not a gate.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { calls, reset, big, serveCounting } = require("../helpers/dashboard-speed");
const { ask } = require("../helpers/dashboard-live");

function budgetProject(t) {
  const where = big(t, { stories: 230, facts: 4000 });
  fs.mkdirSync(path.join(where.store.dir, "checks"), { recursive: true });
  for (let n = 0; n < 310; n++) {
    fs.writeFileSync(path.join(where.store.dir, "checks", `${1000 + n}-run.json`), JSON.stringify({ at: new Date(Date.now() - n * 60000).toISOString(), lanes: [{ name: "unit", status: "green", seconds: 30 }] }));
  }
  return where;
}
const timed = async (dashboard, route) => { const from = performance.now(); const answer = await ask(dashboard, route); return { ...answer, ms: performance.now() - from }; };

test("a first page costs one state read, one board draw, under 300 KB and under 2 s", { timeout: 60000 }, async (t) => {
  const where = budgetProject(t);
  const times = [];
  for (let n = 0; n < 3; n++) {
    const dashboard = await serveCounting(t, where.main);
    reset();
    const page = await timed(dashboard, "/old");
    assert.equal(page.status, 200);
    assert.deepEqual({ ...calls, factsWalked: 0 }, { boardPage: 1, boardParts: 1, readState: 1, factsWalked: 0 });
    assert.ok(Buffer.byteLength(page.body) < 300 * 1024, `${Buffer.byteLength(page.body)} bytes`);
    times.push(page.ms);
  }
  assert.ok(Math.min(...times) < 2000, `page: ${times.map(Math.round)} ms`);
});

test("a panel route draws no board, sends under 60 KB and answers under 600 ms", { timeout: 60000 }, async (t) => {
  const where = budgetProject(t);
  const dashboard = await serveCounting(t, where.main);
  await ask(dashboard, "/api/version"); // the state is warm: the route's own cost
  reset();
  const times = [];
  for (const item of where.building.slice(0, 3)) {
    const panel = await timed(dashboard, `/api/part/panel-${item.id}`);
    assert.equal(panel.status, 200);
    assert.ok(Buffer.byteLength(panel.body) < 60 * 1024, `${Buffer.byteLength(panel.body)} bytes`);
    times.push(panel.ms);
  }
  assert.deepEqual({ ...calls, factsWalked: 0 }, { boardPage: 0, boardParts: 0, readState: 0, factsWalked: 0 });
  assert.ok(Math.min(...times) < 600, `panel: ${times.map(Math.round)} ms`);
});
