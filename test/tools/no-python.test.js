// The no-python hook (scripts/hooks/no-python.js): a Bash / PowerShell command that starts a python REPL, feeds python from
// stdin or a heredoc, or runs `-c` is refused; a module, a script file, a version question and text that only mentions
// python pass (#761). CRLF line ends read the same.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { runsPython, gate } = require("../../scripts/hooks/no-python");

const HOOK = path.join(__dirname, "..", "..", "scripts", "hooks", "no-python.js");

// each command goes in as the hook gets it; the answer is the list of commands judged wrong
const judged = (code, commands) => ["Bash", "PowerShell"].flatMap((tool_name) => commands
  .filter((command) => gate({ hook_event_name: "PreToolUse", tool_name, tool_input: { command } }).code !== code)
  .map((command) => `${tool_name}: ${JSON.stringify(command)}`));
const refused = (commands) => assert.deepEqual(judged(2, commands), [], "should be refused");
const allowed = (commands) => assert.deepEqual(judged(0, commands), [], "should be allowed");

test("refuses a REPL: python with no module and no script", () => {
  refused([
    "python", "python3", "py", "python.exe", "py.exe", "py -3", "py -3.12", "python -u", "python -W ignore", "python -X utf8",
    "python -i", "python -i script.py", "python -i -m pytest", "python > out.txt", "python 2>&1", "python 2>&1 | tail -n 5",
    "PYTHONUTF8=1 python", "/usr/bin/python3", "C:\\Python312\\python.exe", ".\\.venv\\Scripts\\python.exe", "& python", "(python)",
    "if true; then python; fi",
  ]);
});

test("refuses python reading its program from stdin: a dash, a pipe or a redirect", () => {
  refused([
    "python -", "python3 -", "py -", "py -3 -", "python.exe -", "python -u -", "python - arg1", "cat f.py | python",
    "cat f.py | python -", "cat f.py | python3 -u", "echo 'print(1)' | py", "Get-Content f.py | python",
    "Get-Content f.py | & python.exe -", "@'\nprint(1)\n'@ | python", "python < script.py", "python3 <<< 'print(1)'",
  ]);
});

test("refuses a heredoc fed to python", () => {
  refused([
    "python <<EOF\nprint(1)\nEOF", "python - <<'EOF'\nprint(1)\nEOF", "python3 << 'EOF'\r\nprint(1)\r\nEOF\r\n",
    "py -3 <<-EOF\n\tprint(1)\n\tEOF", "python a.py <<'EOF'\nx\nEOF",
  ]);
});

test("refuses an inline -c script, as before", () => {
  refused([
    "python -c \"print(1)\"", "python3 -c 1", "py -3 -c 1", "python.exe -c 'print(1)'", "python -Bc 1", "python -u -c 1",
    "FOO=1 BAR=2 python3 -c 1",
  ]);
});

test("refuses a refused form chained after or before an allowed one", () => {
  refused([
    "python -m pytest && python", "python a.py; python -", "python --version || py", "cd x && python", "ls; python3 -",
    "echo hi\npython", "echo hi\r\npython -\r\n", "python - && python -m pytest", "python -m pytest; python -c 1",
  ]);
});

test("refuses a module that opens a prompt: -m code, -m pdb, -m asyncio", () => {
  refused(["python -m code", "py -3 -m pdb a.py", "python -mpdb a.py", "python -u -m \"code\"", "python -m asyncio"]);
});

test("judges a quoted interpreter path like a bare one", () => {
  refused(["& \"C:\\Program Files\\Python312\\python.exe\"", "\"/opt/my py/python3\" -c 1"]);
  allowed(["& \"C:\\Program Files\\Python312\\python.exe\" -m pytest", "\"/opt/my py/python3\" a.py"]);
});

test("refuses a REPL behind a comment or after another command's here-string", () => {
  refused(["python # run it", "grep x <<< \"y\"\npython -"]);
});

test("allows a module run with -m", () => {
  allowed([
    "python -m pytest", "python3 -m pytest -q tests/", "py -m pytest", "py -3 -m pytest", "python.exe -m pip install -e .",
    "python3.12 -m venv .venv", "python -u -m http.server --help", "python -X utf8 -m pytest", "python -m pytest -c pytest.ini",
    "python -m pytest -k \"a and not b\"", "PYTHONUTF8=1 python -m pytest", ".\\.venv\\Scripts\\python.exe -m pytest",
    "& .venv\\Scripts\\python.exe -m pytest", "cat f.json | python -m json.tool",
  ]);
});

test("allows a script file, whatever arguments follow it", () => {
  allowed([
    "python script.py", "python3 tools/build.py --out dist", "py -3 tool.py", "python.exe x.py", "python -u a.py",
    "python -W ignore a.py", "python a.py -c config.yml", "python a.py -i in.txt -", "python manage.py test",
    "python \"my script.py\"", "python 'my tools/run.py' --all", "python other/search.py", "/usr/bin/python3 a.py",
    "C:\\Python312\\python.exe a.py", "python a.py > out.txt 2>&1", "python a.py < input.txt", "cat data | python a.py",
    "Get-Content data.txt | python a.py",
  ]);
});

test("allows a version question", () => {
  allowed(["python --version", "python3 -V", "py --version", "py -3 --version", "python.exe --version", "python --version 2>&1"]);
});

test("allows chains whose python commands are all allowed", () => {
  allowed([
    "cd x && python a.py", "python -m pytest; python a.py", "python --version && python -m pytest | tail -n 20",
    "echo hi\r\npython a.py\r\n", "(python a.py)", "if true; then python a.py; fi", "$env:PYTHONUTF8=1; python -m pytest",
    "python a.py && cat <<'EOF'\ndone\nEOF", "python a.py | grep -c x",
  ]);
});

test("text that only mentions python passes", () => {
  for (const command of [
    "grep -rn python src", "echo \"run python -c later\"", "ls scripts/python-tools", "cat tools/python3.md", "which python",
    "git commit -m \"Never python - heredocs; no python3 either\"", "node -e \"console.log('python -c')\"", "pip list", "npm run pyright",
    "git commit -m @'\npython -c x\n'@", "git commit -F - <<'EOF'\npython a.py\nEOF", "echo py", "node scripts/py-check.js", "",
    "git commit -F - <<'EOF'\r\npython a.py\r\nEOF\r\n",
  ]) assert.equal(runsPython(command), false, command);
});

test("a plugin's own script file passes alone, never fed a heredoc or chained with a refused form", () => {
  const search = "python \"${CLAUDE_PLUGIN_ROOT}/.claude/skills/ui-ux-pro-max/scripts/search.py\" \"saas dashboard\" --design-system -p \"App\"";
  assert.equal(runsPython(search), false);
  assert.equal(runsPython("python3 C:/Users/x/.claude/plugins/cache/ui-ux-pro-max-skill/ui-ux-pro-max/2.15.0/scripts/search.py \"a|b\" --domain color"), false);
  for (const command of [`${search}; python -`, `${search} && python -c 1`, `${search} <<'EOF'\nx\nEOF`, `${search}\npython -`,
    "python -c 1 ui-ux-pro-max.py",
  ]) assert.equal(runsPython(command), true, command);
});

test("the hook refuses with exit 2 and a message naming node -e and the windows-shell skill", () => {
  const run = (command, tool_name = "Bash") => spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ tool_name, tool_input: { command } }), encoding: "utf8", timeout: 60000 });
  for (const tool of ["Bash", "PowerShell"]) {
    const refused = run("python -c 1", tool);
    assert.equal(refused.status, 2);
    assert.match(refused.stderr, /node -e/);
    assert.match(refused.stderr, /windows-shell/);
    assert.equal(run("python -m pytest", tool).status, 0, tool);
  }
  assert.equal(run("grep python src").status, 0);
  assert.equal(spawnSync(process.execPath, [HOOK], { input: "not json", encoding: "utf8", timeout: 60000 }).status, 0);
});
