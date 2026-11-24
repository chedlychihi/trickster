// The no-python hook (scripts/hooks/no-python.js): a Bash / PowerShell command that runs python is refused, text that only
// mentions it passes. CRLF line ends read the same.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { runsPython } = require("../../scripts/hooks/no-python");

const HOOK = path.join(__dirname, "..", "..", "scripts", "hooks", "no-python.js");

test("python, python3 and py are refused in every form", () => {
  for (const command of [
    "python", "python -", "python3 -", "python -c \"print(1)\"", "python3 script.py", "py -3 tool.py", "python.exe x.py",
    "cd x && python a.py", "ls; python3 -", "cat f | python -", "PYTHONUTF8=1 python a.py", "FOO=1 BAR=2 python3 -c 1",
    "python - <<'EOF'\nprint(1)\nEOF", "echo hi\npython a.py", "/usr/bin/python3 a.py", "C:\\Python312\\python.exe a.py", "(python a.py)",
    "if true; then python a.py; fi", "echo hi\r\npython a.py\r\n",
  ]) assert.equal(runsPython(command), true, command);
});

test("text that only mentions python passes", () => {
  for (const command of [
    "grep -rn python src", "echo \"run python -c later\"", "ls scripts/python-tools", "cat tools/python3.md", "which python",
    "git commit -m \"Never python - heredocs; no python3 either\"", "node -e \"console.log('python -c')\"", "pip list", "npm run pyright",
    "git commit -m @'\npython -c x\n'@", "git commit -F - <<'EOF'\npython a.py\nEOF", "echo py", "node scripts/py-check.js", "",
    "git commit -F - <<'EOF'\r\npython a.py\r\nEOF\r\n",
  ]) assert.equal(runsPython(command), false, command);
});

test("a plugin's own script file passes alone, never chained or fed a heredoc", () => {
  const search = "python \"${CLAUDE_PLUGIN_ROOT}/.claude/skills/ui-ux-pro-max/scripts/search.py\" \"saas dashboard\" --design-system -p \"App\"";
  assert.equal(runsPython(search), false);
  assert.equal(runsPython("python3 C:/Users/x/.claude/plugins/cache/ui-ux-pro-max-skill/ui-ux-pro-max/2.15.0/scripts/search.py \"a|b\" --domain color"), false);
  for (const command of [`${search}; python -`, `${search} && python -c 1`, `${search} <<'EOF'\nx\nEOF`, `${search}\npython -`,
    "python \"${CLAUDE_PLUGIN_ROOT}\"", "python other/search.py", "python -c 1 ui-ux-pro-max.py",
  ]) assert.equal(runsPython(command), true, command);
});

test("the hook refuses with exit 2 and a message naming node -e and the windows-shell skill", () => {
  const run = (command, tool_name = "Bash") => spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ tool_name, tool_input: { command } }), encoding: "utf8" });
  for (const tool of ["Bash", "PowerShell"]) {
    const refused = run("python -c 1", tool);
    assert.equal(refused.status, 2);
    assert.match(refused.stderr, /node -e/);
    assert.match(refused.stderr, /windows-shell/);
  }
  assert.equal(run("grep python src").status, 0);
  assert.equal(spawnSync(process.execPath, [HOOK], { input: "not json", encoding: "utf8" }).status, 0);
});
