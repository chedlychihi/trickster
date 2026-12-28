// #884 part 1 (docs/features/reviews-and-building.md): a reviewer records its own verdict with `trickster verdict <APPROVED|CHANGES>
// --sha <head> [--classes a;b]`; the fact is tied to the calling agent (id and role, from the call log the fact-guard hook
// writes) and to the story of its job card; the main conversation cannot record one; the stop hook no longer reads a
// `verdict:` text line. Real hooks (agents-status, fact-guard) through stdin, the real CLI, a temp project with spaces and
// non-ASCII letters (the shared fixture); every child here is a run that ends before the call returns.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { gating } = require("../helpers/review-gate");

const T = { timeout: 240000 };
const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const say = (run) => `${run.stdout}\n${run.stderr}`;
const NOT_RECORDED = /verdict not recorded: .*trickster verdict/;

/** a reviewer started through the hooks the way Claude Code runs it: the job card start, then the agent's own start event */
function begin(p, role, agentId, options = {}) {
  assert.equal(p.start(role, options).status, 0, `start ${role}`);
  assert.equal(p.hook({ hook_event_name: "SubagentStart", agent_type: `trickster:${role}`, agent_id: agentId }).status, 0, `agent start ${role}`);
  return { role, agentId };
}

/** `trickster verdict …` typed by `who` (a { role, agentId } from begin) or by the main conversation (null): the fact-guard hook logs the call, then the CLI runs */
function verdict(p, who, args, env = {}) {
  if (who) {
    const logged = spawnSync(process.execPath, [GUARD], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: who.agentId, agent_type: `trickster:${who.role}`,
      tool_input: { command: `trickster verdict ${args.join(" ")}` } }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
    assert.equal(logged.status, 0, `the guard let the agent's own command through: ${logged.stderr}`);
  }
  return p.run("verdict", args, { cwd: p.main, env: { ...p.env, ...env } });
}

const stop = (p, who, report) => p.hook({ hook_event_name: "SubagentStop", agent_type: `trickster:${who.role}`, agent_id: who.agentId, last_assistant_message: report });
const yet = (p) => p.item().log.filter((one) => /^no verdict yet/.test(one.text));

test("a reviewer's verdict command records one verdict fact tied to its agent id, role and the story of its card", { timeout: 120000 }, (t) => {
  const p = gating(t);
  const who = begin(p, "security-reviewer", "sec-1");
  const done = verdict(p, who, ["APPROVED", "--sha", p.head()]);
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.verdicts().map((one) => [String(one.story).replace(/^[a-z]-/, ""), one.data.role, one.data.verdict, one.data.sha, one.data.agentId]),
    [["1", "security-reviewer", "APPROVED", p.head(), "sec-1"]]);
});

test("--classes a;b is recorded as the classes of the fact (the call log keeps the whole text past the semicolon)", { timeout: 120000 }, (t) => {
  const p = gating(t);
  const who = begin(p, "card-reviewer", "card-1");
  const done = verdict(p, who, ["CHANGES", "--sha", p.head(), "--classes", "stale state;missing check"]);
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.verdicts().map((one) => [one.data.verdict, one.data.classes]), [["CHANGES", ["stale state", "missing check"]]]);
});

test("two reviewers in parallel on one story each get their own role and agent id", { timeout: 120000 }, (t) => {
  const p = gating(t);
  const card = begin(p, "card-reviewer", "card-1");
  const security = begin(p, "security-reviewer", "sec-1");
  assert.equal(verdict(p, security, ["APPROVED", "--sha", p.head()]).status, 0);
  assert.equal(verdict(p, card, ["CHANGES", "--sha", p.head()]).status, 0);
  assert.deepEqual(p.verdicts().map((one) => [one.data.role, one.data.verdict, one.data.agentId]).sort(),
    [["card-reviewer", "CHANGES", "card-1"], ["security-reviewer", "APPROVED", "sec-1"]]);
});

test("a re-approval by the same agent at a new sha is recorded: one fact per head", { timeout: 120000 }, (t) => {
  const p = gating(t);
  const who = begin(p, "security-reviewer", "sec-1");
  const first = p.head();
  assert.equal(verdict(p, who, ["APPROVED", "--sha", first]).status, 0);
  p.fix();
  const second = p.head();
  assert.notEqual(first, second);
  const again = verdict(p, who, ["APPROVED", "--sha", second]);
  assert.equal(again.status, 0, say(again));
  assert.deepEqual(p.verdicts().map((one) => [one.data.agentId, one.data.sha]), [["sec-1", first], ["sec-1", second]]);
});

test("the main conversation cannot record a verdict, also while an agent's other commands sit in the call log", { timeout: 120000 }, (t) => {
  const p = gating(t);
  const who = begin(p, "security-reviewer", "sec-1");
  spawnSync(process.execPath, [GUARD], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: who.agentId, agent_type: "trickster:security-reviewer", tool_input: { command: "trickster story show 1" } }),
    cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
  const done = verdict(p, null, ["APPROVED", "--sha", p.head()]);
  assert.notEqual(done.status, 0, say(done));
  assert.match(say(done), /only (a|an) (reviewer )?agent/i);
  assert.equal(p.verdicts().length, 0);
});

test("a short or a wrong sha is refused with no fact; the full head of the story's branch is the only sha", { timeout: 120000 }, (t) => {
  const p = gating(t);
  const who = begin(p, "card-reviewer", "card-1");
  const short = verdict(p, who, ["APPROVED", "--sha", p.head().slice(0, 9)]);
  assert.notEqual(short.status, 0, say(short));
  assert.match(say(short), /40/);
  const wrong = verdict(p, who, ["APPROVED", "--sha", "a".repeat(40)]);
  assert.notEqual(wrong.status, 0, say(wrong));
  assert.match(say(wrong), new RegExp(p.head().slice(0, 9)));
  assert.equal(p.verdicts().length, 0);
});

test("an agent that is not a reviewer (a builder) cannot record a verdict", { timeout: 120000 }, (t) => {
  const p = gating(t);
  const who = begin(p, "builder", "build-1");
  const done = verdict(p, who, ["APPROVED", "--sha", p.head()]);
  assert.notEqual(done.status, 0, say(done));
  assert.match(say(done), /reviewer/i);
  assert.equal(p.verdicts().length, 0);
});

test("an APPROVED by command from the card-reviewer settles like the old line did: the approval stands on a green check", { timeout: 120000 }, (t) => {
  const p = gating(t);
  assert.equal(p.build().status, 0);
  p.green();
  const who = begin(p, "card-reviewer", "card-1");
  const done = verdict(p, who, ["APPROVED", "--sha", p.head()]);
  assert.equal(done.status, 0, say(done));
  assert.equal(p.approvals().length, 1, JSON.stringify(p.item().log));
});

test("a reviewer's stop whose report only has a verdict: text line records no verdict fact and tells it to run the command", { timeout: 120000 }, (t) => {
  const p = gating(t);
  const who = begin(p, "security-reviewer", "sec-1");
  const stopped = stop(p, who, `APPROVED: reviewed é\nProcesses left: none\nverdict: APPROVED sha=${p.head()}`);
  assert.equal(stopped.status, 0, stopped.stderr);
  assert.equal(p.verdicts().length, 0, JSON.stringify(p.verdicts()));
  assert.equal(p.approvals().length, 0);
  assert.match(stopped.stderr, NOT_RECORDED);
  assert.ok(p.findings().some((one) => NOT_RECORDED.test(one.text)), JSON.stringify(p.item().log));
});

test("a stop after a verdict command adds nothing: no second fact, no 'no verdict yet' note, no finding", { timeout: 120000 }, (t) => {
  const p = gating(t);
  const who = begin(p, "security-reviewer", "sec-1");
  assert.equal(verdict(p, who, ["APPROVED", "--sha", p.head()]).status, 0);
  const stopped = stop(p, who, "APPROVED: reviewed é\nProcesses left: none");
  assert.equal(stopped.status, 0, stopped.stderr);
  assert.equal(p.verdicts().length, 1);
  assert.equal(yet(p).length, 0, JSON.stringify(p.item().log));
  assert.equal(p.findings().length, 0, JSON.stringify(p.item().log));
});

test("a builder that sets TRICKSTER_AGENT=card-reviewer is still the builder: refused, no fact, no approval, no ship (security finding 1)", { timeout: 120000 }, (t) => {
  const p = gating(t);
  assert.equal(p.build().status, 0);
  p.green();
  const who = begin(p, "builder", "build-1");
  const done = verdict(p, who, ["APPROVED", "--sha", p.head()], { TRICKSTER_AGENT: "card-reviewer" });
  assert.notEqual(done.status, 0, say(done));
  assert.match(say(done), /builder/);
  assert.equal(p.verdicts().length, 0);
  assert.equal(p.approvals().length, 0);
  assert.doesNotMatch(say(done), /auto-ship/);
});

const FIXFILE = "scripts/lib/heavy-slot.js";
/** a card-reviewer's CHANGES on class "stale lock", then a fix commit, built and green */
function repeating(t) {
  const p = gating(t);
  const who = begin(p, "card-reviewer", "card-1");
  assert.equal(verdict(p, who, ["CHANGES", "--sha", p.head(), "--classes", "stale lock"]).status, 0);
  p.fix();
  assert.equal(p.build().status, 0);
  p.green();
  return { p, who };
}

test("a repeat class without --design-fix is refused by the command, no fact; a green check or a merge settle approves nothing", { timeout: 240000 }, (t) => {
  const { p, who } = repeating(t);
  for (const value of ["APPROVED", "CHANGES"]) {
    const done = verdict(p, who, [value, "--sha", p.head(), "--classes", "Stale Lock"]);
    assert.notEqual(done.status, 0, say(done));
    assert.match(say(done), /design-fix|Design fix/i);
  }
  assert.equal(p.verdicts().filter((one) => one.data.sha === p.head()).length, 0);
  const store = require("../../scripts/story/store").openStore(p.main);
  for (const by of ["check", "merge"]) require("../../scripts/hooks/review-gate").settle({ root: p.main, store, now: Date.now() }, 1, p.head(), by);
  assert.equal(p.approvals().length, 0);
});

test("a repeat class with --design-fix naming a file or a function is recorded; one naming neither is refused", { timeout: 240000 }, (t) => {
  const { p, who } = repeating(t);
  const vague = verdict(p, who, ["APPROVED", "--sha", p.head(), "--classes", "stale lock", "--design-fix", "be more careful"]);
  assert.notEqual(vague.status, 0, say(vague));
  const done = verdict(p, who, ["APPROVED", "--sha", p.head(), "--classes", "stale lock", "--design-fix", FIXFILE]);
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.verdicts().filter((one) => one.data.sha === p.head()).map((one) => one.data.verdict), ["APPROVED"]);
});

test("classes none is no class: two APPROVED rounds with --classes none record both (#899)", { timeout: 240000 }, (t) => {
  const p = gating(t);
  const who = begin(p, "card-reviewer", "card-1");
  assert.equal(verdict(p, who, ["APPROVED", "--sha", p.head(), "--classes", "none"]).status, 0);
  p.fix();
  const second = verdict(p, who, ["APPROVED", "--sha", p.head(), "--classes", "None"]);
  assert.equal(second.status, 0, say(second));
  assert.deepEqual(p.verdicts().map((one) => [one.data.verdict, one.data.classes]), [["APPROVED", undefined], ["APPROVED", undefined]]);
});

// #1092 F1: the removed isolation-reviewer, still at work over the update, keeps its CHANGES and nothing else
test("an isolation-reviewer's CHANGES is still recorded; its APPROVED is refused", { timeout: 120000 }, (t) => {
  const p = gating(t);
  const who = begin(p, "isolation-reviewer", "iso-1");
  const approved = verdict(p, who, ["APPROVED", "--sha", p.head()]);
  assert.notEqual(approved.status, 0, say(approved));
  const done = verdict(p, who, ["CHANGES", "--sha", p.head()]);
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.verdicts().map((one) => [one.data.role, one.data.verdict, one.data.sha]), [["isolation-reviewer", "CHANGES", p.head()]]);
});
