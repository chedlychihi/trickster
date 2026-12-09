// #854 (docs/specs/dropped-verdicts.md): a reviewer stop that records no verdict from its own line leaves one finding
// "verdict line not recorded: <why>" on the story (it used to leave nothing: gh down at Waiting merge, an empty report);
// a resumed reviewer (same agent id, no start event) is recorded like any other. Real stop hook, fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gating: rounding } = require("../helpers/review-gate");
const { put } = require("../helpers/ship");
const { appendFact } = require("../../scripts/story/facts");

const NOT_RECORDED = /^verdict line not recorded: /;
const notRecorded = (p) => p.findings().filter((one) => NOT_RECORDED.test(one.text));

/** story #1 at Waiting merge on PR #7 (head `p.pr`), the local branch moved on one commit */
function waiting(t) {
  const p = rounding(t);
  p.pr = p.head();
  put(p.dir, "github.json", JSON.stringify([{ number: 7, state: "OPEN", title: "A change", headRefName: "feature/x", headRefOid: p.pr, baseRefName: "main" }]));
  for (const kind of ["pr", "shipped"]) appendFact(path.join(p.state, "facts.jsonl"), { story: "1", kind, by: "ship", via: "tool", data: { pr: 7, branch: "feature/x" } });
  fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at: new Date().toISOString(), prs: { 7: { state: "OPEN", branch: "feature/x" } }, branches: {} }));
  require("../../scripts/story/store").openStore(p.main).reconcile();
  p.fix();
  return p;
}

test("gh down at Waiting merge: an APPROVED at the PR head approves nothing and leaves a finding naming GitHub", { timeout: 240000 }, (t) => {
  const p = waiting(t);
  p.env.FAKE_GH_DOWN = "1";
  p.verdict("security-reviewer", "APPROVED", { sha: p.pr });
  assert.equal(p.factsOf("approved").length, 0);
  assert.equal(notRecorded(p).length, 1, JSON.stringify(p.item().log));
  assert.match(notRecorded(p)[0].text, /GitHub could not be read for PR #7/);
});

test("a reviewer stop with an empty report keeps its CHANGES fact and leaves a 'no valid verdict line' finding", { timeout: 240000 }, (t) => {
  const p = rounding(t);
  p.say("security-reviewer", "");
  assert.deepEqual(p.verdicts().map((one) => one.data.verdict), ["CHANGES"]);
  assert.equal(notRecorded(p).length, 1, JSON.stringify(p.item().log));
  assert.match(notRecorded(p)[0].text, /no valid verdict line/);
});

test("a resumed reviewer (same agent id, no start event) records its verdict again, and no 'not recorded' finding", { timeout: 240000 }, (t) => {
  const p = rounding(t);
  const id = "resumed-reviewer-1";
  const type = "trickster:security-reviewer";
  const report = `APPROVED: reviewed é\nProcesses left: none\nverdict: APPROVED sha=${p.head()}`;
  const prompt = "Job card on story #1, branch feature/x. Read it with: trickster story card show 1";
  assert.equal(p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: type, prompt } }).status, 0);
  for (const round of [1, 2]) {
    if (round === 2) assert.equal(p.hook({ hook_event_name: "SubagentStart", agent_type: type, agent_id: id }).status, 0);
    assert.equal(p.hook({ hook_event_name: "SubagentStop", agent_type: type, agent_id: id, last_assistant_message: report }).status, 0);
  }
  assert.deepEqual(p.verdicts().map((one) => [one.data.role, one.data.verdict]), [["security-reviewer", "APPROVED"], ["security-reviewer", "APPROVED"]]);
  assert.equal(notRecorded(p).length, 0);
});

test("a refused verdict (a wrong full sha) leaves exactly one finding, not a second 'not recorded' one", { timeout: 240000 }, (t) => {
  const p = rounding(t);
  p.verdict("card-reviewer", "APPROVED", { sha: "a".repeat(40) });
  assert.equal(p.findings().length, 1, JSON.stringify(p.item().log));
  assert.equal(notRecorded(p).length, 0);
});
