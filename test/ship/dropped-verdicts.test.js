// #854 (docs/features/reviews-and-building.md): a reviewer stop that records no verdict from its own line leaves one finding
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

// #876 (docs/features/reviews-and-building.md): a stop with no verdict line at all is "no verdict yet", never a CHANGES round
const yet = (p) => p.item().log.filter((one) => /^no verdict yet/.test(one.text));
const asked = (p) => p.item().steps.filter((step) => step.type === "question" && /^No verdict: #1 /.test(step.text));

test("a reviewer stop with an empty report writes no verdict fact and no finding, only a 'no verdict yet' note", { timeout: 240000 }, (t) => {
  const p = rounding(t);
  p.say("security-reviewer", "");
  assert.equal(p.verdicts().length, 0, JSON.stringify(p.verdicts()));
  assert.equal(yet(p).length, 1, JSON.stringify(p.item().log));
  assert.equal(notRecorded(p).length, 0);
  assert.equal(asked(p).length, 0, "one stop is not the end");
});

test("stops with no verdict line never count toward the fix-round cap; the verdict that follows counts as the third round", { timeout: 240000 }, (t) => {
  const p = rounding(t);
  p.rounds(2);
  p.fix();
  p.say("card-reviewer", "waiting on background work\nProcesses left: 1");
  p.say("card-reviewer", "still waiting\nProcesses left: 1");
  assert.equal(p.verdicts().length, 2, "no CHANGES fact from the waiting stops");
  assert.equal(p.questions().length, 0, "no round counted");
  p.changes(["src/f3.js:3 problem 3"]);
  assert.equal(p.questions().length, 1, "the real verdict is the third round");
});

test("a verdict after a no-verdict stop is recorded and approves; the earlier stop left no CHANGES", { timeout: 240000 }, (t) => {
  const p = rounding(t);
  p.say("card-reviewer", "waiting on background work");
  p.say("card-reviewer", `APPROVED: ok
Processes left: none
verdict: APPROVED sha=${p.head()}`);
  assert.deepEqual(p.verdicts().map((one) => one.data.verdict), ["APPROVED"]);
});

test("the same reviewer role stopping twice with no verdict at all leaves a note and one line for the main conversation, no question", { timeout: 240000 }, (t) => {
  const p = rounding(t);
  p.say("security-reviewer", "waiting");
  p.say("security-reviewer", "waiting");
  assert.equal(asked(p).length, 0, JSON.stringify(p.item().steps));
  assert.ok(!String(p.item().needs || "").includes("No verdict"), p.item().needs);
  assert.equal(p.item().log.filter((one) => /^No verdict: #1 security-reviewer/.test(one.text)).length, 1, JSON.stringify(p.item().log));
  const queued = fs.readdirSync(p.state).filter((name) => name.startsWith("untold-facts-")).map((name) => fs.readFileSync(path.join(p.state, name), "utf8")).join("");
  assert.equal(queued.split("\n").filter((line) => /No verdict: #1 security-reviewer/.test(line)).length, 1, queued);
  assert.equal(p.verdicts().length, 0);
});

test("a malformed verdict text line records no verdict (#884: no CHANGES fact either) and tells the reviewer to run the command; it is no 'no verdict yet' stop", { timeout: 240000 }, (t) => {
  const p = rounding(t);
  p.verdict("card-reviewer", "APPROVED", { line: `verdict: LGTM sha=${p.head()}` });
  assert.deepEqual(p.verdicts(), []);
  assert.equal(p.findings().filter((one) => /verdict not recorded: run trickster verdict/.test(one.text)).length, 1, JSON.stringify(p.item().log));
  assert.equal(yet(p).length, 0);
});

test("a verdict command run before the hand-back is recorded once, though the stop's last message has no verdict at all and the hand-back's lines carry none", { timeout: 240000 }, (t) => {
  const p = rounding(t);
  const type = "trickster:security-reviewer";
  const id = "hb-1";
  assert.equal(p.start("security-reviewer").status, 0);
  assert.equal(p.hook({ hook_event_name: "SubagentStart", agent_type: type, agent_id: id }).status, 0);
  assert.equal(p.command("security-reviewer", id, ["APPROVED", "--sha", p.head()]).status, 0, p.verdictRun?.stderr);
  const message = ["APPROVED: reviewed é", ...Array.from({ length: 12 }, (_, at) => `Later: idea ${at}`), "Processes left: none"].join("\n");
  assert.equal(p.hook({ hook_event_name: "PostToolUse", tool_name: "SubagentHandback", agent_id: id, agent_type: type, tool_input: { message } }).status, 0);
  assert.equal(p.hook({ hook_event_name: "SubagentStop", agent_type: type, agent_id: id, last_assistant_message: "Report handed back." }).status, 0);
  assert.deepEqual(p.verdicts().map((one) => [one.data.role, one.data.verdict, one.data.sha]), [["security-reviewer", "APPROVED", p.head()]]);
});

test("a hand-back-shaped last message (the report quoted after a closing line) records its verdict line", { timeout: 240000 }, (t) => {
  const p = rounding(t);
  assert.equal(p.start("security-reviewer").status, 0);
  const report = `SubagentHandback delivered:\nAPPROVED: reviewed é\nProcesses left: none\n\nverdict: APPROVED sha=${p.head()}\n`;
  p.stop("security-reviewer", report);
  assert.deepEqual(p.verdicts().map((one) => one.data.verdict), ["APPROVED"], JSON.stringify(p.item().log));
});

test("a resumed reviewer (same agent id, no start event) records its verdict again, and no 'not recorded' finding", { timeout: 240000 }, (t) => {
  const p = rounding(t);
  const id = "resumed-reviewer-1";
  const type = "trickster:security-reviewer";
  const report = `APPROVED: reviewed é\nProcesses left: none\nverdict: APPROVED sha=${p.head()}`;
  const prompt = "Job card on story #1, branch feature/x. Read it with: trickster story card show 1";
  assert.equal(p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: type, prompt } }).status, 0);
  for (const round of [1, 2]) {
    if (round === 2) {
      assert.equal(p.hook({ hook_event_name: "SubagentStart", agent_type: type, agent_id: id }).status, 0);
      assert.equal(p.command("security-reviewer", id, ["APPROVED", "--sha", p.head()]).status, 0, p.verdictRun?.stderr); // started by the test: it runs the command itself
    }
    assert.equal(p.hook({ hook_event_name: "SubagentStop", agent_type: type, agent_id: id, last_assistant_message: round === 2 ? report.replace(/\nverdict:.*$/, "") : report }).status, 0);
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

test("a verdict-less later stop of a reviewer that already approved leaves the APPROVED standing (#876, story 880)", { timeout: 240000 }, (t) => {
  const p = rounding(t);
  p.say("card-reviewer", `APPROVED: ok
Processes left: none
verdict: APPROVED sha=${p.head()}`);
  p.say("card-reviewer", "nothing new to report");
  assert.deepEqual(p.verdicts().map((one) => one.data.verdict), ["APPROVED"]);
  assert.equal(yet(p).length, 1, JSON.stringify(p.item().log));
});
