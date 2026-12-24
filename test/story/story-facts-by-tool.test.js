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
const FAKE_GH = require("node:path").join(require("../helpers/project").ROOT, "test", "helpers", "fake-gh.js");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { CLI } = require("../helpers/story-mgmt");
const { testsLine } = require("../helpers/tests-first-line");
const { setup, hook, startAgent, stopAgent, log, guard } = require("../helpers/story-facts-setup");

// #1192: every verb that asks who called it knows the main conversation's own call, though an agent ran a shell call just before
test("the main conversation's own story call is not taken for an agent's that ran just before, whatever the verb", { timeout: 60000 }, (t) => {
  const { storyText, logCall, callerAgent } = require("../../scripts/story/call-log");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "calls é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* the next run's temp */ } });
  const calls = ["put 1 into 2", "end 3 dropped --why no", "accept 6", "tick 2.3 abc1234", "untick 2 1", "step move 2.1 --to 4",
    "step drop 2.2 --why no", "step add 2 task x", "hold 2 wait --ask", "resume 2", "look-shown 2", "retro close --report r", "orchestrate"];
  const wrong = calls.filter((call) => {
    logCall(dir, { agent: "builder", agentId: "a1" });
    logCall(dir, { cmd: storyText("trickster story " + call) });
    return callerAgent(dir, Date.now(), call.split(" ")) !== null;
  });
  assert.deepEqual(wrong, []);
  logCall(dir, { agent: "builder", agentId: "a1", cmd: storyText("trickster story end 7 dropped --why no", undefined, { agent: true }) });
  logCall(dir, { cmd: storyText("trickster story end 7 answered --why no") });
  assert.equal(callerAgent(dir, Date.now(), ["end", "7", "dropped", "--why", "no"]), "builder", "the kind is matched by position");
});

// #689: a verb missing from the list is not logged, so the main conversation's call is taken for a near agent's. Every place
// that asks stands here with its calls; a new one changes a count and fails until its verb is named (and listed)
const ASKS = { "checklist.js": [2, "tick 2.3 abc1234", "untick 2 1", "step drop 2.2 --why no"], "cli-inbox.js": [3, "idea t", "answer 1 2 yes", "log 1 t --kind note"],
  "cli-line.js": [1, "line none", "move 2 3"], "cli-moves.js": [1, "restore f.json"], "cli-status.js": [1, "track add t"],
  "cli.js": [11, "add t --step a", "set 2 --force why", "step add 2 task x", "fact 2 merged --force why"], "ends.js": [1, "put 1 into 2", "end 3 dropped --why no", "accept 6"],
  "list-notes.js": [1, "notes take n1"], "look-shown.js": [1, "look-shown 2"], "orchestrate.js": [1, "orchestrate"], "points-apply.js": [1, "points 2 --apply f.txt --yes none"],
  "refact.js": [1, "refact 2 built"], "reopen.js": [1, "reopen 2 why"], "retro.js": [2, "retro close --report r"], "spec-agree.js": [1, "spec-ready 2"],
  "track-todo.js": [1, "add --from-track t.1"], "verdict-lows.js": [1, "low 2.1 fixed"], "waits.js": [4, "hold 2 --still-true", "resume 2"], "watcher.js": [1, "watch --once"] };

test("every story verb that asks who called is logged: the main conversation is known by it, an agent's own call stays refused", { timeout: 60000 }, (t) => {
  const { storyText, logCall, callerAgent } = require("../../scripts/story/call-log");
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "asks é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* the next run's temp */ } });
  const from = path.join(__dirname, "..", "..", "scripts", "story");
  const sites = fs.readdirSync(from).filter((name) => name.endsWith(".js") && name !== "call-log.js").map((name) => [name,
    fs.readFileSync(path.join(from, name), "utf8").split("\n").filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line) && /caller(\?\.)?\(\)|ownerRefusal\(/.test(line)).length]).filter(([, n]) => n);
  assert.deepEqual(Object.fromEntries(sites), Object.fromEntries(Object.entries(ASKS).map(([name, [n]]) => [name, n])), "a new place asks: name its calls in ASKS");
  const calls = Object.values(ASKS).flatMap(([, ...own]) => own);
  const asked = (agent, call) => {
    logCall(dir, { agent: "builder", agentId: "a1" });
    logCall(dir, { ...(agent ? { agent: "tester", agentId: "a2" } : {}), cmd: storyText(`trickster story ${call}`, undefined, agent ? { agent: true } : null) });
    return callerAgent(dir, Date.now(), call.split(" "));
  };
  assert.deepEqual(calls.filter((call) => asked(false, call) !== null), [], "the main conversation");
  assert.deepEqual(calls.filter((call) => asked(true, call) === null), [], "an agent");
});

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
  const line = testsLine(p, "feature/a-1-cart"), sha = /commit=(\w+)/.exec(line)[1];
  const report = `DONE: 3 tests, all failing for the missing cart total.\n${line}`;
  assert.equal(stopAgent(p, "test-writer", report).status, 0);
  const written = p.facts().filter((one) => one.kind === "tests-written");
  assert.equal(written.length, 1, "one tests-written fact");
  assert.deepEqual([written[0].via, written[0].data.branch, written[0].data.commit, Number(written[0].data.failing)], ["hook", "feature/a-1-cart", sha, 3]);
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
  assert.equal(stopAgent(p, "test-writer", `DONE: 3 tests.\nfact: constructor\n${testsLine(p, "feature/a-1-cart")}`).status, 0);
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
  const message = `DONE: x\nNot run: none\n${Array.from({ length: 10 }, (_, at) => `fact: built branch=feature/x commit=abc123${at}`).join("\n")}`;
  const done = hook(p, { hook_event_name: "PreToolUse", tool_name: "SubagentHandback", agent_id: "tw-1", agent_type: "trickster:test-writer", tool_input: { message } });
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
