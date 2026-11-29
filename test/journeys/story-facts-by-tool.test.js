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
const { ROOT } = require("../helpers/project");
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
const stopAgent = (p, role, report) => hook(p, { hook_event_name: "SubagentStop", agent_type: `trickster:${role}`, agent_id: `${role}-1`, last_assistant_message: report });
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
  startAgent(p, "card-reviewer");
  stopAgent(p, "card-reviewer", "Reviewed the diff against the card; all findings fixed.\nverdict: APPROVED sha=abc1234");
  const approved = p.facts().filter((one) => one.kind === "approved");
  assert.equal(approved.length, 1);
  assert.equal(approved[0].via, "hook");
  const report = log(p).find((entry) => entry.type === "report");
  assert.ok(report, JSON.stringify(log(p)));
  assert.deepEqual([report.role, report.verdict, report.sha], ["card-reviewer", "APPROVED", "abc1234"]);
});
