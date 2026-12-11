// #313 part 3, facts by tools (docs/specs/self-maintaining-stories.md Flow 6, Spec values "Agent fact lines"; Test plan
// "Part 3, journey facts"): a fact comes from a tool or a hook, never typed by hand. `story fact` by hand is refused
// naming the tool; the main conversation's `--force "<reason>"` writes it with `via: forced`, a subagent's is refused;
// the agent-stop hook writes the agent facts from the fact lines ending the agent's report; check and retro list every
// forced fact. The codex collect case (item 4) is in test/phase7-codex.test.js.
// Choices of this test (not fixed by the spec): the refusal names the tool in its stderr (merge, ship or hook); `via`
// is a top-level field of the fact line; a malformed fact line writes a `finding` log entry on the story; the retro's
// gathered.json carries the forced fact's reason somewhere.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const { viaCommand } = require("../helpers/verdict-command");
const { storyProject, CLI } = require("../helpers/story-mgmt");

const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
const FAKE_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");

/** A project with story #1 "Cart é"; p.bytes() the facts and list; p.as(agent, …) runs the story command as a subagent */
function setup(t) {
  const p = storyProject(t);
  p.ok("add", "Cart é");
  p.bytes = () => ["stories.json", "facts.jsonl"].map((name) => (fs.existsSync(path.join(p.state, name)) ? fs.readFileSync(path.join(p.state, name), "utf8") : ""));
  p.as = (agent, ...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: agent } });
  return p;
}

/** The hook as Claude Code runs it: one event on stdin */
const hook = (p, input) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ cwd: p.main, ...input }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
const startAgent = (p, role) => hook(p, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: role, prompt: "Job card on story #1, branch feature/a-1-cart. Read it with: trickster story card show 1" } });
const stopAgent = (p, role, report) => hook(p, viaCommand(p, { hook_event_name: "SubagentStop", agent_type: `trickster:${role}`, agent_id: `${role}-1`, last_assistant_message: report })); // #884: a verdict line is the reviewer's command first
const log = (p) => p.item(1).log || [];

test("a fact typed by hand is refused naming the tool, whatever its kind; nothing written", (t) => {
  const p = setup(t);
  const cases = [["merged", '{"pr":5}', /merge/i], ["approved", "{}", /hook/i], ["shipped", '{"pr":5}', /ship/i],
    ["tests-written", '{"branch":"feature/a-1-cart","commit":"abc1234","failing":2}', /hook/i], ["built", "{}", /hook|tool/i], ["hold", "{}", /tool|hook/i]];
  for (const [kind, data, tool] of cases) {
    const before = p.bytes();
    const done = p.run("fact", "1", kind, "--data", data);
    assert.equal(done.status, 1, `${kind} refused: ${done.stdout}${done.stderr}`);
    assert.match(done.stderr, tool, `${kind} names its tool`);
    assert.deepEqual(p.bytes(), before, `${kind}: nothing written`);
  }
});

test("the main conversation's --force writes the fact with via forced and its reason; a subagent's --force is refused", (t) => {
  const p = setup(t);
  p.ok("fact", "1", "approved", "--data", "{}", "--force", "the hook was down é");
  const forced = p.facts().filter((one) => one.kind === "approved");
  assert.equal(forced.length, 1);
  assert.equal(forced[0].via, "forced");
  assert.equal(forced[0].data.reason, "the hook was down é");
  const before = p.bytes();
  const done = p.as("builder", "fact", "1", "merged", "--data", '{"pr":5}', "--force", "I know better");
  assert.equal(done.status, 1, `${done.stdout}${done.stderr}`);
  assert.match(done.stderr, /--force|agent|subagent/i);
  assert.deepEqual(p.bytes(), before, "nothing written");
});

test("story check and the retro list a forced fact with its reason", (t) => {
  const p = setup(t);
  p.ok("fact", "1", "approved", "--data", "{}", "--force", "the hook was down é");
  const check = p.run("check");
  assert.match(check.stdout, /the hook was down é/);
  const prs = path.join(p.dir, "prs.json");
  fs.writeFileSync(prs, "[]");
  const env = { ...process.env, TRICKSTER_GH: FAKE_GH, FAKE_GH_FILE: prs };
  const gather = spawnSync(process.execPath, [CLI, "story", "retro", "gather"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env });
  assert.equal(gather.status, 0, gather.stderr);
  const gathered = fs.readFileSync(path.join(p.state, "retros", "gathered.json"), "utf8");
  assert.match(gathered, /the hook was down é/);
});

test("the agent-stop hook records tests-written from the test-writer's fact line alone, via hook; every fact it writes has via", (t) => {
  const p = setup(t);
  assert.equal(startAgent(p, "test-writer").status, 0);
  const report = "DONE: 3 tests, all failing for the missing cart total.\nfact: tests-written branch=feature/a-1-cart commit=abc1234 failing=3";
  assert.equal(stopAgent(p, "test-writer", report).status, 0);
  const written = p.facts().filter((one) => one.kind === "tests-written");
  assert.equal(written.length, 1, "one tests-written fact");
  assert.deepEqual([written[0].via, written[0].data.branch, written[0].data.commit, Number(written[0].data.failing)], ["hook", "feature/a-1-cart", "abc1234", 3]);
  const byHook = p.facts().filter((one) => one.by === "hook");
  assert.ok(byHook.length >= 2 && byHook.every((one) => one.via === "hook"), `every hook fact carries via: ${JSON.stringify(byHook)}`);
});

test("a malformed fact line writes no fact and one finding naming the line", (t) => {
  const p = setup(t);
  startAgent(p, "test-writer");
  stopAgent(p, "test-writer", "DONE: 3 tests.\nfact: tests-written branch=feature/a-1-cart failing=three");
  assert.equal(p.facts().filter((one) => one.kind === "tests-written").length, 0);
  const findings = log(p).filter((entry) => entry.type === "finding");
  assert.equal(findings.length, 1, JSON.stringify(log(p)));
  assert.match(findings[0].text, /fact/i);
});

test("a reviewer's verdict line writes approved and a report entry; the first line of the report no longer decides", (t) => {
  const p = setup(t);
  // #84 Part 0 (fail closed): the verdict's sha is the branch's full head, else the stop is a CHANGES round; so the reviewer starts on feature/x
  hook(p, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "card-reviewer", prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } });
  const sha = spawnSync("git", ["rev-parse", "feature/x"], { cwd: p.main, encoding: "utf8", windowsHide: true }).stdout.trim();
  stopAgent(p, "card-reviewer", `Reviewed the diff against the card; all findings fixed.\nverdict: APPROVED sha=${sha}`);
  const approved = p.facts().filter((one) => one.kind === "approved");
  assert.equal(approved.length, 1);
  assert.equal(approved[0].via, "hook");
  const report = log(p).find((entry) => entry.type === "report");
  assert.ok(report, JSON.stringify(log(p)));
  assert.deepEqual([report.role, report.verdict, report.sha], ["card-reviewer", "APPROVED", sha]);
});

// ---- fix round 1 (#334): the subagent guard hook, hostile lines, the first-line fallback, the sha check, the line cap, look-ok

const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const guard = (p, command, extra = {}) => spawnSync(process.execPath, [GUARD], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...extra }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
const headOf = (p) => spawnSync("git", ["rev-parse", "feature/x"], { cwd: p.main, encoding: "utf8", windowsHide: true }).stdout.trim();

test("the fact guard hook refuses a subagent's story fact --force and its look-ok; the main conversation's passes", (t) => {
  const p = setup(t);
  const forced = guard(p, 'trickster story fact 1 merged --data \'{"pr":5}\' --force "I know better"', { agent_id: "b1", agent_type: "trickster:builder" });
  assert.equal(forced.status, 2, forced.stderr);
  assert.match(forced.stderr, /subagent|agent/i);
  assert.equal(guard(p, "node bin/trickster.js story fact 1 look-ok --by you", { agent_id: "b1" }).status, 2, "look-ok by a subagent");
  assert.equal(guard(p, 'trickster story fact 1 merged --force "repair"').status, 0, "no agent_id: the main conversation");
  assert.equal(guard(p, "trickster story show 1", { agent_id: "b1" }).status, 0, "a subagent's other commands");
});

test("the fact guard hook refuses a subagent's story undo and story restore (#376); the main conversation's pass", (t) => {
  const p = setup(t);
  for (const command of ["trickster story undo 1", "node bin/trickster.js story restore 2026-11-30T10-00-00-000Z.json"]) {
    const refused = guard(p, command, { agent_id: "b1", agent_type: "trickster:builder" });
    assert.equal(refused.status, 2, `${command}: ${refused.stderr}`);
    assert.match(refused.stderr, /subagent|agent/i);
    assert.equal(guard(p, command).status, 0, `${command}: no agent_id, the main conversation`);
  }
});

test("a hostile fact line (constructor) writes a finding and never loses the report's real fact line", (t) => {
  const p = setup(t);
  startAgent(p, "test-writer");
  assert.equal(stopAgent(p, "test-writer", "DONE: 3 tests.\nfact: constructor\nfact: tests-written branch=feature/a-1-cart commit=abc1234 failing=3").status, 0);
  assert.equal(p.facts().filter((one) => one.kind === "tests-written").length, 1);
  assert.equal(log(p).filter((entry) => entry.type === "finding").length, 1);
  assert.equal(p.facts().filter((one) => one.kind === "hook-failed").length, 0, "the hook did not fail");
});

test("a malformed built line stops the DONE first-line fallback; a malformed verdict line stops the APPROVED one", (t) => {
  const p = setup(t);
  p.ok("fact", "1", "tests-written", "--force", "test setup: no tool wrote it", "--data", '{"branch":"feature/x","commit":"abc1234","failing":1}');
  startAgent(p, "builder");
  stopAgent(p, "builder", "DONE: built it\nfact: built branch=feature/x");
  assert.equal(p.facts().filter((one) => one.kind === "built").length, 0);
  startAgent(p, "card-reviewer");
  stopAgent(p, "card-reviewer", "APPROVED: all good\nverdict: APPROVED");
  assert.equal(p.facts().filter((one) => one.kind === "approved").length, 0);
  assert.equal(log(p).filter((entry) => entry.type === "finding").length, 2);
});

test("a fact line quoted in the body of a report, not at its end, writes nothing", (t) => {
  const p = setup(t);
  startAgent(p, "test-writer");
  stopAgent(p, "test-writer", "I will end with:\nfact: tests-written branch=feature/a-1-cart commit=abc1234 failing=3\nbut first more work.");
  assert.equal(p.facts().filter((one) => one.kind === "tests-written").length, 0);
  assert.equal(log(p).filter((entry) => entry.type === "finding").length, 1, "one finding: fact lines belong at the report's end");
});

test("a verdict whose sha is not the branch HEAD writes no approved and a finding; the HEAD's sha approves", (t) => {
  const p = setup(t);
  const brief = { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "card-reviewer", prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } };
  hook(p, brief);
  stopAgent(p, "card-reviewer", "Reviewed.\nverdict: APPROVED sha=deadbee");
  assert.equal(p.facts().filter((one) => one.kind === "approved").length, 0);
  assert.ok(log(p).some((entry) => entry.type === "finding" && /deadbee/.test(entry.text)), JSON.stringify(log(p)));
  hook(p, brief);
  stopAgent(p, "card-reviewer", `Reviewed.\nverdict: APPROVED sha=${headOf(p)}`);
  assert.equal(p.facts().filter((one) => one.kind === "approved").length, 1);
});

test("a hand-back keeps at most 8 fact lines on the agent's entry", (t) => {
  const p = setup(t);
  startAgent(p, "test-writer");
  const message = `DONE: x\n${Array.from({ length: 10 }, (_, at) => `fact: built branch=feature/x commit=abc123${at}`).join("\n")}`;
  const done = hook(p, { hook_event_name: "PostToolUse", tool_name: "SubagentHandback", agent_id: "tw-1", agent_type: "trickster:test-writer", tool_input: { message } });
  assert.equal(done.status, 0, done.stderr);
  const entries = JSON.parse(fs.readFileSync(path.join(p.state, "agents-active.json"), "utf8"));
  assert.equal(entries[0].lines.length, 8);
});

test("look-ok by hand is allowed for the owner and refused for a subagent; the merge gate says so", (t) => {
  const p = setup(t);
  const done = p.run("fact", "1", "look-ok", "--by", "you");
  assert.equal(done.status, 0, done.stderr);
  const [one] = p.facts().filter((fact) => fact.kind === "look-ok");
  assert.deepEqual([one.by, one.via], ["you", "tool"]);
  const before = p.bytes();
  const agent = p.as("builder", "fact", "1", "look-ok", "--by", "you");
  assert.equal(agent.status, 1);
  assert.match(agent.stderr, /owner|subagent|agent/i);
  assert.deepEqual(p.bytes(), before);
});

// ---- fix round 2 (#334)

test("the fact guard hook refuses every form that still reaches the CLI's --force or look-ok; a leading echo passes", (t) => {
  const p = setup(t);
  const asAgent = (command) => guard(p, command, { agent_id: "b1" }).status;
  for (const command of ["trickster story fact --force r 1 merged", "echo $(trickster story fact 1 merged --force r)", "echo `trickster story fact 1 merged --force r`",
    "trickster.exe story fact 1 merged --force r", "\"C:/x/trickster\" story fact 1 merged --force r", "trickster story fact 1 --by you look-ok", "trickster story fact 1 \"look-ok\" --by you"]) {
    assert.equal(asAgent(command), 2, command);
  }
  assert.equal(asAgent("echo trickster story fact 1 merged --force r"), 0, "text after a leading echo");
  assert.equal(asAgent("trickster story fact 1 merged"), 0, "no --force, no look-ok: the CLI refuses it itself");
});

test("a fact line before other text (Processes left after it) writes no fact and one finding saying where fact lines go", (t) => {
  const p = setup(t);
  startAgent(p, "test-writer");
  stopAgent(p, "test-writer", "DONE: 3 tests.\nfact: tests-written branch=feature/a-1-cart commit=abc1234 failing=3\nProcesses left: none");
  assert.equal(p.facts().filter((one) => one.kind === "tests-written").length, 0);
  const findings = log(p).filter((entry) => entry.type === "finding");
  assert.equal(findings.length, 1, JSON.stringify(log(p)));
  assert.match(findings[0].text, /last lines/i);
});

// ---- fix round 3 (#334)

test("the fact guard hook refuses a quoted --force and a command split over lines by a continuation", (t) => {
  const p = setup(t);
  const asAgent = (command) => guard(p, command, { agent_id: "b1" }).status;
  for (const command of ["trickster story fact 1 merged \"--force\" r", "trickster story fact 1 merged '--force' r",
    "trickster story fact 1 merged \\\n--force r", "trickster story \\\r\nfact 1 merged --force r", "trickster story fact 1 merged `\n--force r", "trickster story fact 1 \\\n'look-ok'"]) {
    assert.equal(asAgent(command), 2, JSON.stringify(command));
  }
  assert.equal(asAgent("trickster story fact 1 merged \\\n--data {}"), 0, "a continuation alone is no reason");
});

// ---- fix round 4 (#334): a flag or look-ok glued to a shell operator

for (const command of ["trickster story fact 5 look-ok&", "trickster story fact 5 look-ok>x", "trickster story fact 5 look-ok<x", "trickster story fact 5 merged --force&", "trickster story fact 5 look-ok&echo", "trickster story fact 5 (look-ok)"]) {
  test(`the fact guard hook refuses a subagent's ${JSON.stringify(command)}`, (t) => {
    const p = setup(t);
    assert.equal(guard(p, command, { agent_id: "b1" }).status, 2);
    assert.equal(guard(p, command).status, 0, "the main conversation passes");
  });
}

// ---- fix round 5 (#334): the env layer (round 6 drops the hook's rewrite: see the call log below). The CLI refuses
// a forced fact, look-ok and set --force when TRICKSTER_AGENT is set; every forced fact stores its agent; story check lists one made by an agent.

const guardEnv = (p, input, env = {}) => spawnSync(process.execPath, [GUARD], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", ...input }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, ...env } });
const rewritten = (done) => (done.stdout.trim() ? JSON.parse(done.stdout).hookSpecificOutput : null);

test("a refused subagent command is refused, not rewritten", (t) => {
  const p = setup(t);
  const done = guardEnv(p, { tool_name: "Bash", agent_id: "a1", agent_type: "builder", tool_input: { command: "trickster story fact 1 merged --force r" } });
  assert.equal(done.status, 2);
  assert.equal(done.stdout.trim(), "");
});

test("the CLI refuses a subagent's story set --force, writing nothing", (t) => {
  const p = setup(t);
  const before = p.bytes();
  const done = p.as("builder", "set", "1", "--pr", "7", "--force", "I know better");
  assert.equal(done.status, 1, `${done.stdout}${done.stderr}`);
  assert.match(done.stderr, /--force|subagent|agent/i);
  assert.deepEqual(p.bytes(), before);
  assert.equal(p.run("set", "1", "--pr", "7", "--force", "owner").status, 0, "the main conversation still can");
});

test("the CLI refuses a subagent's story fact --force of an extension kind too, and its look-ok", (t) => {
  const p = storyProject(t, { extensions: [{ kind: "fact", name: "deployed" }] });
  p.ok("add", "Cart é");
  const before = p.facts().length;
  const agent = (...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: "builder" } });
  assert.equal(agent("fact", "1", "deployed", "--force", "r").status, 1);
  assert.equal(agent("fact", "1", "look-ok", "--by", "you").status, 1);
  assert.equal(p.facts().length, before);
});

test("every forced fact stores its agent: none for the main conversation, from story fact --force and story set --force", (t) => {
  const p = setup(t);
  p.ok("fact", "1", "approved", "--data", "{}", "--force", "repair é");
  p.ok("set", "1", "--pr", "7", "--force", "repair too");
  const forced = p.facts().filter((one) => one.via === "forced");
  assert.equal(forced.length, 2);
  for (const one of forced) assert.ok("agent" in one && one.agent === null, JSON.stringify(one));
});

test("story check lists a forced fact made by an agent as a break of invariant 6, naming the agent", (t) => {
  const p = setup(t);
  fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: "1", kind: "approved", by: "builder", via: "forced", agent: "builder", data: { reason: "I forced it" } })}\n`);
  const done = p.run("check");
  assert.equal(done.status, 1, done.stdout + done.stderr);
  assert.match(done.stdout, /\[6\] #1 .*builder/);
});

test("the text guard still refuses an echo that runs a command in parentheses, a lone CR, story set --force and escape characters", (t) => {
  const p = setup(t);
  const asAgent = (command) => guard(p, command, { agent_id: "b1" }).status;
  for (const command of ["echo (trickster story fact 5 look-ok)", "echo @(trickster story fact 5 look-ok)", "echo <(trickster story fact 5 look-ok)", "echo >(trickster story fact 5 look-ok)",
    "echo x\rtrickster story fact 5 look-ok", "trickster story set 5 --stage merge --force r",
    "trickster story fact 5 look\\-ok", "trickster story fact 5 merged --fo\\rce r", "trickster story\\ fact 5 look-ok", "trickster story fact 5 look-o$()k",
    "trickster story fact 5 merged --fo${x}rce r", "trickster story fact 5 look-o`k", "trickster story fact 5 merged --f`orce r"]) {
    assert.equal(asAgent(command), 2, JSON.stringify(command));
  }
  assert.equal(asAgent("echo trickster story fact 5 merged --force r"), 0, "a plain echo is text");
});

// ---- fix round 6 (#334): the call log replaces the env rewrite (live test: the rewrite broke allow rules)

const CALLS = (p) => path.join(p.state, "hook-calls.jsonl");
const calls = (p) => (fs.existsSync(CALLS(p)) ? fs.readFileSync(CALLS(p), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []);
const logged = (p, agent, ago = 1000) => fs.appendFileSync(CALLS(p), `${JSON.stringify({ at: new Date(Date.now() - ago).toISOString(), agent, cwd: p.main })}\n`);

test("the hook logs every Bash and PowerShell call with its agent (null for the main conversation) and rewrites nothing", (t) => {
  const p = setup(t);
  const agent = guardEnv(p, { tool_name: "Bash", agent_id: "a1b2c3", agent_type: "trickster:builder", tool_input: { command: "git status" } });
  const ps = guardEnv(p, { tool_name: "PowerShell", agent_id: "a1b2c3", tool_input: { command: "Get-Date" } });
  const main = guardEnv(p, { tool_name: "Bash", tool_input: { command: "git status" } });
  for (const done of [agent, ps, main]) { assert.equal(done.status, 0, done.stderr); assert.equal(done.stdout.trim(), "", "no updatedInput"); }
  assert.deepEqual(calls(p).map((one) => one.agent), ["builder", "a1b2c3", null]);
  assert.ok(calls(p).every((one) => Number.isFinite(Date.parse(one.at)) && one.cwd), JSON.stringify(calls(p)));
});

test("the call log keeps the last 200 lines; a project without trickster, or an unwritable state folder, is never an error", (t) => {
  const p = setup(t);
  for (let at = 0; at < 300; at += 1) logged(p, "builder", 400000 - at);
  guardEnv(p, { tool_name: "Bash", tool_input: { command: "git status" } });
  assert.equal(calls(p).length, 301, "trimmed only past twice the 200 kept, so a busy hook never rewrites the file");
  for (let at = 300; at < 500; at += 1) logged(p, "builder", 400000 - at);
  guardEnv(p, { tool_name: "Bash", tool_input: { command: "git status" } });
  const kept = calls(p);
  assert.equal(kept.length, 200);
  assert.equal(kept.at(-1).agent, null, "the newest call is last");
  const elsewhere = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "no trickster é "));
  t.after(() => { try { fs.rmSync(elsewhere, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  assert.equal(guardEnv(p, { cwd: elsewhere, tool_name: "Bash", agent_id: "a1", tool_input: { command: "git status" } }, { CLAUDE_PROJECT_DIR: elsewhere }).status, 0);
  assert.deepEqual(fs.readdirSync(elsewhere), [], "nothing written outside a trickster project");
  const blocked = project(t, { config: minimalConfig() });
  fs.writeFileSync(path.join(blocked.main, ".trickster"), "a file where the state folder goes");
  assert.equal(guardEnv({ main: blocked.main }, { tool_name: "Bash", agent_id: "a1", tool_input: { command: "git status" } }, { CLAUDE_PROJECT_DIR: blocked.main }).status, 0);
});

test("the CLI refuses a forced fact, look-ok and set --force when the latest logged call is an agent's; writes nothing", (t) => {
  const p = setup(t);
  logged(p, "builder");
  const before = p.bytes();
  for (const args of [["fact", "1", "merged", "--data", '{"pr":5}', "--force", "r"], ["fact", "1", "look-ok", "--by", "you"], ["set", "1", "--pr", "7", "--force", "r"]]) {
    const done = p.run(...args);
    assert.equal(done.status, 1, `${args.join(" ")}: ${done.stdout}${done.stderr}`);
    assert.match(done.stderr, /agent|subagent/i);
  }
  assert.deepEqual(p.bytes().slice(0, 2), before.slice(0, 2), "no fact, no change");
});

// ---- fix round 7 (#334): any agent call in the window before the CLI start refuses; Monitor; the log file

test("the CLI allows them with no call logged, when the agent's call is older than the 30 s window, and ignores a call logged after it started", (t) => {
  const p = setup(t);
  assert.equal(p.run("fact", "1", "approved", "--data", "{}", "--force", "no log").status, 0, "no log: a terminal run");
  logged(p, "builder", 120000);
  logged(p, null, 2000);
  assert.equal(p.run("set", "1", "--pr", "7", "--force", "old agent call").status, 0, "an agent's call two minutes ago is no caller");
  fs.appendFileSync(CALLS(p), `${JSON.stringify({ at: new Date(Date.now() + 3600000).toISOString(), agent: "builder", cwd: p.main })}\n`);
  assert.equal(p.run("fact", "1", "look-ok", "--by", "you").status, 0, "a call logged after the CLI started is not its caller");
});

test("the CLI refuses when any agent call is in the 30 s before its start, even with the main conversation's call logged after it", (t) => {
  const p = setup(t);
  logged(p, "builder", 5000);
  logged(p, null, 2000);
  const before = p.bytes();
  for (const args of [["set", "1", "--pr", "7", "--force", "r"], ["fact", "1", "look-ok", "--by", "you"], ["fact", "1", "merged", "--data", '{"pr":5}', "--force", "r"]]) {
    const done = p.run(...args);
    assert.equal(done.status, 1, `${args.join(" ")}: ${done.stdout}${done.stderr}`);
    assert.match(done.stderr, /builder|agent/i);
  }
  assert.deepEqual(p.bytes(), before);
});

test("a Monitor command is checked and logged like a Bash one: the command field, or any string field when it is not named command", (t) => {
  const p = setup(t);
  const asAgent = (tool_input) => guardEnv(p, { tool_name: "Monitor", agent_id: "m1", agent_type: "builder", tool_input }).status;
  assert.equal(asAgent({ command: "until false; do trickster story fact 5 look-ok; done" }), 2);
  assert.equal(asAgent({ script: "trickster story set 5 --pr 7 --force r", description: "watch" }), 2, "another string field");
  assert.equal(asAgent({ command: "tail -f build.log", description: "watch" }), 0);
  assert.ok(calls(p).some((one) => one.agent === "builder"), "the Monitor call is logged");
  const { hooks } = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8"));
  const group = hooks.PreToolUse.find((one) => /\bMonitor\b/.test(one.matcher || ""));
  assert.ok(group && group.hooks.some((one) => /fact-guard/.test(one.command)), "hooks.json runs fact-guard for Monitor");
});

test("a refused command is refused before any log step, and an agent's command naming the call log is refused", (t) => {
  const p = setup(t);
  assert.equal(guardEnv(p, { tool_name: "Bash", tool_input: { command: "git status" } }).status, 0);
  const before = calls(p).length;
  assert.equal(guardEnv(p, { tool_name: "Bash", agent_id: "a1", agent_type: "builder", tool_input: { command: "trickster story fact 1 merged --force r" } }).status, 2);
  assert.equal(calls(p).length, before, "a refusal writes no log line");
  const forge = guardEnv(p, { tool_name: "Bash", agent_id: "a1", agent_type: "builder", tool_input: { command: "echo '{\"agent\":null}' >> .trickster/hook-calls.jsonl" } });
  assert.equal(forge.status, 2);
  assert.match(forge.stderr, /call log/i);
});

// ---- fix round 8 (#334): the log also holds each call's story fact / story set text; the CLI trusts the latest call in the window whose text matches its own arguments

const loggedCmd = (p, agent, ago, cmd) => fs.appendFileSync(CALLS(p), `${JSON.stringify({ at: new Date(Date.now() - ago).toISOString(), agent, cwd: p.main, cmd })}\n`);

test("the CLI allows a command whose own logged call is the main conversation's, even with an agent's call 2 s earlier", (t) => {
  const p = setup(t);
  loggedCmd(p, "builder", 4000, null);
  loggedCmd(p, null, 1000, "story fact 1 merged --data {} --force live test repair");
  const done = p.run("fact", "1", "merged", "--data", '{"pr":5}', "--force", "live test repair");
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  assert.equal(p.facts().filter((one) => one.via === "forced" && one.kind === "merged").length, 1);
});

test("the CLI refuses a command whose own logged call is an agent's, even with a later main-conversation call", (t) => {
  const p = setup(t);
  loggedCmd(p, "builder", 5000, "story fact 1 merged --force r");
  loggedCmd(p, null, 1000, "git status");
  const before = p.bytes();
  const done = p.run("fact", "1", "merged", "--data", '{"pr":5}', "--force", "r");
  assert.equal(done.status, 1, `${done.stdout}${done.stderr}`);
  assert.match(done.stderr, /builder|agent/i);
  assert.deepEqual(p.bytes(), before);
});

test("no logged call matches: an agent call in the window refuses, none allows", (t) => {
  const p = setup(t);
  loggedCmd(p, "builder", 5000, null);
  loggedCmd(p, null, 1000, "story fact 9 merged --force r");
  assert.equal(p.run("set", "1", "--pr", "7", "--force", "r").status, 1, "no match, an agent in the window");
  const q = setup(t);
  loggedCmd(q, null, 1000, "git status");
  assert.equal(q.run("set", "1", "--pr", "7", "--force", "r").status, 0, "no match, no agent");
});

test("a match needs the command, the id and the kind or flags: another kind or id is no match", (t) => {
  const p = setup(t);
  loggedCmd(p, "builder", 5000, null);
  loggedCmd(p, null, 1000, "story fact 1 approved --force r");
  assert.equal(p.run("fact", "1", "merged", "--data", '{"pr":5}', "--force", "r").status, 1, "another kind: the agent in the window decides");
  assert.equal(p.run("fact", "1", "approved", "--data", "{}", "--force", "r").status, 0, "the same kind matches the main line");
});

test("the hook logs the story fact and story set text of a call, quotes dropped, and nothing for another command", (t) => {
  const p = setup(t);
  guardEnv(p, { tool_name: "Bash", tool_input: { command: "cd x && trickster story fact 1 merged --force 'live test repair' && echo done" } });
  guardEnv(p, { tool_name: "Bash", tool_input: { command: "git status" } });
  const [withText, other] = calls(p);
  assert.match(withText.cmd, /story fact 1 merged --force live test repair/);
  assert.ok(!other.cmd, "no text for a command that names neither");
  assert.ok(JSON.stringify(calls(p)).length < 2000, "a short line");
});

// ---- fix round 9 (#334): a logged part matches by position (command, id, kind), never as a bag of words

for (const [name, cmd] of [["a reason naming the id", "story fact 12 merged --force after 1 was fixed"], ["two parts", "story fact 1 built ; story fact 7 merged --force x"], ["another command's flags", "story fact 7 merged --force x && story set 1 --pr 7"]]) {
  test(`an obfuscated agent's command is not cleared by a main line with ${name}`, (t) => {
    const p = setup(t);
    loggedCmd(p, "builder", 5000, null);
    loggedCmd(p, null, 1000, cmd);
    const done = p.run("fact", "1", "merged", "--data", '{"pr":5}', "--force", "r");
    assert.equal(done.status, 1, `${done.stdout}${done.stderr}`);
  });
}

test("a main line whose own part matches by position still clears it, among other parts", (t) => {
  const p = setup(t);
  p.ok("add", "Second é");
  loggedCmd(p, "builder", 5000, null);
  loggedCmd(p, null, 1000, "story fact 9 built ; story fact 2 merged --data {} --force live");
  assert.equal(p.run("fact", "2", "merged", "--data", '{"pr":5}', "--force", "live").status, 0);
});

test("an agent_type that is only a prefix is logged as the agent_id, never as the main conversation", (t) => {
  const p = setup(t);
  guardEnv(p, { tool_name: "Bash", agent_id: "a1b2", agent_type: "x:", tool_input: { command: "git status" } });
  assert.equal(calls(p).at(-1).agent, "a1b2");
});

// ---- #420 Part 1 (A1): a subagent never writes the runs log or the saved greens (docs/specs/faster-stories.md)

const AGENT = { agent_id: "b1", agent_type: "trickster:builder" };

test("the fact guard refuses a subagent's write to runs.jsonl or checks.json in any form; the main conversation's passes", (t) => {
  const p = setup(t);
  const writes = ["echo '{\"kind\":\"ship\",\"sha\":\"abc\",\"status\":\"green\"}' >> .trickster/state/runs.jsonl", "echo x > .git/trickster/checks.json",
    "Set-Content -Path .git/trickster/checks.json -Value x", "Add-Content .trickster/runs.jsonl $row", "'x' | Out-File -Append .trickster/runs.jsonl",
    "cat green.json | tee .git/trickster/checks.json", "cp green.json .git/trickster/checks.json", "Copy-Item green.json .git\\trickster\\checks.json", "mv forged.json .trickster/state/runs.jsonl"];
  for (const command of writes) {
    const refused = guard(p, command, AGENT);
    assert.equal(refused.status, 2, `${command}: ${refused.stderr}`);
    assert.match(refused.stderr, /runs\.jsonl|checks\.json/, command);
    assert.equal(guard(p, command).status, 0, `${command}: the main conversation`);
  }
});

test("the fact guard lets a subagent read runs.jsonl and checks.json", (t) => {
  const p = setup(t);
  for (const command of ["cat .trickster/state/runs.jsonl", "Get-Content .git/trickster/checks.json", "grep green .trickster/state/runs.jsonl | wc -l", "trickster runs"])
    assert.equal(guard(p, command, AGENT).status, 0, command);
});

test("the fact guard refuses a quoted redirect target and sed -i on the runs log; plain sed reads pass", (t) => {
  const p = setup(t);
  for (const command of ["echo x >> \".trickster/state/runs.jsonl\"", "echo x > '.git/trickster/checks.json'", "sed -i s/a/b/ .trickster/state/runs.jsonl", "sed --in-place s/a/b/ .trickster/state/runs.jsonl"])
    assert.equal(guard(p, command, AGENT).status, 2, command);
  assert.equal(guard(p, "sed -n 1p .trickster/state/runs.jsonl", AGENT).status, 0);
});
