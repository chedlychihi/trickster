// #84 Part 0, the security pre-check's counting rows (84-threats-security-reviewer.md classes 1, 2, 4, 7): which stops count as
// a round, a lens that must equal the brief's `Lens:` line, two stops at once, a missing question written by the next stop,
// and an unreadable store that never approves. The answers and the ruling's guards: guardrails-threats.test.js.
// Choices of these tests (not fixed by the spec): a BLOCKED report that lists `<file>:<line>` findings is a CHANGES round.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { rounding } = require("../helpers/guardrails");
const { appendFact } = require("../../scripts/story/facts");

const T = { timeout: 180000 };
const WHY = "no valid verdict line";
const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");

test("a BLOCKED report that lists findings counts as a CHANGES round: the third round asks", T, (t) => {
  const p = rounding(t);
  p.rounds(2);
  p.fix();
  p.verdict("card-reviewer", "BLOCKED", { findings: ["src/b.js:2 cannot build"] });
  assert.equal(p.questions().length, 1);
});

test("two stops of reviewers on a branch that does not resolve (sha unknown) are two rounds, not one", T, (t) => {
  const p = rounding(t);
  p.changes(["src/a.js:1 one"]);
  p.verdict("card-reviewer", "CHANGES", { branch: "feature/gone" });
  assert.equal(p.questions().length, 0, "two rounds so far");
  p.verdict("card-reviewer", "CHANGES", { branch: "feature/gone" });
  assert.equal(p.questions().length, 1);
});

for (const role of ["ux-reviewer", "isolation-reviewer"]) {
  test(`${role}: its CHANGES on three heads ask, and a stop with a malformed verdict line is a CHANGES verdict fact on the head`, T, (t) => {
    const p = rounding(t);
    p.changes(["src/a.js:1 one"], role);
    p.fix();
    p.changes(["src/b.js:2 two"], role);
    p.fix();
    p.verdict(role, "APPROVED", { line: `verdict: LGTM sha=${p.head()}` });
    const fact = p.verdicts().findLast((one) => one.data.sha === p.head());
    assert.deepEqual([fact?.data.role, fact?.data.verdict, fact?.data.why], [role, "CHANGES", WHY], JSON.stringify(p.verdicts()));
    assert.equal(p.questions().length, 1);
  });
}

// ---------- class 1: the lens is the one the brief named

/** a report whose verdict line says `lens` (or none) from a reviewer briefed `brief` (or plainly): a CHANGES fact for the plain role, no lens role */
function lensRefused(name, { brief, lens }) {
  test(`a lens that does not match its brief is refused: ${name}`, T, (t) => {
    const p = rounding(t);
    p.verdict("card-reviewer", "APPROVED", { brief, lens, line: lens ? undefined : `verdict: APPROVED sha=${p.head()}` });
    assert.deepEqual(p.verdicts().map((one) => [one.data.role, one.data.verdict, one.data.why]), [["card-reviewer", "CHANGES", WHY]]);
    assert.equal(p.factsOf("approved").length, 0);
  });
}
lensRefused("briefed performance, says windows-process", { brief: "performance", lens: "windows-process" });
lensRefused("a plain card-reviewer says lens=performance", { brief: "", lens: "performance" });
lensRefused("briefed performance, drops the lens", { brief: "performance", lens: undefined });

// ---------- class 4: races and a crash

/** one SubagentStop through the real hook as a child the test waits for and stops */
const stopping = (t, p, role, id, message) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [HOOK], { cwd: p.main, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main }, stdio: ["pipe", "ignore", "pipe"], windowsHide: true });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  let err = "";
  child.stderr.on("data", (data) => { err += data; });
  child.on("error", reject);
  child.on("close", (code) => resolve({ code, err }));
  child.stdin.end(JSON.stringify({ cwd: p.main, hook_event_name: "SubagentStop", agent_type: `trickster:${role}`, agent_id: id, last_assistant_message: message }));
});

test("two reviewers' stops at once on the third head write one question holding both findings", T, async (t) => {
  const p = rounding(t);
  p.rounds(2);
  p.fix();
  const roles = ["card-reviewer", "security-reviewer"];
  for (const role of roles) assert.equal(p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: `trickster:${role}`, prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } }).status, 0);
  const report = (at) => `CHANGES: x\nsrc/c${at}.js:${at} finding ${at}\nProcesses left: none\nverdict: CHANGES sha=${p.head()}`;
  const runs = await Promise.all(roles.map((role, at) => stopping(t, p, role, `${role}-race`, report(at + 1))));
  assert.deepEqual(runs.map((run) => run.code), [0, 0], JSON.stringify(runs));
  assert.equal(p.questions().length, 1, JSON.stringify(p.item().steps));
  assert.match(p.open()[0].text, /finding 1/);
  assert.match(p.open()[0].text, /finding 2/);
});

test("facts past the cap with no question (a crash after the verdict facts): the next stop writes the question", T, (t) => {
  const p = rounding(t);
  p.changes(["src/a.js:1 one"]);
  const story = p.verdicts()[0].story;
  for (const sha of ["1", "2"]) appendFact(path.join(p.state, "facts.jsonl"), { story, kind: "verdict", by: "hook", via: "hook", data: { role: "card-reviewer", verdict: "CHANGES", sha: sha.repeat(40) } });
  assert.equal(p.questions().length, 0, "the crash left no question");
  p.verdict("card-reviewer", "BLOCKED");
  assert.equal(p.questions().length, 1);
});

// ---------- class 7: fail closed on an unreadable store

test("an unreadable story store never approves: the stop exits 0 and writes no approved fact", T, (t) => {
  const p = rounding(t);
  fs.writeFileSync(path.join(p.state, "stories.json"), "{ not json é");
  const started = p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:card-reviewer", prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } });
  const stop = p.hook({ hook_event_name: "SubagentStop", agent_type: "trickster:card-reviewer", agent_id: "r-bad", last_assistant_message: `APPROVED: ok\nProcesses left: none\nverdict: APPROVED sha=${p.head()}` });
  assert.deepEqual([started.status, stop.status], [0, 0], `${started.stderr}${stop.stderr}`);
  assert.equal(p.factsOf("approved").length, 0);
});
