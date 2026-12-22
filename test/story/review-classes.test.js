// #438 Fix 9b (docs/specs/workflow-simplify-part3.md, "Fix 9b: design fix after a repeat class", Test plan 9b): a reviewer names the
// class of each finding on its verdict line; a class seen in an earlier round of the story needs a `Design fix:` line naming
// a file or a function, else the report is refused; the classes are compared lowercased and trimmed; a repeat that is high
// stays CHANGES; low repeats under Known limits with a design fix are APPROVED. Reviewers report through the real
// agents-status hook (test/helpers/guardrails.js `rounding`). Choices of these tests (not fixed by the spec): the classes
// are the last token of the verdict line, `classes=<a>;<b>` (a class may hold spaces); a refusal is the hook's fail-closed
// outcome (a CHANGES verdict fact whose `why` names the Design fix, a finding on the story, no approval) and lists the
// earlier classes; the verdict fact keeps the classes in `data.classes`; a reviewer's start lists the earlier classes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { rounding } = require("../helpers/guardrails");

const T = { timeout: 180000 };
const FIX = "Design fix: scripts/lib/heavy-slot.js (acquireHeavy)";
let ids = 0;

/**
 * a reviewer's report on the head with the findings and a verdict line carrying `classes`; the stop's run (never throws on a refusal).
 * `closing`: the report goes by SubagentHandback and the stop's last message is this other text; `resumed`: that agent again, no start (#755)
 */
function report(p, verdict, classes, { lines = [], role = "card-reviewer", closing, resumed } = {}) {
  if (!resumed) {
    const start = p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: `trickster:${role}`, prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } });
    assert.equal(start.status, 0, start.stderr);
  }
  const agent = { agent_type: `trickster:${role}`, agent_id: resumed || `${role}-${++ids}` };
  // #884: the old verdict line is the reviewer's own `trickster verdict` command (the stop's report no longer carries it)
  const text = p.viaCommand({ hook_event_name: "SubagentStop", ...agent, last_assistant_message: [`${verdict}: reviewed é`, ...lines, "Processes left: none", `verdict: ${verdict} sha=${p.head()}${classes === null ? "" : ` classes=${classes}`}`].join("\n") }).last_assistant_message;
  if (closing !== undefined) {
    // #1172 value 21: the report waits from the PreToolUse event on, and the stop reads the agent's transcript
    p.env.CLAUDE_CONFIG_DIR = path.join(p.dir, "claude é");
    agent.agent_transcript_path = path.join(p.env.CLAUDE_CONFIG_DIR, "projects", "a é", "session-1", "subagents", `agent-${agent.agent_id}.jsonl`);
    fs.mkdirSync(path.dirname(agent.agent_transcript_path), { recursive: true });
    fs.writeFileSync(agent.agent_transcript_path, `${JSON.stringify({ type: "user", message: { role: "user", content: "Job card on story #1, branch feature/x." } })}\n`);
    const back = p.hook({ hook_event_name: "PreToolUse", tool_name: "SubagentHandback", ...agent, tool_input: { message: text } });
    assert.equal(back.status, 0, back.stderr);
  }
  return p.hook({ hook_event_name: "SubagentStop", ...agent, last_assistant_message: closing ?? text });
}
const last = (p) => p.verdicts().findLast((one) => one.data.sha === p.head());
const classesOf = (fact) => JSON.stringify(fact.data.classes).toLowerCase();
/** the story after a CHANGES round on class "stale lock", a fix commit later */
function first(t, classes = "stale lock") {
  const p = rounding(t);
  assert.equal(report(p, "CHANGES", classes, { lines: ["src/a.js:1 a stale lock stays after a crash"] }).status, 0);
  p.fix();
  return p;
}
/** #884: the command refuses a repeat class without --design-fix: no verdict fact at the head, no approval, the message and a finding name the flag and the earlier classes */
function refusedAs(p, run) {
  assert.equal(run.status, 0, run.stderr);
  assert.notEqual(p.verdictRun.status, 0, "the command refused");
  assert.match(`${p.verdictRun.stdout}\n${p.verdictRun.stderr}`, /design-fix/i);
  assert.equal(last(p), undefined, "a refused command records no verdict fact");
  assert.equal(p.factsOf("approved").length, 0, "a refused report approves nothing");
  const finding = p.findings().findLast((one) => /design-fix/i.test(one.text));
  assert.ok(finding, JSON.stringify(p.item().log));
  assert.match(finding.text, /stale lock/i, "the refusal lists the earlier classes");
}

test("the verdict fact records the classes of the report", T, (t) => {
  const p = rounding(t);
  assert.equal(report(p, "CHANGES", "Stale lock;dead pid", { lines: ["src/a.js:1 one"] }).status, 0);
  assert.deepEqual([last(p).data.verdict, last(p).data.why], ["CHANGES", undefined]);
  assert.match(classesOf(last(p)), /stale lock/);
  assert.match(classesOf(last(p)), /dead pid/);
});

test("a repeat class without a Design fix line is refused by the command: no fact, a finding listing the earlier classes", T, (t) => {
  const p = first(t);
  refusedAs(p, report(p, "CHANGES", "stale lock", { lines: ["src/a.js:1 the lock again"] }));
});

test("a repeat class whose Design fix line names no file or function is refused", T, (t) => {
  const p = first(t);
  refusedAs(p, report(p, "CHANGES", "stale lock", { lines: ["Design fix: be more careful with locks", "src/a.js:1 the lock again"] }));
});

test("the same class in other case or spacing counts as a repeat", T, (t) => {
  const p = first(t, "stale lock");
  refusedAs(p, report(p, "CHANGES", "dead pid ;  STALE LOCK ", { lines: ["src/a.js:1 the lock again"] }));
});

test("an APPROVED that repeats a class without a Design fix is no approval", T, (t) => {
  const p = first(t);
  refusedAs(p, report(p, "APPROVED", "stale lock"));
});

test("a new class never needs a Design fix", T, (t) => {
  const p = first(t);
  assert.equal(report(p, "CHANGES", "dead pid", { lines: ["src/b.js:2 a dead pid is read as live"] }).status, 0);
  assert.deepEqual([last(p).data.verdict, last(p).data.why], ["CHANGES", undefined]);
  assert.match(classesOf(last(p)), /dead pid/);
});

test("a repeat class with a Design fix naming a file stays CHANGES and counts as a round (the third one asks)", T, (t) => {
  const p = first(t);
  assert.equal(report(p, "CHANGES", "stale lock", { lines: [FIX, "src/a.js:1 high: the lock again"] }).status, 0);
  assert.deepEqual([last(p).data.verdict, last(p).data.why], ["CHANGES", undefined], "valid, and still CHANGES");
  p.fix();
  assert.equal(report(p, "CHANGES", "stale lock", { lines: ["Design fix: acquireHeavy()", "src/a.js:1 high: the lock yet again"] }).status, 0);
  assert.equal(p.questions().length, 1, "three CHANGES rounds, the third asks");
});

test("low repeats of a class under Known limits with a Design fix are APPROVED when nothing else is open", T, (t) => {
  const p = first(t);
  const run = report(p, "APPROVED", "stale lock", { lines: [FIX, "Known limits: src/a.js:9 low: a lock left by a killed laptop, same class"] });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual([last(p).data.verdict, last(p).data.why], ["APPROVED", undefined]);
  assert.equal(p.factsOf("approved").length, 1);
});

test("a reviewer's start lists the classes of the story's earlier rounds", T, (t) => {
  const p = first(t, "Stale lock;dead pid");
  const start = p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:card-reviewer", prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } });
  assert.equal(start.status, 0, start.stderr);
  const said = `${start.stdout}\n${start.stderr}`.toLowerCase();
  assert.ok(said.includes("stale lock") && said.includes("dead pid"), said);
});

test("a resumed reviewer's Design fix line in its handed-back report counts (#755)", T, (t) => {
  const p = first(t);
  const run = report(p, "APPROVED", "stale lock", { lines: [FIX], resumed: `card-reviewer-${ids}`, closing: "Report handed back." });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual([last(p).data.verdict, last(p).data.why], ["APPROVED", undefined]);
  assert.equal(p.factsOf("approved").length, 1);
});

test("a handed-back report without a Design fix is refused though the closing message has one (#755)", T, (t) => {
  const p = first(t);
  refusedAs(p, report(p, "APPROVED", "stale lock", { closing: FIX }));
});

test("a handed-back CHANGES without findings is refused though the closing message lists one (#755)", T, (t) => {
  const p = rounding(t);
  assert.equal(report(p, "CHANGES", null, { closing: "src/a.js:1 only said after the hand-back" }).status, 0);
  assert.match(String(p.findings().at(-1)?.text), /at least one must-fix finding/);
});

test("a stray verdict line in the closing message of a handed-back report is no finding (#755)", T, (t) => {
  const p = rounding(t);
  assert.equal(report(p, "APPROVED", null, { closing: "verdict: APPROVED sha=abc1234\nReport handed back." }).status, 0);
  assert.deepEqual(p.findings(), []);
});
