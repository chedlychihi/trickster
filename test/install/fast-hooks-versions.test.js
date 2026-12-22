// Journey fast-hooks-versions (#825, docs/specs/fast-hooks.md, value 8): the new stub over an older pinned copy (no
// run.js) starts each hook as before and joins the answers; a status hook the copy lacks is skipped, a safety hook refuses.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project } = require("../helpers/project");
const { fire, said, withCopy, logged } = require("../helpers/fast-hooks");

const older = (t, remove = []) => withCopy(project(t), { change: (copy) => { for (const name of ["run", ...remove]) fs.rmSync(path.join(copy, "scripts", "hooks", `${name}.js`), { force: true }); } });
const shell = (command) => ({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } });
const BEFORE = ["fact-guard", "shell-gates"];

test("an older copy's refusals and contexts arrive joined", { timeout: 120000 }, (t) => {
  const p = older(t);
  const both = fire(p.main, BEFORE, shell('python -c "print(1)" ; echo switch-chat'));
  assert.equal(both.status, 2, both.stderr);
  assert.match(both.stderr, /switch-chat is run by Claude Code[\s\S]*[Pp]ython/);
  const mixed = fire(p.main, BEFORE, shell("git reset --hard origin/main # switch-chat"));
  assert.equal(mixed.status, 2, mixed.stderr);
  assert.match(mixed.stderr, /switch-chat is run by Claude Code[\s\S]*git merge origin/);
  const plain = fire(p.main, BEFORE, shell("git reset --hard origin/main"));
  assert.equal(plain.status, 0, plain.stderr);
  assert.match(said(plain).context, /git merge origin/);
});

test("a status hook the older copy lacks is skipped and the next one runs", { timeout: 120000 }, (t) => {
  const p = older(t, ["known-errors"]);
  const file = path.join(p.main, ".trickster", "agents-active.json");
  fs.writeFileSync(file, JSON.stringify([{ role: "explore-cheap", job: "look", since: new Date().toISOString(), agentId: "agent-1", session_id: "s1" }]));
  const run = fire(p.main, ["known-errors", "agents-status"], { hook_event_name: "PostToolUseFailure", tool_name: "Bash", tool_input: { command: "git push" }, error: "exit 1", agent_id: "agent-1", agent_type: "explore-cheap" });
  assert.equal(run.status, 0, run.stderr);
  assert.match(fs.readFileSync(file, "utf8"), /"doing"/);
});

test("a safety hook the older copy lacks refuses a commit and passes another call with a line", { timeout: 120000 }, (t) => {
  const p = older(t, ["shell-gates"]);
  const commit = fire(p.main, BEFORE, shell("git commit -m x"));
  assert.equal(commit.status, 2, commit.stderr);
  assert.match(commit.stderr, /shell-gates/);
  fs.rmSync(path.join(p.main, ".trickster", "hook-calls.jsonl"), { force: true });
  const plain = fire(p.main, BEFORE, shell("ls -la"));
  assert.equal(plain.status, 0, plain.stderr);
  assert.match(plain.stderr, /shell-gates/);
  assert.match(logged(p.main), /"cwd"/, "fact-guard ran"); // the log keeps a plain call, never its text
});
