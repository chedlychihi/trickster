// #1256, "Looks finished" (Spec value 6): an agent that stops without its hand-back while a background command of its own
// is listed still counts as working for quietMinutes, then gets one line. Helper: test/helpers/next-step.js; the clock is
// TRICKSTER_HOOK_NOW, never a wait. Choice: the line is printed by `trickster next`.
const test = require("node:test");
const assert = require("node:assert/strict");
const { world } = require("../helpers/next-step");

const T = { timeout: 240000 };
function waiting(p) {
  p.work("two"); p.handoff();
  const one = p.agent("builder", { agentId: "b1" });
  assert.equal(one.start().status, 0);
  one.tool("Bash", { command: "npm test", run_in_background: true }, { backgroundTaskId: "bg1" });
  one.stop(p.report().replace("Processes left: none", "Waiting for the tests."));
  return one;
}

test("it still counts as working: no ship, no call, no second start into its folder", T, async (t) => {
  const p = world(t, { profile: { builders: 1 } });
  waiting(p);
  await p.settle();
  assert.equal(p.rows().length, 0);
  assert.doesNotMatch(p.next(), /Start trickster:(card-reviewer|pr-shipper|builder)/);
  assert.equal(p.agent("builder").start().status, 2, "no second builder");
});

test("its next event ends the command's row, and its report then ships", T, async (t) => {
  const p = world(t);
  const one = waiting(p);
  one.tool("Read", { file_path: "A/input.txt" });
  one.stop(p.report());
  await p.settle();
  assert.equal(p.created().length, 1);
});

test("no event for quietMinutes: one line says it stopped without a report", T, (t) => {
  const p = world(t);
  waiting(p);
  const said = p.next("s1", { TRICKSTER_HOOK_NOW: String(Date.now() + 30 * 60000) });
  assert.equal((said.match(/stopped without a report, its command may still run/g) || []).length, 1, said);
});

test("its built fact is taken in though it still counts as working", T, async (t) => {
  const p = world(t);
  waiting(p);
  await p.settle();
  assert.equal(p.factsOf("built").length, 1);
  assert.equal(p.rows().length, 0, "no ship while it counts as working");
});

test("after quietMinutes it holds no place any more", T, (t) => {
  const p = world(t, { profile: { builders: 1 } });
  waiting(p);
  p.env.TRICKSTER_HOOK_NOW = String(Date.now() + 15 * 60000); // past quietMinutes (10), before the 30 minutes without a sign
  const next = p.agent("builder").start();
  assert.equal(next.status, 0, next.stderr);
});

test("a message wakes it: it no longer counts as stopped, through a long first call", T, (t) => {
  const p = world(t);
  waiting(p);
  const entry = () => JSON.parse(require("node:fs").readFileSync(require("node:path").join(p.state, "agents-active.json"), "utf8")).find((one) => one.agentId === "b1");
  assert.ok(entry().stoppedAt);
  p.hook({ session_id: "s1", agent_id: "b1", agent_type: "trickster:builder", hook_event_name: "SubagentStart" });
  assert.equal(entry().stoppedAt, undefined);
});
