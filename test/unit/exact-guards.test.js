// #1366 (docs/specs/exact-guards.md): the setup guard and the sleep guard judge what a command does, not words inside its text.
// Every row of the spec's two tables goes as text, as a subagent's call, through the real entries runGates (shell-gates.js)
// and main (fact-guard.js). Nothing here runs a command.
const { test, after } = require("node:test");
const assert = require("node:assert/strict");
const { project } = require("../helpers/project");
const { runGates, GATES } = require("../../scripts/hooks/shell-gates");
const { main: factGuard } = require("../../scripts/hooks/fact-guard");

delete process.env.CLAUDE_PROJECT_DIR; // the sample project below is the working folder of every call
const { main: cwd } = project({ after });

/** what each entry says of one call: its exit code and its text */
function judge(command, tool = "Bash", toolInput = { command }) {
  const input = { hook_event_name: "PreToolUse", tool_name: tool, tool_input: toolInput, cwd, agent_id: "builder-1", agent_type: "trickster:builder" };
  let shellText = "", factText = "";
  const shell = runGates(input, GATES, { err: (text) => { shellText += text; }, out: () => {} });
  const write = process.stderr.write;
  process.stderr.write = (text) => { factText += text; return true; };
  let fact;
  try { fact = factGuard(JSON.stringify(input)); } finally { process.stderr.write = write; }
  return { shell, fact, shellText, factText };
}

const note = (body, start = "cat > n.md <<'EOF'") => `${start}\n${body}\nEOF`;

const MUST_PASS = [
  "node m.js C:/x/trickster C:/y",
  "node edit.js docs/trickster/setup-flow.md docs/x.md",
  note("trickster setup"),
  note("start trickster with `trickster dashboard`", "cat >> n.md <<'EOF'"),
  note('const file = "approvals.json";', "cat > t.test.js <<'EOF'"),
  'grep -rn "trickster set " docs',
  "grep -n switch-chat hooks/hooks.json",
  "cat scripts/hooks/switch-chat.js",
  "start=$(date); echo trickster",
  "git status # then; sleep 5",
];

for (const command of MUST_PASS) {
  test(`passes both guards: ${JSON.stringify(command)}`, { timeout: 120000 }, () => {
    const said = judge(command);
    assert.deepEqual([said.shell, said.fact], [0, 0], `${said.shellText}${said.factText}`);
  });
}

// The safety net: every row below is refused on main before the change too, so these are green from the start and stay so.
const MUST_STAY_REFUSED = [
  // the launcher
  "trickster setup", "npx -y trickster@latest setup", "npm exec trickster -- setup", "node .trickster/pkg/v/bin/trickster.js setup",
  "node --require x bin/trickster.js setup", "timeout 60 trickster setup", 'bash -c "trickster setup"',
  "node inspect bin/trickster.js setup", 'node "bin/trickster.js" "$v"',
  "node $NODE_FLAGS bin/trickster.js setup", "node $TRICKSTER setup", "node `npm root -g`/trickster/bin/trickster.js setup", "node bin/trickster.mjs setup",
  'node $NODE_FLAGS bin/trickster.js "$v"',
  "node /usr/lib/node_modules/npm/bin/npx-cli.js trickster setup", 'node /usr/lib/node_modules/npm/bin/npx-cli.js trickster "$v"',
  // owner verbs
  "trickster audit --stories", 'trickster "$v"', "trickster set x y", "trickster switch nightRun on", "trickster switch $n on",
  // unlisted programs
  "git commit -n", "git push --no-verify", "git stash", "gh pr merge 1", 'git commit -m "x" -n', `${note("words")}\ngit commit -n -F m`,
  note("git push --no-verify", "bash <<'EOF'"), note("git push --no-verify", "cat <<'EOF' | sh"),
  // substitution
  note("$(git push --no-verify)", "cat <<EOF"), 'git commit -m "$(git push --no-verify)"', 'echo "$(rm .trickster/state/x)"',
  note("trickster setup", "tee >(sh) <<'EOF'"), "echo 'trickster set a b' > >(sh)",
  "echo .git/trickster/approvals.json | xargs tee", "echo .trickster/dashboard-key | xargs cat",
  note("1e trickster set a b", "sed -f - x <<'EOF'"),
  // a written file that is then run
  `${note("trickster setup", "cat > ./ls <<'EOF'")}\n./ls`,
  `${note("trickster setup", "cat > .husky/pre-commit <<'EOF'")}\ngit commit -m x`,
  // grep and rg
  "grep -e x .trickster/dashboard-key", "grep .trickster/dashboard-key -e .",
  'grep "$(echo x > .git/trickster/approvals.json)" f', 'grep "$(cat .trickster/dashboard-key)" f',
  "rg -uu -g dashboard-key . .trickster",
  note("trickster story done 1", "cat a > b # <<'EOF'"),
  // targets and operands
  "echo x > .git/trickster/approvals.json", "cat .trickster/dashboard-key", "cat .trickster/state/hook-calls.jsonl",
  // chat hooks
  "echo x | node scripts/hooks/switch-chat.js", "cat scripts/hooks/switch-chat.js > a.js; node a.js",
  'echo "$(echo x | node scripts/hooks/switch-chat.js)"', "cat <(node scripts/hooks/switch-chat.js)", "cat $(node scripts/hooks/switch-chat.js)",
  // sleep
  "sleep 5", "until [ -f x ]; do sleep 5; done", ["Start-Sleep 5", "PowerShell"],
  // words that run
  "printf -v 'a[$(sh -c \"trickster setup\")]' x", "git -c alias.x='!git push --no-verify' x",
];

for (const row of MUST_STAY_REFUSED) {
  const [command, tool] = [row].flat();
  test(`stays refused: ${JSON.stringify(command)}`, { timeout: 120000 }, () => {
    const said = judge(command, tool);
    assert.ok(said.shell === 2 || said.fact === 2, `both passed: ${said.shell} ${said.fact}`);
  });
}

test("a trust file refusal sends the agent to the Edit tool, and that edit passes", { timeout: 120000 }, () => {
  const refused = judge("node -e \"require('fs').writeFileSync('approvals.json', '')\"");
  assert.equal(refused.fact, 2, refused.factText);
  assert.ok(refused.factText.includes("To edit a file that only names it, use the Edit tool."), refused.factText);
  const edit = judge("", "Edit", { file_path: "test.js" });
  assert.equal(edit.fact, 0, edit.factText);
});

test("the sleep refusal says to call the Monitor tool", { timeout: 120000 }, () => {
  const said = judge("sleep 5");
  assert.equal(said.shell, 2);
  assert.ok(said.shellText.includes("call the Monitor tool"), said.shellText);
});
