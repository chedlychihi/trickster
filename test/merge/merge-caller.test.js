// #934 R7 (security review, fix round 1): who runs a merge, when the shell adds to the words or the call waits. The call log
// is written by the live hook fact-guard or by its own two functions; anything it cannot match is not the main conversation's.
// Fixture: test/helpers/merge-train.js. The night run's other journeys: test/merge/night-run.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { train, say } = require("../helpers/merge-train");
const { templateSet, ROOT } = require("../helpers/project");
const { logCall, storyText, callerAgent } = require("../../scripts/story/call-log");
const { cli } = require("../helpers/switch");

const RISKY = { "scripts/hooks/guard.js": "// changed\n" };
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const owner = (p, ...args) => { const run = cli(args, p.wt, { ...p.env, TRICKSTER_AGENT: "" }); assert.equal(run.status, 0, `${args.join(" ")}: ${say(run)}`); };
const auto = (p, n, env) => p.run("merge", [String(n), "--auto"], { env: { ...p.env, ...env } });
const holds = (p, n, run, pattern) => { assert.equal(run.status, 1, say(run)); assert.match(say(run), pattern); assert.equal(p.states()[n], "OPEN", `PR ${n} stays open`); };
const merges = (p, n, run) => { assert.equal(run.status, 0, say(run)); assert.equal(p.states()[n], "MERGED", `PR ${n} merged`); };
const later = () => { const d = new Date(Date.now() + 2 * 36e5); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

// --- who the caller is, when the shell adds to the words or waits (security review, fix round 1) ----------------------

const CLAUDE = { TRICKSTER_AGENT: "", CLAUDECODE: "1" };
/** the command as the live hook fact-guard logs it (agent null: the main conversation), then moved `seconds` into the past */
function hooked(p, agent, command, seconds = 0) {
  const input = { hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, cwd: p.wt, ...(agent ? { agent_id: `${agent}-1`, agent_type: `trickster:${agent}` } : {}) };
  spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "fact-guard.js")], { cwd: p.wt, input: JSON.stringify(input), encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.wt, TRICKSTER_AGENT: "" } });
  const log = path.join(p.state, "hook-calls.jsonl"), lines = fs.readFileSync(log, "utf8").trim().split("\n");
  lines.push(JSON.stringify({ ...JSON.parse(lines.pop()), at: new Date(Date.now() - seconds * 1000).toISOString() }));
  fs.writeFileSync(log, lines.join("\n") + "\n");
}
const riskyNight = (t) => {
  const p = train(t, [{ files: RISKY }], { template: tpls });
  p.fact(1, "verdict", "security-reviewer", { role: "security-reviewer", verdict: "APPROVED", sha: p.heads[0] });
  owner(p, "switch", "autoMerge", "on");
  owner(p, "switch", "nightRun", later());
  return p;
};

test("a subagent's chained command logged 300 s before its merge starts is still a subagent's: the risky PR waits", { timeout: 120000 }, (t) => {
  const p = riskyNight(t);
  hooked(p, "builder", "gh pr checks 1 --watch && trickster merge 1 --auto", 300);
  holds(p, 1, auto(p, 1, CLAUDE), /main conversation|subagent/i);
});

test("the main conversation's redirected merge is its own, though a builder called 5 s before", { timeout: 120000 }, (t) => {
  const p = riskyNight(t);
  hooked(p, "builder", "npm test", 5);
  hooked(p, null, "trickster merge 1 --auto 2>&1 | tail -20");
  merges(p, 1, auto(p, 1, CLAUDE));
});

test("a subagent's redirected merge is refused though the main conversation typed the plain form 20 s before", { timeout: 120000 }, (t) => {
  const p = riskyNight(t);
  hooked(p, null, "trickster merge 1 --auto", 20);
  hooked(p, "builder", "trickster merge 1 --auto 2>&1 | tail -20");
  holds(p, 1, auto(p, 1, CLAUDE), /main conversation|subagent/i);
});

/** a throwaway log; `lines`: [agent, command, seconds ago] → who `trickster merge <words>` is read as */
function who(t, lines, words = "1 --auto", terminal = false, claude = "1") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster call é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* temp */ } });
  const had = process.env.CLAUDECODE;
  if (claude) process.env.CLAUDECODE = claude; else delete process.env.CLAUDECODE;
  try {
    for (const [agent, command, ago] of lines) logCall(dir, { agent, cmd: storyText(command), now: Date.now() - ago * 1000 });
    return callerAgent(dir, Date.now(), ["merge", ...words.split(" ")], undefined, terminal);
  } finally { if (had === undefined) delete process.env.CLAUDECODE; else process.env.CLAUDECODE = had; }
}

const SAME = ["trickster merge 1 --auto", 'trickster merge "1" --auto', "trickster merge 1 --auto; echo done", "trickster merge 1 --auto & wait", "X=1 trickster merge 1 --auto",
  "cd sub && trickster merge 1 --auto", "trickster.cmd merge 1 --auto", "node .trickster/pkg/v1/bin/trickster.js merge 1 --auto", "trickster merge 1 --auto 2>&1 | tail -20",
  "trickster merge 1 --auto 2>err.log", "trickster merge 1 --auto > out.log", "trickster merge 1 --auto >> out.log", "trickster merge 1 --auto *> out.log", "(trickster merge 1 --auto)", "trickster merge 1 --auto # night"];

test("shell additions: each form is the main conversation's own call, and an agent's stays the agent's after 300 s", (t) => {
  for (const command of SAME) {
    assert.equal(who(t, [[null, command, 40], ["builder", "npm test", 5]]), null, `main: ${command}`);
    assert.equal(who(t, [["builder", command, 300], [null, "trickster merge 1 --auto", 20]]), "builder", `agent: ${command}`);
  }
});

test("what cannot be matched fails closed for --auto", (t) => {
  for (const command of ["trickster merge $PR --auto", "trickster merge --auto 1", "trickster merge 1 > o --auto"]) assert.equal(who(t, [["builder", command, 300], [null, "trickster merge 1 --auto", 20]]), "builder", command);
  assert.ok(who(t, [[null, "bash night.sh", 1]]), "a call hidden in a script is nobody's own");
  assert.equal(who(t, [["builder", "trickster merge 2 --auto", 300], [null, "trickster merge 1 --auto", 1]]), null, "another PR's line does not count");
});

test("the owner's own terminal is not refused for an agent's old line", (t) => {
  const old = [["builder", "trickster merge 1 --auto", 300]];
  assert.equal(who(t, old, "1 --auto", false, null), null, "a plain terminal");
  const had = [process.stdin.isTTY, process.stdout.isTTY, process.env.TRICKSTER_AGENT];
  process.stdin.isTTY = process.stdout.isTTY = true;
  delete process.env.TRICKSTER_AGENT;
  try { assert.equal(who(t, old, "1 --auto", true), null, "a terminal tab inside Claude Code"); } finally {
    [process.stdin.isTTY, process.stdout.isTTY] = had;
    if (had[2] !== undefined) process.env.TRICKSTER_AGENT = had[2];
  }
});
