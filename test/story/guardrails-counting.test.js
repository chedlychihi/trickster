// #84 Part 0, the security pre-check's counting rows (84-threats-security-reviewer.md classes 1, 2, 4, 7): which stops count as
// a round, ignored old lens text, two stops at once, a missing question written by the next stop,
// and an unreadable store that never approves. The answers and the ruling's guards: guardrails-threats.test.js.
// #884: a BLOCKED report is text only (no verdict command, no fact, no round); a refused verdict command records nothing.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { logCall } = require("../helpers/verdict-command");
const { ROOT } = require("../helpers/project");
const { rounding } = require("../helpers/guardrails");
const { appendFact } = require("../../scripts/story/facts");

const T = { timeout: 180000 };
const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");

test("a BLOCKED report that lists findings is text only (#884): no fact, no third round, no question", T, (t) => {
  const p = rounding(t);
  p.rounds(2);
  p.fix();
  p.verdict("card-reviewer", "BLOCKED", { findings: ["src/b.js:2 cannot build"] });
  assert.equal(p.verdicts().length, 2);
  assert.equal(p.questions().length, 0);
});

test("verdicts of reviewers on a branch that does not resolve are refused (#884: no sha-unknown rounds): no fact, no question", T, (t) => {
  const p = rounding(t);
  p.changes(["src/a.js:1 one"]);
  p.verdict("card-reviewer", "CHANGES", { branch: "feature/gone" });
  p.verdict("card-reviewer", "CHANGES", { branch: "feature/gone" });
  assert.equal(p.verdicts().length, 1);
  assert.equal(p.questions().length, 0);
});

for (const role of ["ux-reviewer"]) {
  test(`${role}: its CHANGES on three heads ask, and a malformed verdict text line records nothing (#884)`, T, (t) => {
    const p = rounding(t);
    p.changes(["src/a.js:1 one"], role);
    p.fix();
    p.changes(["src/b.js:2 two"], role);
    p.fix();
    p.verdict(role, "APPROVED", { line: `verdict: LGTM sha=${p.head()}` });
    assert.equal(p.verdicts().findLast((one) => one.data.sha === p.head()), undefined, JSON.stringify(p.verdicts()));
    assert.equal(p.questions().length, 0, "no third round");
  });
}

// ---------- #1490: lens reviews are gone, a `Lens:` brief line or an old flag names no role

/** whatever the brief or an old line says, the role is the plain one */
function lensOfBrief(name, { brief, lens }, role) {
  test(`a verdict is the plain role's: ${name}`, T, (t) => {
    const p = rounding(t);
    p.verdict("card-reviewer", "APPROVED", { brief: brief ? `Lens: ${brief}` : "", line: `verdict: APPROVED sha=${p.head()}${lens ? ` lens=${lens}` : ""}` });
    assert.deepEqual(p.verdicts().map((one) => [one.data.role, one.data.verdict]), [[role, "APPROVED"]]);
    assert.equal(p.factsOf("approved").length, 1, "the plain role approves");
    assert.ok(p.factsOf("agent-started").every((one) => !Object.hasOwn(one.data, "lens")));
    assert.ok(p.factsOf("agent-stopped").every((one) => !Object.hasOwn(one.data, "lens")));
    assert.ok(p.verdicts().every((one) => !Object.hasOwn(one.data, "lens")));
  });
}
lensOfBrief("briefed performance, says windows-process", { brief: "performance", lens: "windows-process" }, "card-reviewer");
lensOfBrief("a plain card-reviewer says lens=performance", { brief: "", lens: "performance" }, "card-reviewer");
lensOfBrief("briefed performance, drops the lens", { brief: "performance", lens: undefined }, "card-reviewer");

// ---------- class 4: races and a crash

/** one real child the test waits for and stops: the hook with `input` on stdin, or the CLI with `args` */
const child = (t, p, file, args, input) => new Promise((resolve, reject) => {
  const run = spawn(process.execPath, [file, ...args], { cwd: p.main, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main }, stdio: ["pipe", "ignore", "pipe"], windowsHide: true });
  t.after(() => { if (run.exitCode === null) run.kill(); });
  let err = "";
  run.stderr.on("data", (data) => { err += data; });
  run.on("error", reject);
  run.on("close", (code) => resolve({ code, err }));
  run.stdin.end(input || "");
});
/** the reviewers' own commands at once (#884), then their stops: the question the first command writes takes the findings of the reports */
const stopping = async (t, p, jobs) => {
  for (const { role, id, sha } of jobs) logCall(p, role, id, ["CHANGES", "--sha", sha]);
  const commands = await Promise.all(jobs.map(({ sha }) => child(t, p, path.join(ROOT, "bin", "trickster.js"), ["verdict", "CHANGES", "--sha", sha])));
  const stops = [];
  for (const { role, id, message } of jobs) stops.push(await child(t, p, HOOK, [], JSON.stringify({ cwd: p.main, hook_event_name: "SubagentStop", agent_type: `trickster:${role}`, agent_id: id, last_assistant_message: message })));
  return [...commands, ...stops];
};

test("two reviewers' stops at once on the third head write one question holding both findings", T, async (t) => {
  const p = rounding(t);
  p.rounds(2);
  p.fix();
  const roles = ["card-reviewer", "security-reviewer"];
  for (const role of roles) assert.equal(p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: `trickster:${role}`, prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } }).status, 0);
  const report = (at) => `CHANGES: x\nsrc/c${at}.js:${at} finding ${at}\nProcesses left: none`;
  const runs = await stopping(t, p, roles.map((role, at) => ({ role, id: `${role}-race`, sha: p.head(), message: report(at + 1) })));
  assert.deepEqual(runs.map((run) => run.code), [0, 0, 0, 0], JSON.stringify(runs));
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
  p.verdict("card-reviewer", "CHANGES", { findings: ["src/z.js:9 again"] }); // a BLOCKED is text only now (#884)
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
