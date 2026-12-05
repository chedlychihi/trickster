// The shell-traps hook (scripts/hooks/shell-traps.js): a Bash / PowerShell command that sleeps in the foreground, or runs
// a multi-line `node -e` or a heredoc fed to an interpreter, is refused with the trap's fix text; the same words as data
// (a commit message, a grep, a heredoc body, a heredoc into git or cat) pass. CRLF line ends read the same.
// Story #295: a command auto mode sends to the user (git reset --hard origin/<b>, a scratch merge, a CPU affinity set by
// hand) is not refused: the hook prints its prompt-free alternative as context and exits 0.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { trapFor } = require("../../scripts/hooks/shell-traps");

const HOOK = path.join(__dirname, "..", "..", "scripts", "hooks", "shell-traps.js");
const kind = (command, options) => trapFor(command, options)?.trap || null;

test("a foreground sleep is refused in every form; a background one passes", () => {
  for (const command of [
    "sleep 5", "sleep 0.5 && echo x", "cd x; sleep 2", "until curl -s x; do sleep 2; done", "Start-Sleep -Seconds 3", "start-sleep 3",
    "echo a | sleep 1", "FOO=1 sleep 2", "/usr/bin/sleep 3", "if true; then sleep 1; fi",
  ]) assert.equal(kind(command), "sleep", command);
  assert.equal(kind("until curl -s x; do sleep 2; done", { background: true }), null);
  assert.equal(kind("sleep 5", { background: true }), null);
});

test("text that only mentions sleep passes", () => {
  for (const command of [
    "grep -rn sleep src", "echo \"sleep 5\"", "git commit -m \"Never sleep 5 in a hook\"", "ls scripts/sleep-tools", "node scripts/sleeper.js",
    "node -e \"setTimeout(f, 5)\"", "git commit -F - <<'EOF'\nsleep 5\nEOF", "git commit -m @'\nsleep 5\n'@",
  ]) assert.equal(kind(command), null, command);
});

test("a multi-line node -e / -p is refused; a one-line one passes", () => {
  for (const command of [
    "node -e \"const a = 1;\nconsole.log(a)\"", "node -e 'a\nb'", "cd x && node --eval \"a\nb\"", "node -p \"1+\n2\"",
    "node -e @'\nconsole.log(1)\n'@", "node.exe -e \"a\nb\"", "FOO=1 node -e \"a\nb\"", "node -r x -e \"a\nb\"",
  ]) assert.equal(kind(command), "inline", command);
  for (const command of [
    "node -e \"console.log(1)\"", "node -e 'require(\"fs\").readdirSync(\".\")'", "node -p \"1+2\"", "node scripts/x.js --flag",
    "git commit -m \"line one\nnode -e 'a\nb'\"", "echo node -e a",
  ]) assert.equal(kind(command), null, command);
});

test("a heredoc or here-string fed to an interpreter is refused; into git, cat or gh it passes", () => {
  for (const command of [
    "node - <<'EOF'\nconsole.log(1)\nEOF", "node <<EOF\nconsole.log(1)\nEOF", "bash <<'EOF'\nls\nEOF", "sh -s <<EOF\nls\nEOF",
    "cat <<'EOF' | node -\nconsole.log(1)\nEOF", "cat <<EOF | bash\nls\nEOF", "@'\nconsole.log(1)\n'@ | node -", "@\"\nx\n\"@ | node -",
    "cd x && node - <<'EOF'\n1\nEOF",
  ]) assert.equal(kind(command), "inline", command);
  for (const command of [
    "git commit -F - <<'EOF'\nmessage\nEOF", "gh pr create --body \"$(cat <<'EOF'\nbody\nEOF\n)\"", "cat <<'EOF' > notes.txt\nhello\nEOF",
    "node scripts/add.js --title \"$(cat <<'EOF'\ntitle\nEOF\n)\"", "git commit -m @'\nnode - <<EOF\n'@",
    "git commit -F - <<'EOF'\nnode -e \"a\nb\"\nEOF",
  ]) assert.equal(kind(command), null, command);
});

test("CRLF line ends read the same as LF", () => {
  assert.equal(kind("node - <<'EOF'\r\nconsole.log(1)\r\nEOF\r\n"), "inline");
  assert.equal(kind("node -e \"a\r\nb\""), "inline");
  assert.equal(kind("git commit -F - <<'EOF'\r\nsleep 5\r\nEOF\r\n"), null);
  assert.equal(kind("cd x\r\nsleep 2\r\n"), "sleep");
});

test("an empty or unreadable command passes", () => {
  for (const command of ["", null, undefined, "ls", "node scripts/x.js"]) assert.equal(kind(command), null, String(command));
});

test("the message names the trap and its fix", () => {
  assert.match(trapFor("sleep 5").message, /run_in_background/);
  assert.match(trapFor("sleep 5").message, /Monitor/);
  assert.match(trapFor("node -e \"a\nb\"").message, /Write/);
  assert.match(trapFor("node -e \"a\nb\"").message, /\.js file/);
});

test("the hook refuses with exit 2 on stderr, reads run_in_background, and fails open on bad input", () => {
  const run = (tool_input, tool_name = "Bash") => spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ tool_name, tool_input }), encoding: "utf8" });
  for (const tool of ["Bash", "PowerShell"]) {
    const refused = run({ command: "sleep 5" }, tool);
    assert.equal(refused.status, 2);
    assert.match(refused.stderr, /run_in_background/);
  }
  assert.equal(run({ command: "sleep 5", run_in_background: true }).status, 0);
  assert.equal(run({ command: "node -e \"a\nb\"" }).status, 2);
  assert.equal(run({ command: "ls" }).status, 0);
  assert.equal(spawnSync(process.execPath, [HOOK], { input: "not json", encoding: "utf8" }).status, 0);
});

// ---------- commands that prompt (story #295)

const PROMPTING = {
  "reset-hard": ["git reset --hard origin/main", "git reset --hard origin/feature/a-1-x", "git fetch origin && git reset --hard origin/main", "git.exe reset --hard origin/main"],
  "scratch-merge": ["git merge --no-commit --no-ff origin/feature/x", "cd ../scratch && git merge --no-commit origin/fix/y"],
  "cpu-affinity": [
    "$p = Start-Process node -PassThru -NoNewWindow; $p.ProcessorAffinity = [IntPtr]0xFFFFC", "(Get-Process -Id 42).ProcessorAffinity = 0xFFFFC",
    "cmd /c start /affinity FFFFC node bin/x.js", "start /affinity 0x3 node bin/x.js",
  ],
};

test("a command auto mode sends to the user is named by its trap", () => {
  for (const [trap, commands] of Object.entries(PROMPTING)) for (const command of commands) assert.equal(kind(command), trap, command);
});

test("the prompt-free alternatives, plain commands and mentions get no trap", () => {
  for (const command of [
    "git merge origin/main", "git merge --ff-only origin/feature/x", "git merge --abort", "git reset --soft HEAD~1", "git reset HEAD notes.txt",
    "git commit -m \"never git reset --hard origin/main\"", "grep -rn ProcessorAffinity scripts", "(Get-Process -Id $PID).ProcessorAffinity",
    "git commit -m \"start /affinity 3\"", "git status",
    "echo \"$p.ProcessorAffinity = 3\"", "Write-Output '.ProcessorAffinity = 1'", "echo \".ProcessorAffinity=3\"",
  ]) assert.equal(kind(command), null, command);
});

test("a blocking trap later in the same text wins over a prompting one", () => {
  assert.equal(kind("git reset --hard origin/main; sleep 5"), "sleep");
  assert.equal(kind("git -C ../work reset --hard origin/main"), "reset-hard");
});

test("each prompting trap's message names its prompt-free alternative", () => {
  assert.match((trapFor("git reset --hard origin/main")?.message ?? ""), /git merge origin\//);
  assert.match((trapFor("git merge --no-commit origin/feature/x")?.message ?? ""), /PR branch/);
  const affinity = trapFor("start /affinity 3 node x.js")?.message ?? "";
  assert.match(affinity, /CPU-cap starter/);
  assert.match(affinity, /\byet\b/, "no starter ships yet: the message says so");
});

test("the hook prints the alternative as PreToolUse context and never blocks; a plain command prints nothing", () => {
  const run = (command, tool_name) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name, tool_input: { command } }), encoding: "utf8", timeout: 30000 });
  for (const tool of ["Bash", "PowerShell"]) {
    for (const [trap, commands] of Object.entries(PROMPTING)) {
      const ran = run(commands[0], tool);
      assert.equal(ran.status, 0, `${tool} ${trap}: never blocks`);
      assert.equal(ran.stderr, "", `${tool} ${trap}: nothing on stderr`);
      const output = JSON.parse(ran.stdout || "{}").hookSpecificOutput || {};
      assert.equal(output.hookEventName, "PreToolUse", `${tool} ${trap}`);
      assert.equal(output.additionalContext, trapFor(commands[0])?.message, `${tool} ${trap}: the trap's alternative`);
    }
    const plain = run("git merge origin/main", tool);
    assert.equal(plain.status, 0);
    assert.equal(plain.stdout, "");
  }
});

// ---------- #656 (docs/specs/ci-route.md value 8): a command that sets the runner flag outside a runner

const outsideRunner = () => { const env = { ...process.env }; for (const key of ["GITHUB_ACTIONS", "CI"]) delete env[key]; return env; };
const runHook = (command, tool_name = "Bash") => spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ tool_name, tool_input: { command } }), encoding: "utf8", timeout: 30000, env: outsideRunner() });

test("a command that sets GITHUB_ACTIONS is refused with exit 2, naming the variable, in Bash and PowerShell", () => {
  for (const [tool, command] of [
    ["Bash", "GITHUB_ACTIONS=true node bin/trickster.js check"], ["Bash", "export GITHUB_ACTIONS=true && trickster check"],
    ["Bash", "env GITHUB_ACTIONS=1 trickster check"], ["Bash", "cd x; GITHUB_ACTIONS=true CI=true RUNNER_OS=Windows trickster check"],
    ["PowerShell", "$env:GITHUB_ACTIONS = \"true\"; trickster check"], ["PowerShell", "$env:GITHUB_ACTIONS='true'; trickster check"],
    ["PowerShell", "Set-Item Env:GITHUB_ACTIONS true"], ["PowerShell", "cmd /c \"set GITHUB_ACTIONS=true && trickster check\""],
  ]) {
    const ran = runHook(command, tool);
    assert.equal(ran.status, 2, `${tool}: ${command}`);
    assert.match(ran.stderr, /GITHUB_ACTIONS/, command);
  }
});

test("text that only mentions GITHUB_ACTIONS passes", () => {
  for (const command of [
    "grep -rn GITHUB_ACTIONS scripts", "echo \"GITHUB_ACTIONS=true\"", "git commit -m \"never set GITHUB_ACTIONS=true by hand\"",
    "echo $GITHUB_ACTIONS", "printenv GITHUB_ACTIONS", "git commit -F - <<'EOF'\nGITHUB_ACTIONS=true\nEOF",
  ]) assert.equal(runHook(command).status, 0, command);
});

test("runner assignments ignore case and recognise environment setters", async (t) => {
  for (const command of [
    "github_actions=true trickster check", "export github_actions=true", 'cmd /c "set github_actions=true"',
    "env -u FOO GITHUB_ACTIONS=true trickster check", "env -C . github_actions=true trickster check",
    "declare -x GITHUB_ACTIONS=true", "typeset -x github_actions=true", "eval GITHUB_ACTIONS=true trickster check",
    "setx GITHUB_ACTIONS true", "setx github_actions true /M",
    "New-Item Env:GITHUB_ACTIONS -Value true", "Set-Content Env:github_actions true",
    "Set-Item -Path Env:\\github_actions -Value true", "$env:github_actions = 'true'",
    "[Environment]::SetEnvironmentVariable('GITHUB_ACTIONS','true')",
    "[System.Environment]::SetEnvironmentVariable( 'github_actions', 'true', 'User' )",
  ]) await t.test(command, () => {
    const ran = runHook(command);
    assert.equal(ran.status, 2, command);
    assert.match(ran.stderr, /GITHUB_ACTIONS/);
  });
});

test("runner assignments inside shell command bodies are refused recursively", async (t) => {
  for (const command of [
    "bash -c 'GITHUB_ACTIONS=true trickster check'", "sh -c 'export github_actions=true'",
    'powershell -Command "$env:GITHUB_ACTIONS=\'true\'; trickster check"',
    'powershell -c "$env:github_actions=\'true\'"', 'pwsh -c "Set-Content Env:GITHUB_ACTIONS true"',
    `bash -c 'sh -c "export github_actions=true"'`,
    `pwsh -NoProfile -Command "[Environment]::SetEnvironmentVariable('GITHUB_ACTIONS','true')"`,
  ]) await t.test(command, () => assert.equal(runHook(command).status, 2, command));
});

test("mentions and assignments to other variables still pass inside shell bodies", () => {
  for (const command of [
    "rg -n github_actions scripts", "echo '[Environment]::SetEnvironmentVariable(\"GITHUB_ACTIONS\",\"true\")'",
    "git commit -m 'New-Item Env:GITHUB_ACTIONS -Value true'", "bash -c 'echo GITHUB_ACTIONS=true'",
    'pwsh -c "Write-Output GITHUB_ACTIONS"', "env -u FOO printf GITHUB_ACTIONS=true",
    "declare -x OTHER=GITHUB_ACTIONS", "Set-Content Env:OTHER GITHUB_ACTIONS",
    "[Environment]::SetEnvironmentVariable('OTHER','GITHUB_ACTIONS')",
  ]) assert.equal(runHook(command).status, 0, command);
});
