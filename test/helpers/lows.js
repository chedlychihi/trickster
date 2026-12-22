// Shared by the #1151 part C tests (test/story/lows.test.js, verdict-lows.test.js): story 1 in a gating project with a
// started card-reviewer. p.say(lows, risks) records an APPROVED; p.low(id, answer) answers one low.
const assert = require("node:assert/strict");
const { gating } = require("./review-gate");
const { command } = require("./verdict-command");

function reviewed(t) {
  const p = gating(t);
  assert.equal(p.start("card-reviewer").status, 0);
  assert.equal(p.hook({ hook_event_name: "SubagentStart", agent_type: "trickster:card-reviewer", agent_id: "card-1" }).status, 0);
  p.say = (lows, risks = []) => command(p, "card-reviewer", "card-1", ["APPROVED", "--sha", p.head(),
    ...lows.flatMap((low) => ["--low", low]), ...risks.flatMap((risk) => ["--risk", risk])]);
  p.story = (args, env = {}) => p.run("story", args, { cwd: p.main, env: { ...p.env, TRICKSTER_AGENT: "", ...env } });
  p.low = (id, answer, env) => p.story(["low", id, answer], env);
  p.lows = () => p.factsOf("low").map((one) => one.data);
  p.answers = () => p.factsOf("low-answer");
  p.out = (run) => `${run.stdout}\n${run.stderr}`;
  return p;
}

module.exports = { reviewed };
