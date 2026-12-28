// #1001 Part B (docs/features/reviews-and-building.md, Spec value 5 and Touches): the guards around `trickster story refact`: the call log
// holds its text (scripts/story/call-log.js storyText, matches) so the CLI can tell who typed it, and the fact-guard hook's text layer
// refuses it for a subagent whose TRICKSTER_AGENT is unset. Setup: test/helpers/story-facts-setup.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { setup, guard, calls } = require("../helpers/story-facts-setup");
const { storyText, matches } = require("../../scripts/story/call-log");
const { refusal } = require("../../scripts/hooks/fact-guard");

test("the call log keeps a refact call's text, quotes dropped", { timeout: 60000 }, () => {
  assert.deepEqual(storyText('cd x && trickster story "refact" 7'), ["story refact 7"]);
});

test("a logged refact call matches its own id and no other", { timeout: 60000 }, () => {
  assert.equal(matches("story refact 7", ["refact", "7"]), true);
  assert.equal(matches("story refact 7", ["refact", "8"]), false);
  assert.equal(matches("story fact 7 merged", ["refact", "7"]), false);
});

test("the text layer refuses a subagent's story refact and names the main conversation", { timeout: 60000 }, () => {
  assert.match(refusal("trickster story refact 7") || "", /refact[^]*main conversation|main conversation[^]*refact/i);
  assert.match(refusal("cd x && trickster story re''fact 7") || "", /refact/i);
});

test("the dashboard-key refusal names the real record file only, not a file whose name ends in it (#1191)", { timeout: 60000 }, () => {
  const file = ["dashboard", "json"].join(".");
  assert.match(refusal(`cat .trickster/${file}`) || "", /start token/);
  assert.equal(refusal(`cat test/fixtures/one-list-${file}`), null);
});

test("the hook refuses a subagent's story refact (exit 2) and logs the main conversation's", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const agent = guard(p, "trickster story refact 1", { agent_id: "tw-1", agent_type: "trickster:test-writer" });
  assert.equal(agent.status, 2, agent.stderr);
  const main = guard(p, "trickster story refact 1");
  assert.equal(main.status, 0, main.stderr);
  assert.deepEqual(calls(p).map((call) => call.cmd), [["story refact 1"]]);
});
