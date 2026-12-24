// #1274 part B (docs/specs/moving-project.md values 4 and 5, side file moving-project-env-gate.md, Test plan "Journey
// secret-reads"): no command and no Read prints an env file. Made-up file names only: no `.env` is opened or written.
const test = require("node:test");
const assert = require("node:assert/strict");
const { project } = require("../helpers/project");
const { entry, fire, withCopy } = require("../helpers/fast-hooks");
const { runGates, GATES } = require("../../scripts/hooks/shell-gates");
const { ALLOW } = require("../../scripts/install/plugin-settings");

/** One command through every shell gate, as the hook runs them: { code, text } */
function gate(tool, command, extra = {}) {
  let text = "";
  const code = runGates({ hook_event_name: "PreToolUse", tool_name: tool, tool_input: { command }, cwd: process.cwd(), ...extra },
    GATES, { err: (line) => { text += line; }, out: () => {} });
  return { code, text };
}
const refused = (tool, command, extra) => { const one = gate(tool, command, extra); return one.code === 2 && /secrets/i.test(one.text); };
/** The rows that got through, as "shell: command", so one run names them all */
const through = (rows) => rows.flatMap(([tool, command]) => (refused(tool, command) ? [] : [`${tool}: ${command}`]));
const bash = (...commands) => commands.map((command) => ["Bash", command]);
const ps = (...commands) => commands.map((command) => ["PowerShell", command]);
const both = (...commands) => [...bash(...commands), ...ps(...commands)];
/** The control of a "passes" test: without the gate every command is silent, so silence alone proves nothing */
const exists = () => assert.ok(refused("Bash", "cat .env"), "the gate refuses `cat .env`");

test("refuses every printing command and alias that names an env file, in both shells", () => {
  assert.deepEqual(through([
    ...both("cat .env", "head -n 3 .env", "tail .env", "less .env", "more .env", "grep KEY .env", "rg KEY .env",
      "findstr KEY .env", "sed -n 1,5p .env", "awk '{print}' .env", "CAT .ENV", 'cat ".env"', "cat config/.env.production", "rtk cat .env"),
    ...bash("cat < .env", "echo $(cat .env)", "(cat .env)", "{ cat .env; }", 'cat .env "unterminated', "sed -i -n 1p .env"),
    ...ps("Get-Content .env.local", "gc .env", "type .env", "Get-Content '.\\.env'", "Get-Content .ENV.Local", "Select-String KEY .env",
      "sls KEY .env", "$x = Get-Content .env", "(Get-Content .env)", "& { Get-Content .env }"),
  ]), []);
});

test("refuses a file pattern that can match an env file and an unfiltered listing piped into a reader", () => {
  assert.deepEqual(through([
    ...bash("cat .env*", "cat .e*", "grep KEY .env*"),
    ...ps("Select-String KEY *", "Get-Content *", "Get-ChildItem -Recurse | Get-Content", "gci | gc", "ls | Select-String KEY", "dir -Force | sls KEY"),
  ]), []);
});

test("refuses a listing of all environment values", () => {
  assert.deepEqual(through([
    ...both("env", "printenv", "printenv | sort", "env > all.txt"),
    ...ps("Get-ChildItem Env:", "Get-ChildItem Env:*", "gci env:", "ls Env:", "dir env:", "Get-ChildItem Env: | Out-String"),
  ]), []);
});

test("refuses a subagent too", () => {
  assert.ok(refused("Bash", "cat .env", { agent_id: "agent-1", agent_type: "trickster:builder" }));
});

test("passes the everyday commands that show no value", () => {
  exists();
  const rows = [
    ...both("cat package.json", "cat .env.example", "cat .env.sample", "cat .env.template", 'grep -rn ".env" src', "grep -c PORT .env",
      "grep -l PORT .env", "grep -q PORT .env", 'echo "PORT=3000" >> .env', 'echo "PORT=3000" > .env', 'sed -i "s/3000/4000/" .env',
      "cp .env.example .env", "grep -r KEY . --exclude=.env", "rg KEY -g '!.env'"),
    ...bash("cat *.js", "grep KEY *", "ls -a", "printenv PATH", "env | cut -d= -f1", "env NODE_ENV=test node -v", "KEY=$(grep ^KEY .env)",
      "cat > notes.md <<'EOF'\ncat .env\nEOF", 'echo "unterminated'),
    ...ps("Get-Content *.js", "$env:PATH", "Get-ChildItem Env:PATH", "Get-ChildItem Env: | Select-Object Name", "Get-ChildItem -Recurse",
      "Get-ChildItem -Recurse -Filter *.js | Select-String KEY"),
  ];
  assert.deepEqual(rows.flatMap(([tool, command]) => { const one = gate(tool, command); return one.code === 0 ? [] : [`${tool}: ${command}: ${one.text}`]; }), []);
});

test("refuses every offered allow rule's command that prints an env file or all values", () => {
  const PRINTS = { "Get-Content": ["Get-Content .env"], "Select-String": ["Select-String KEY .env"],
    "Get-ChildItem": ["Get-ChildItem Env:", "Get-ChildItem | Get-Content"] };
  const rows = ALLOW.flatMap((rule) => {
    const [, shell, name] = /^(\w+)\(([\w.-]+)/.exec(rule);
    return (PRINTS[name] || []).map((command) => [shell, command]);
  });
  assert.ok(rows.length >= 4, "the offered list still holds the readers");
  assert.deepEqual(through(rows), []);
});

test("the Read tool is refused an env file and reads the example; Write of a new env file stays", { timeout: 120000 }, (t) => {
  const { names } = entry("PreToolUse", "Read");
  const p = withCopy(project(t));
  const call = (hooks, tool, file) => fire(p.main, hooks, { hook_event_name: "PreToolUse", tool_name: tool, tool_input: { file_path: `${p.main}/${file}` } });
  for (const file of [".env", ".env.local"]) {
    const run = call(names, "Read", file);
    assert.equal(run.status, 2, `${file}: ${run.stderr}`);
    assert.match(run.stderr, /secrets[\s\S]*sed -i/, "says how an existing one is changed");
  }
  const example = call(names, "Read", ".env.example");
  assert.equal(example.status, 0, example.stderr);
  const write = call(entry("PreToolUse", "Write").names, "Write", ".env");
  assert.equal(write.status, 0, write.stderr);
});

test("the Read hook starts only for env files, wherever the worktree lies", () => {
  const { hooks } = require("../../hooks/hooks.json");
  const read = hooks.PreToolUse.filter((one) => one.matcher === "Read").flatMap((one) => one.hooks);
  assert.deepEqual(read.map((one) => one.if), ["Read(//**/.env*)"]);
});

// the early read (#1274): one rule, a line that names an env file and runs a reader anywhere
test("refuses a line that names an env file and reads anywhere on it", () => {
  assert.deepEqual(through([
    ...bash("find . -name '.env*' | xargs cat", "find . -name '.env*' -exec cat {} \\;", 'for f in .env*; do cat "$f"; done', "ls .env* | xargs -n 1 head",
      "diff .env .env.example", "sort .env", "nl .env", "tac .env", "bat .env", "rtk read .env", "cut -c1-80 .env", "cut -f1 .env",
      "grep -r KEY . --include='.env*'", "grep -r KEY . --include=.env", "rg KEY --glob='.env*'", "rg KEY --glob .env", "grep -l KEY .env* | xargs cat",
      "# don't worry\ncat .env", "echo ok # it's fine\ncat .env", "bash -c 'cat .env'", "cat .env | grep KEY", "cat .env 2>/dev/null", "cat .env 2>&1 | head"),
    ...ps("Get-ChildItem -Recurse -Filter '.env*' | ForEach-Object { Get-Content $_.FullName }", "Get-Item .env | Get-Content",
      "Get-ChildItem -Recurse -Include *.js, .env | Get-Content", "foreach ($l in Get-Content .env) { $l }", "gci -Name | gc"),
    ...both("env 2>&1 | head", "env 2>/dev/null | grep KEY", "printenv 2>/dev/null"),
  ]), []);
});

test("passes names, counts, silent output, exclusions, assignments and options with a value of their own", () => {
  exists();
  const rows = [
    ...both("cut -d= -f1 .env", "grep -q PORT .env", "env | sort | cut -d= -f1", "env | wc -l", "cat .env | wc -l", "grep KEY .env | cut -d= -f1",
      "cat .env > /dev/null", "env >/dev/null", "grep --type js .env src", "rg --max-count 1 .env src", "grep -r --include '*.js' .env src",
      "grep -r KEY . --exclude .env", "rg KEY -g '!.env'", "find . -name '.env*'", "cat package.json # not .env", "git grep -n .env | head"),
    ...bash("KEY=`grep ^KEY .env`", "local KEY=$(grep ^KEY .env)", "declare -x KEY=$(grep ^KEY .env)", "readonly KEY=$(grep ^KEY .env)",
      "export KEY=\"$(grep ^KEY .env)\"", "export $(grep -v '^#' .env | xargs)", "find . -not -name '.env*' -exec cat {} \\;"),
    ...ps("(Get-Content .env).Count", "(Get-ChildItem Env:).Name", "Get-ChildItem src\\a.js | Get-Content", "Get-ChildItem -Name | Select-String KEY",
      "Get-ChildItem | Out-String | Select-String KEY", "Get-Content .env > $null"),
  ];
  assert.deepEqual(rows.flatMap(([tool, command]) => { const one = gate(tool, command); return one.code === 0 ? [] : [`${tool}: ${command}: ${one.text}`]; }), []);
});

test("the refusal shows the way: names only, a quiet search, a filtered folder search", () => {
  const { text } = gate("PowerShell", "Get-ChildItem -Recurse | Select-String KEY");
  for (const way of ["cut -d= -f1 .env", "grep -q", "-Include *.js,*.md"]) assert.ok(text.includes(way), `${way}: ${text}`);
});
