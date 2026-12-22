// #934 R7 (security review, fix round 1): who runs a merge, when the shell adds to the words or the call waits. The call log
// is written by the live hook fact-guard or by its own two functions; anything it cannot match is not the main conversation's.
// Fixture: test/helpers/merge-train.js. The night run's other journeys: test/merge/night-run.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync, execFile } = require("node:child_process");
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
/** an agent's line as the hook writes it, for the verbs whose text the hook already refuses an agent */
const agentLine = (p, agent, command) => logCall(p.state, { agent, cwd: p.wt, cmd: storyText(command, undefined, { agent: true }) });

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

test("the shipper's --auto is refused, naming it and the way out; the main conversation's own --auto then merges", { timeout: 120000 }, (t) => {
  const p = riskyNight(t);
  hooked(p, "pr-shipper", "trickster merge 1 --auto", 20);
  const refused = auto(p, 1, CLAUDE);
  holds(p, 1, refused, /asked by pr-shipper.*ask from the main conversation: trickster merge 1 --auto/);
  assert.doesNotMatch(say(refused), /trickster merge 1(?! --auto)/, "dropping --auto is not offered");
  hooked(p, null, "trickster merge 1 --auto");
  merges(p, 1, auto(p, 1, CLAUDE));
});

test("an agent's mentions of the merge command do not block the main conversation", { timeout: 120000 }, (t) => {
  for (const mention of ['git grep "trickster merge" $F', "trickster merge <pr>", "trickster merge --help"]) {
    assert.equal(who(t, [[null, "trickster merge 1 --auto", 20], ["builder", mention, 5]]), null, mention);
  }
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
    assert.equal(who(t, [[null, "trickster merge 1 --auto", 400], ["builder", command, 300]]), "builder", `agent: ${command}`);
  }
});

test("the latest call with exactly these words decides, by its time and not its place in the log; the train the same", (t) => {
  for (const words of ["1 --auto", "--train --auto"]) {
    const call = `trickster merge ${words}`;
    assert.equal(who(t, [[null, call, 20], ["builder", call, 5]], words), "builder", `${words}: an agent asked last`);
    assert.equal(who(t, [["builder", call, 20], [null, call, 5]], words), null, `${words}: the main conversation asked last`);
    assert.equal(who(t, [[null, call, 5], ["builder", call, 20]], words), null, `${words}: written last is not asked last`);
  }
});

test("two callers in the same second, no line with these words, or an unreadable log: --auto is refused", (t) => {
  const call = "trickster merge 1 --auto";
  assert.equal(who(t, [["builder", call, 10], [null, call, 10]]), "builder", "agent then main");
  assert.equal(who(t, [[null, call, 10], ["builder", call, 10]]), "builder", "main then agent");
  for (const lines of [[], [[null, "bash night.sh", 1]], [[null, "trickster merge 2 --auto", 1]]]) {
    assert.equal(who(t, lines), "an unknown caller (no logged call has these words)", JSON.stringify(lines));
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster call é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* temp */ } });
  fs.mkdirSync(path.join(dir, "hook-calls.jsonl"));
  const had = process.env.CLAUDECODE;
  process.env.CLAUDECODE = "1";
  try { assert.ok(callerAgent(dir, Date.now(), ["merge", "1", "--auto"]), "unreadable"); } finally { if (had === undefined) delete process.env.CLAUDECODE; else process.env.CLAUDECODE = had; }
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

// #1172 value 8, security fix round: what an agent hides in quotes is still the agent's call
const WRAPPED = [
  (call) => `echo "PR #1: $(${call} 2>&1 | tail -3)"`,
  (call) => `cmd /c "${call}"`,
  (call) => `bash -lc '${call} && echo done'`,
  (call) => `bash <<EOF\n${call}\nEOF`,
  (call) => `# don't\n${call}\necho 'done'`,
];

test("an agent's quoted or wrapped call never leaves the main conversation's older line to decide", { timeout: 120000 }, (t) => {
  const p = riskyNight(t), had = process.env.CLAUDECODE;
  t.after(() => { if (had === undefined) delete process.env.CLAUDECODE; else process.env.CLAUDECODE = had; });
  process.env.CLAUDECODE = "1";
  for (const [typed, args] of [["merge 1 --auto", ["merge", "1", "--auto"]], ["merge --train --auto", ["merge", "--train", "--auto"]], ["switch autoMerge off", ["switch", "autoMerge", "off"]]]) {
    for (const wrap of WRAPPED) {
      const command = wrap(`trickster ${typed}`);
      fs.rmSync(path.join(p.state, "hook-calls.jsonl"), { force: true });
      hooked(p, null, `trickster ${typed}`, 20);
      (args[0] === "switch" ? agentLine : hooked)(p, "pr-shipper", command);
      assert.equal(callerAgent(p.state, Date.now(), args), "pr-shipper", command);
    }
  }
});

test("an agent's quoted call of a verb closes the verb tier of the main conversation's cut line", { timeout: 120000 }, (t) => {
  const p = riskyNight(t), ids = Array.from({ length: 200 }, (_, at) => String(at + 1)).join(" ");
  fs.rmSync(path.join(p.state, "hook-calls.jsonl"), { force: true });
  hooked(p, null, `trickster story batch set ${ids} --goal h`, 20);
  agentLine(p, "builder", "bash -c 'trickster story batch set 900 --goal y'");
  assert.equal(callerAgent(p.state, Date.now(), ["batch", "set", ids, "--goal", "h"]), "builder");
});

// #1172 security fix round 3: one logged merge of the main conversation answers one merge run, whatever a later agent types
const FORMS = [
  ["Bash", "for n in 1; do trickster merge $n --auto; done"],
  ["Bash", 'PR=1; trickster merge "$PR" --auto'],
  ["PowerShell", 'node "C:\\x y\\bin\\trickster.js" merge 1 --auto'],
];

test("a merge line that answered a run answers no agent's loop, variable or path form", { timeout: 300000 }, (t) => {
  const p = train(t, [{ files: RISKY, story: { approved: false } }], { template: tpls });
  owner(p, "switch", "autoMerge", "on");
  owner(p, "switch", "nightRun", later());
  hooked(p, null, "trickster merge 1 --auto", 300);
  holds(p, 1, auto(p, 1, CLAUDE), /security/i); // the main conversation's run: not ready yet
  p.fact(1, "verdict", "security-reviewer", { role: "security-reviewer", verdict: "APPROVED", sha: p.heads[0] });
  p.fact(1, "approved", "reviewer", { sha: p.heads[0] });
  for (const [, command] of FORMS) {
    agentLine(p, "pr-shipper", command);
    holds(p, 1, auto(p, 1, CLAUDE), /already answered/);
  }
  hooked(p, null, "trickster merge 1 --auto"); // typed again: its own line
  merges(p, 1, auto(p, 1, CLAUDE));
});

const ASK = `process.stdout.write(JSON.stringify(require(${JSON.stringify(path.join(ROOT, "scripts", "story", "call-log.js"))}).callerAgent(process.argv[1], Date.now(), ["merge", ...process.argv[2].split(" ")])))`;
const askEnv = () => ({ ...process.env, CLAUDECODE: "1", TRICKSTER_AGENT: "" });
/** one merge run of its own process: null is the main conversation */
const ask = (dir, words = "1 --auto") => JSON.parse(spawnSync(process.execPath, ["-e", ASK, dir, words], { encoding: "utf8", windowsHide: true, timeout: 60000, env: askEnv() }).stdout);
const askAsync = (t, dir) => new Promise((done, failed) => {
  const child = execFile(process.execPath, ["-e", ASK, dir, "1 --auto"], { windowsHide: true, timeout: 60000, env: askEnv() }, (error, out) => (error ? failed(error) : done(JSON.parse(out))));
  t.after(() => { child.kill(); });
});
/** a log with one merge line of the main conversation */
test("each different merge of one typed line passes once, and a later agent call of another wording never", { timeout: 120000 }, (t) => {
  const dir = oneLine(t, "trickster merge 1 --auto && trickster merge 2 --auto");
  for (const words of ["1 --auto", "2 --auto"]) assert.equal(ask(dir, words), null, words);
  for (const words of ["1 --auto", "2 --auto"]) assert.match(String(ask(dir, words)), /already answered/, words);
  logCall(dir, { agent: "pr-shipper", cmd: storyText("for n in 1 2; do trickster merge $n --auto; done", undefined, { agent: true }) });
  for (const words of ["1 --auto", "2 --auto"]) assert.notEqual(ask(dir, words), null, words);
});

function oneLine(t, typed = "trickster merge 1 --auto") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster claim é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* temp */ } });
  logCall(dir, { cmd: storyText(typed), now: Date.now() - 2000 });
  return dir;
}

test("a second run on one merge line is refused; the same words typed again pass", { timeout: 120000 }, (t) => {
  const dir = oneLine(t);
  assert.equal(ask(dir), null);
  assert.match(String(ask(dir)), /already answered/);
  logCall(dir, { cmd: storyText("trickster merge 1 --auto") });
  assert.equal(ask(dir), null);
});

test("a used plain merge line is not accepted again by the window rule", { timeout: 120000 }, (t) => {
  const dir = oneLine(t, "trickster merge 1");
  assert.equal(ask(dir, "1"), null);
  assert.match(String(ask(dir, "1")), /already answered/);
});

test("two merge runs at once on one line: exactly one passes", { timeout: 120000 }, async (t) => {
  const dir = oneLine(t);
  const got = await Promise.all([askAsync(t, dir), askAsync(t, dir)]);
  assert.equal(got.filter((one) => one === null).length, 1, JSON.stringify(got));
});

test("a merge claim older than 10 minutes still holds after a verdict's cleanup", { timeout: 120000 }, (t) => {
  const dir = oneLine(t);
  assert.equal(ask(dir), null);
  const old = new Date(Date.now() - 20 * 60000);
  for (const folder of ["merge-claims", "verdict-claims"].map((name) => path.join(dir, name)).filter((one) => fs.existsSync(one))) {
    for (const name of fs.readdirSync(folder)) fs.utimesSync(path.join(folder, name), old, old);
  }
  require("../../scripts/story/call-log").verdictCaller(dir, Date.now(), "APPROVED", "a".repeat(40));
  assert.match(String(ask(dir)), /already answered/);
});

test("merge --auto fails closed when no claim can be written", { timeout: 120000 }, (t) => {
  const dir = oneLine(t);
  fs.writeFileSync(path.join(dir, "merge-claims"), "a file where the folder goes");
  assert.notEqual(ask(dir), null);
});
