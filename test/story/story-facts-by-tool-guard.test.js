// #313 part 3, facts by tools (docs/specs/self-maintaining-stories.md Flow 6, Spec values "Agent fact lines"; Test plan
// "Part 3, journey facts"): a fact comes from a tool or a hook, never typed by hand. `story fact` by hand is refused
// naming the tool; the main conversation's `--force "<reason>"` writes it with `via: forced`, a subagent's is refused;
// the agent-stop hook writes the agent facts from the fact lines ending the agent's report; check and retro list every
// forced fact. The codex collect case (item 4) is in test/codex/phase7-codex.test.js.
// Choices of this test (not fixed by the spec): the refusal names the tool in its stderr (merge, ship or hook); `via`
// is a top-level field of the fact line; a malformed fact line writes a `finding` log entry on the story; the retro's
// gathered.json carries the forced fact's reason somewhere.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig } = require("../helpers/project");
const { storyProject, CLI } = require("../helpers/story-mgmt");
const { setup, hook, log, guard, guardEnv, CALLS, calls, logged } = require("../helpers/story-facts-setup");

// ---- fix round 5 (#334): the env layer (round 6 drops the hook's rewrite: see the call log below). The CLI refuses
// a forced fact, look-ok and set --force when TRICKSTER_AGENT is set; every forced fact stores its agent; story check lists one made by an agent.

const rewritten = (done) => (done.stdout.trim() ? JSON.parse(done.stdout).hookSpecificOutput : null);

test("a refused subagent command is refused, not rewritten", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const done = guardEnv(p, { tool_name: "Bash", agent_id: "a1", agent_type: "builder", tool_input: { command: "trickster story fact 1 merged --force r" } });
  assert.equal(done.status, 2);
  assert.equal(done.stdout.trim(), "");
});

test("the CLI refuses a subagent's story set --force, writing nothing", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const before = p.bytes();
  const done = p.as("builder", "set", "1", "--pr", "7", "--force", "I know better");
  assert.equal(done.status, 1, `${done.stdout}${done.stderr}`);
  assert.match(done.stderr, /--force|subagent|agent/i);
  assert.deepEqual(p.bytes(), before);
  assert.equal(p.run("set", "1", "--pr", "7", "--force", "owner").status, 0, "the main conversation still can");
});

test("the CLI refuses a subagent's story fact --force of an extension kind too, and its look-ok", { timeout: 120000 }, (t) => {
  const p = storyProject(t, { extensions: [{ kind: "fact", name: "deployed" }] });
  p.ok("add", "Cart é");
  const before = p.facts().length;
  const agent = (...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: "builder" } });
  assert.equal(agent("fact", "1", "deployed", "--force", "r").status, 1);
  assert.equal(agent("fact", "1", "look-ok", "--by", "you").status, 1);
  assert.equal(p.facts().length, before);
});

test("every forced fact stores its agent: none for the main conversation, from story fact --force and story set --force", { timeout: 120000 }, (t) => {
  const p = setup(t);
  p.ok("fact", "1", "approved", "--data", "{}", "--force", "repair é");
  p.ok("set", "1", "--pr", "7", "--force", "repair too");
  const forced = p.facts().filter((one) => one.via === "forced");
  assert.equal(forced.length, 2);
  for (const one of forced) assert.ok("agent" in one && one.agent === null, JSON.stringify(one));
});

test("story check lists a forced fact made by an agent as a break of invariant 6, naming the agent", { timeout: 120000 }, (t) => {
  const p = setup(t);
  fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: "1", kind: "approved", by: "builder", via: "forced", agent: "builder", data: { reason: "I forced it" } })}\n`);
  const done = p.run("check");
  assert.equal(done.status, 1, done.stdout + done.stderr);
  assert.match(done.stdout, /\[6\] [^\n]*\(#1\).*builder/);
});

test("the text guard still refuses an echo that runs a command in parentheses, a lone CR, story set --force and escape characters", { timeout: 120000 }, (t) => {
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


test("the hook logs every Bash and PowerShell call with its agent (null for the main conversation) and rewrites nothing", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const agent = guardEnv(p, { tool_name: "Bash", agent_id: "a1b2c3", agent_type: "trickster:builder", tool_input: { command: "git status" } });
  const ps = guardEnv(p, { tool_name: "PowerShell", agent_id: "a1b2c3", tool_input: { command: "Get-Date" } });
  const main = guardEnv(p, { tool_name: "Bash", tool_input: { command: "git status" } });
  for (const done of [agent, ps, main]) { assert.equal(done.status, 0, done.stderr); assert.equal(done.stdout.trim(), "", "no updatedInput"); }
  assert.deepEqual(calls(p).map((one) => one.agent), ["builder", "a1b2c3", null]);
  assert.ok(calls(p).every((one) => Number.isFinite(Date.parse(one.at)) && one.cwd), JSON.stringify(calls(p)));
});

test("the call log keeps the last 200 lines; a project without trickster, or an unwritable state folder, is never an error", { timeout: 120000 }, (t) => {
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

test("the CLI refuses a forced fact, look-ok and set --force when the latest logged call is an agent's; writes nothing", { timeout: 120000 }, (t) => {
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

test("the CLI allows them with no call logged, when the agent's call is older than the 30 s window, and ignores a call logged after it started", { timeout: 120000 }, (t) => {
  const p = setup(t);
  assert.equal(p.run("fact", "1", "approved", "--data", "{}", "--force", "no log").status, 0, "no log: a terminal run");
  logged(p, "builder", 120000);
  logged(p, null, 2000);
  assert.equal(p.run("set", "1", "--pr", "7", "--force", "old agent call").status, 0, "an agent's call two minutes ago is no caller");
  fs.appendFileSync(CALLS(p), `${JSON.stringify({ at: new Date(Date.now() + 3600000).toISOString(), agent: "builder", cwd: p.main })}\n`);
  assert.equal(p.run("fact", "1", "look-ok", "--by", "you").status, 0, "a call logged after the CLI started is not its caller");
});

test("the CLI refuses when any agent call is in the 30 s before its start, even with the main conversation's call logged after it", { timeout: 120000 }, (t) => {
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

test("a Monitor command is checked and logged like a Bash one: the command field, or any string field when it is not named command", { timeout: 120000 }, (t) => {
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

test("a refused command is refused before any log step, and an agent's command naming the call log is refused", { timeout: 120000 }, (t) => {
  const p = setup(t);
  assert.equal(guardEnv(p, { tool_name: "Bash", tool_input: { command: "git status" } }).status, 0);
  const before = calls(p).length;
  assert.equal(guardEnv(p, { tool_name: "Bash", agent_id: "a1", agent_type: "builder", tool_input: { command: "trickster story fact 1 merged --force r" } }).status, 2);
  assert.equal(calls(p).length, before, "a refusal writes no log line");
  const forge = guardEnv(p, { tool_name: "Bash", agent_id: "a1", agent_type: "builder", tool_input: { command: "echo '{\"agent\":null}' >> .trickster/hook-calls.jsonl" } });
  assert.equal(forge.status, 2);
  assert.match(forge.stderr, /call log/i);
});
