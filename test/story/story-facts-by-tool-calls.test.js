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
const { CLI } = require("../helpers/story-mgmt");
const { setup, hook, log, guard, guardEnv, calls, logged, loggedCmd } = require("../helpers/story-facts-setup");


// ---- fix round 8 (#334): the log also holds each call's story fact / story set text; the CLI trusts the latest call in the window whose text matches its own arguments


test("the CLI allows a command whose own logged call is the main conversation's, even with an agent's call 2 s earlier", { timeout: 120000 }, (t) => {
  const p = setup(t);
  loggedCmd(p, "builder", 4000, null);
  loggedCmd(p, null, 1000, "story fact 1 merged --data {} --force live test repair");
  const done = p.run("fact", "1", "merged", "--data", '{"pr":5}', "--force", "live test repair");
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  assert.equal(p.facts().filter((one) => one.via === "forced" && one.kind === "merged").length, 1);
});

test("the CLI refuses a command whose own logged call is an agent's, even with a later main-conversation call", { timeout: 120000 }, (t) => {
  const p = setup(t);
  loggedCmd(p, "builder", 5000, "story fact 1 merged --force r");
  loggedCmd(p, null, 1000, "git status");
  const before = p.bytes();
  const done = p.run("fact", "1", "merged", "--data", '{"pr":5}', "--force", "r");
  assert.equal(done.status, 1, `${done.stdout}${done.stderr}`);
  assert.match(done.stderr, /builder|agent/i);
  assert.deepEqual(p.bytes(), before);
});

test("no logged call matches: an agent call in the window refuses, none allows", { timeout: 120000 }, (t) => {
  const p = setup(t);
  loggedCmd(p, "builder", 5000, null);
  loggedCmd(p, null, 1000, "story fact 9 merged --force r");
  assert.equal(p.run("set", "1", "--pr", "7", "--force", "r").status, 1, "no match, an agent in the window");
  const q = setup(t);
  loggedCmd(q, null, 1000, "git status");
  assert.equal(q.run("set", "1", "--pr", "7", "--force", "r").status, 0, "no match, no agent");
});

test("a match needs the command, the id and the kind or flags: another kind or id is no match", { timeout: 120000 }, (t) => {
  const p = setup(t);
  loggedCmd(p, "builder", 5000, null);
  loggedCmd(p, null, 1000, "story fact 1 approved --force r");
  assert.equal(p.run("fact", "1", "merged", "--data", '{"pr":5}', "--force", "r").status, 1, "another kind: the agent in the window decides");
  assert.equal(p.run("fact", "1", "approved", "--data", "{}", "--force", "r").status, 0, "the same kind matches the main line");
});

test("the hook logs the story fact and story set text of a call, quotes dropped, and nothing for another command", { timeout: 120000 }, (t) => {
  const p = setup(t);
  guardEnv(p, { tool_name: "Bash", tool_input: { command: "cd x && trickster story fact 1 merged --force 'live test repair' && echo done" } });
  guardEnv(p, { tool_name: "Bash", tool_input: { command: "git status" } });
  const [withText, other] = calls(p);
  assert.equal(withText.cmd.length, 1);
  assert.match(withText.cmd[0], /^story fact 1 merged --force live test repair/);
  assert.ok(!other.cmd, "no text for a command that names neither");
  assert.ok(JSON.stringify(calls(p)).length < 2000, "a short line");
});

// ---- fix round 9 (#334): a logged part matches by position (command, id, kind), never as a bag of words

for (const [name, cmd] of [["a reason naming the id", "story fact 12 merged --force after 1 was fixed"], ["two parts", "story fact 1 built ; story fact 7 merged --force x"], ["another command's flags", "story fact 7 merged --force x && story set 1 --pr 7"]]) {
  test(`an obfuscated agent's command is not cleared by a main line with ${name}`, { timeout: 120000 }, (t) => {
    const p = setup(t);
    loggedCmd(p, "builder", 5000, null);
    loggedCmd(p, null, 1000, cmd);
    const done = p.run("fact", "1", "merged", "--data", '{"pr":5}', "--force", "r");
    assert.equal(done.status, 1, `${done.stdout}${done.stderr}`);
  });
}

test("a main line whose own part matches by position still clears it, among other parts", { timeout: 120000 }, (t) => {
  const p = setup(t);
  p.ok("add", "Second é");
  loggedCmd(p, "builder", 5000, null);
  loggedCmd(p, null, 1000, "story fact 9 built ; story fact 2 merged --data {} --force live");
  assert.equal(p.run("fact", "2", "merged", "--data", '{"pr":5}', "--force", "live").status, 0);
});

test("an agent_type that is only a prefix is logged as the agent_id, never as the main conversation", { timeout: 120000 }, (t) => {
  const p = setup(t);
  guardEnv(p, { tool_name: "Bash", agent_id: "a1b2", agent_type: "x:", tool_input: { command: "git status" } });
  assert.equal(calls(p).at(-1).agent, "a1b2");
});

// ---- #420 Part 1 (A1): a subagent never writes the runs log or the saved greens (docs/specs/faster-stories.md)

const AGENT = { agent_id: "b1", agent_type: "trickster:builder" };

test("the fact guard refuses a subagent's write to runs.jsonl or checks.json in any form; the main conversation's passes", { timeout: 120000 }, (t) => {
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

test("the fact guard lets a subagent read runs.jsonl and checks.json", { timeout: 120000 }, (t) => {
  const p = setup(t);
  for (const command of ["cat .trickster/state/runs.jsonl", "Get-Content .git/trickster/checks.json", "grep green .trickster/state/runs.jsonl | wc -l", "trickster runs"])
    assert.equal(guard(p, command, AGENT).status, 0, command);
});

test("the fact guard refuses a quoted redirect target and sed -i on the runs log; plain sed reads pass", { timeout: 120000 }, (t) => {
  const p = setup(t);
  for (const command of ["echo x >> \".trickster/state/runs.jsonl\"", "echo x > '.git/trickster/checks.json'", "sed -i s/a/b/ .trickster/state/runs.jsonl", "sed --in-place s/a/b/ .trickster/state/runs.jsonl"])
    assert.equal(guard(p, command, AGENT).status, 2, command);
  assert.equal(guard(p, "sed -n 1p .trickster/state/runs.jsonl", AGENT).status, 0);
});
