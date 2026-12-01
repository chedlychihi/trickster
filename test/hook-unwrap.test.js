// #388 hook unwrap (docs/specs/setup-install.md, Test plan "Hook unwrap"): git-flags strips the wrappers Claude Code
// strips before matching a rule (time, nohup, timeout, nice, env, stdbuf, command, xargs), alone and nested, in both of
// its passes, and splits a PowerShell command with PowerShell's escapes (backtick, '' in single quotes), never the
// backslash. The hook runs as the plugin runs it: a child process with the PreToolUse JSON on stdin; exit 2 refuses.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const HOOK = path.join(__dirname, "..", "scripts", "hooks", "git-flags.js");

/** { code, stderr } of the hook for one command, as the Bash or the PowerShell tool (null: no tool_name), as a subagent
 *  when agent is set */
function run(command, tool = "Bash", agent = false) {
  const child = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ ...(tool ? { tool_name: tool } : {}), tool_input: { command }, ...(agent ? { agent_id: "a388" } : {}) }),
    encoding: "utf8", windowsHide: true, timeout: 20000,
  });
  return { code: child.status, stderr: child.stderr || "" };
}
/** Each command refused by the hook with its message, or each allowed (exit 0) */
function refusesAll(commands, tool, message, agent = false) {
  for (const command of commands) {
    const done = run(command, tool, agent);
    assert.equal(done.code, 2, `${tool}${agent ? ", subagent" : ""}: should refuse ${command} (stderr: ${done.stderr})`);
    assert.match(done.stderr, message, `${tool}: ${command}`);
  }
}
function allowsAll(commands, tool, agent = false) {
  for (const command of commands) {
    const done = run(command, tool, agent);
    assert.equal(done.code, 0, `${tool}${agent ? ", subagent" : ""}: should allow ${command} (stderr: ${done.stderr})`);
  }
}
const SKIPS = /skips git hooks/;
const SETUP = /never runs trickster setup/;
const OUTPUT = /--output writes a file/;

test("refuses a git hook skip behind each wrapper Claude Code strips, with its options", { timeout: 60000 }, () => {
  refusesAll(["time -p git commit -n", "stdbuf -o0 git commit -n", "stdbuf -i 0 -oL git commit -n",
    "stdbuf --output=L git commit --no-verify", "stdbuf -o L git push --no-verify"], "Bash", SKIPS);
});

test("refuses a git hook skip behind nested wrappers, in any order", { timeout: 60000 }, () => {
  refusesAll(["nohup timeout 5 git commit --no-verify", "env A=1 nice -n 5 git commit -n", "stdbuf -o0 nohup git commit -n",
    "timeout 5 stdbuf -oL git commit -n", "xargs stdbuf -oL git commit -n",
    "time nice -n 5 stdbuf -oL timeout 5 env A=1 command git commit -n"], "Bash", SKIPS);
});

test("refuses a git config override set by env behind a wrapper", { timeout: 30000 }, () => {
  refusesAll(["stdbuf -oL env GIT_CONFIG_PARAMETERS=x git status"], "Bash", /GIT_CONFIG_PARAMETERS/);
});

test("refuses a subagent's trickster setup behind a wrapper, also written as raw text", { timeout: 60000 }, () => {
  refusesAll(["stdbuf -oL trickster setup", "time -p trickster setup", "nohup trickster {setup,} --allow",
    "timeout 30 trickster {setup,} --allow", "nice trickster {setup,} --allow", "stdbuf -o0 trickster {setup,} --allow",
    "env trickster {setup,} --allow", "command trickster {setup,} --allow"], "Bash", SETUP, true);
});

test("refuses git --output written as raw text behind a wrapper", { timeout: 30000 }, () => {
  refusesAll(["nice git diff {--output=o.txt,}", "timeout 30 git diff {--output=o.txt,}", "nohup timeout 5 git log {--output=o.txt,}"], "Bash", OUTPUT);
});

test("PowerShell: a backslash before a quote does not escape it, so the words after the string are judged", { timeout: 60000 }, () => {
  refusesAll(['git commit -m "a\\" --no-verify', 'git commit -m "C:\\x\\" -n', 'Get-Content "C:\\x\\"; git commit --no-verify'], "PowerShell", SKIPS);
  refusesAll(['Get-Content "a\\"; git diff (\'--out\'+\'put=o.txt\') #"'], "PowerShell", OUTPUT);
  refusesAll(['Get-Content "C:\\x\\"; trickster setup', 'echo "x\\"; trickster (\'set\'+\'up\') --allow #"'], "PowerShell", SETUP, true);
});

test("PowerShell: a backslash in a path does not break the split at ; and |", { timeout: 60000 }, () => {
  refusesAll(["Get-Content C:\\x\\; git commit -n", "Get-Content C:\\x\\;git commit -n", "dir C:\\x\\| git commit -n"], "PowerShell", SKIPS);
  refusesAll(["Get-Content \\; trickster ('set'+'up') --allow"], "PowerShell", SETUP, true);
  allowsAll(["Get-Content C:\\x\\y; git status", "git commit -m 'C:\\x\\' ; git status"], "PowerShell");
});

test("PowerShell: a backtick-escaped quote keeps --no-verify inside the message", { timeout: 30000 }, () => {
  allowsAll(['git commit -m "a`" --no-verify"', 'git commit -m "x`"; git commit -n"'], "PowerShell");
});

test("PowerShell: a doubled backtick or a doubled single quote ends no string, so the flag after it is judged", { timeout: 30000 }, () => {
  refusesAll(['git commit -m "a``" --no-verify', 'git commit -m "a``"; git commit -n', "git commit -m 'it''s' --no-verify"], "PowerShell", SKIPS);
  allowsAll(["git commit -m 'it''s -n --no-verify'", "git commit -m 'a'';git commit -n'"], "PowerShell");
});

test("Bash keeps the backslash escape: an escaped quote keeps the flag inside the string", { timeout: 30000 }, () => {
  allowsAll(['git commit -m "a\\" --no-verify"', 'git commit -m "a\\"; git commit -n"', 'echo "a\\" ; git diff {--output=o.txt,} #"'], "Bash");
});

test("a wrapper's name as data, or a wrapped harmless call, stays allowed", { timeout: 60000 }, () => {
  allowsAll(['git commit -m "use timeout 5"', "echo nohup", "echo timeout 5 git commit --no-verify", "timeout 5 git status",
    "stdbuf -oL git status", "nohup git commit -m 'a -n'", "timeout 5 git commit -m 'use nohup -n'"], "Bash");
  allowsAll(["timeout 30 trickster story list", "stdbuf -oL trickster story list"], "Bash", true);
});

test("unwrap strips Claude Code's wrappers and their options in a loop, down to the command's name", () => {
  const { unwrap } = require("../scripts/hooks/git-flags-parse");
  assert.equal(typeof unwrap, "function", "scripts/hooks/git-flags-parse.js exports unwrap(words)");
  const cases = [
    [["nohup", "timeout", "5", "git", "commit"], ["git", "commit"]],
    [["env", "A=1", "nice", "-n", "5", "git", "commit", "-n"], ["git", "commit", "-n"]],
    [["timeout", "-k", "2", "--signal=KILL", "5s", "git", "push"], ["git", "push"]],
    [["stdbuf", "-o", "L", "-eL", "time", "-p", "command", "xargs", "-0", "git", "status"], ["git", "status"]],
    [["env", "-u", "HOME", "--", "B=2", "trickster", "setup"], ["trickster", "setup"]],
    [["timeout", "inf", "git", "commit"], ["git", "commit"]],
    [["echo", "nohup"], ["echo", "nohup"]],
    [["git", "commit", "-m", "use timeout 5"], ["git", "commit", "-m", "use timeout 5"]],
  ];
  for (const [words, expected] of cases) assert.deepEqual(unwrap(words), expected, words.join(" "));
});

// #388 security review: the bypasses it found, each refused through stdin
const XARGS = /xargs appends words/;

test("refuses a git hook skip hidden by a line continuation, LF or CRLF", { timeout: 90000 }, () => {
  refusesAll(["git commit `\n-n", "git `\ncommit -n", "git commit `\r\n-n", "git `\r\ncommit -n", "timeout 5 git commit -m x `\n-n"], "PowerShell", SKIPS);
  refusesAll(["git commit \\\n-n", "git \\\ncommit -n", "git commit \\\r\n-n", "git commit -m x \\\n --no-verify"], "Bash", SKIPS);
  allowsAll(["git commit `\n-m 'a -n'"], "PowerShell");
  allowsAll(["git commit \\\n-m 'a -n'"], "Bash");
});

test("refuses a call behind timeout whatever its duration's form", { timeout: 90000 }, () => {
  refusesAll(["timeout inf git commit -n", "timeout +1 git commit -n", "timeout ' 1' git commit -n", "timeout infinity git commit -n"], "Bash", SKIPS);
  refusesAll(["timeout +1 git diff {--output=o.txt,}"], "Bash", OUTPUT);
  refusesAll(["timeout inf trickster {setup,} --allow", "timeout ' 1' trickster {setup,} --allow"], "Bash", SETUP, true);
  allowsAll(["timeout inf git status", "timeout 5 git status"], "Bash");
});

test("without a known tool_name, refuses when the Bash or the PowerShell reading refuses", { timeout: 60000 }, () => {
  refusesAll(['git commit -m "C:\\x\\" --no-verify'], null, SKIPS);
  refusesAll(['git commit -m "C:\\x\\" --no-verify'], "Shell", SKIPS);
  allowsAll(['git commit -m "use timeout 5"', "git status"], null);
});

test("refuses a subagent's raw-text trickster setup and a raw git --output behind exec or sudo", { timeout: 60000 }, () => {
  refusesAll(["exec trickster {setup,} --allow", "sudo trickster {setup,} --allow", "sudo -u x trickster {setup,} --allow"], "Bash", SETUP, true);
  refusesAll(["exec git diff {--output=o.txt,}"], "Bash", OUTPUT);
});

test("refuses a hook-guarded git subcommand run through xargs, which appends words from stdin", { timeout: 60000 }, () => {
  refusesAll(["echo --no-verify | xargs git commit -m x", "xargs git push", "xargs -0 git -C d commit"], "Bash", XARGS);
  refusesAll(["echo -n | xargs git commit"], "PowerShell", XARGS);
  allowsAll(["xargs git status", "echo x | xargs -I{} git log {}", "ls | xargs -n1 wc -l", "git commit -m 'xargs git push'"], "Bash");
});

test("a nested pwsh -c or iex is read with PowerShell's escapes", { timeout: 60000 }, () => {
  refusesAll(["pwsh -c 'git commit -m \"C:\\x\\\" --no-verify'", "powershell -Command 'git commit -m \"C:\\x\\\" -n'"], "Bash", SKIPS);
  refusesAll(["iex 'git commit -m \"C:\\x\\\" --no-verify'"], "PowerShell", SKIPS);
});

// #391 security review round 2 (N1-N6): each bypass refused through stdin; the guards after them stay allowed
test("Bash: a line continuation inside double quotes reads as nothing, so the flag it hides is judged", { timeout: 30000 }, () => {
  refusesAll(['git commit -m x "--no-\\nverify"', 'git "comm\\nit" -n'], "Bash", SKIPS);
});

// the flag's own message, not the escape guard's fail-closed one (which also says "skips git hooks")
test("Bash: a backslash and a real line break (LF or CRLF) inside double quotes reads as nothing, so the flag it hides is named", { timeout: 30000 }, () => {
  refusesAll(['git commit -m x "--no-\\\nverify"', 'git commit -m x "--no-\\\r\nverify"'], "Bash", /Blocked: --no-verify skips git hooks/);
  refusesAll(['git "comm\\\nit" -n', 'git "comm\\\r\nit" -n'], "Bash", /Blocked: -n skips git hooks/);
});

test("refuses a git hook skip behind a wrapper option given abbreviated or in a short cluster", { timeout: 90000 }, () => {
  refusesAll(["timeout --k 1 5 git commit -n", "timeout -vk 1 5 git commit -n", "nice --adj 5 git commit -n",
    "env --u X git commit -n", "stdbuf --out L git commit -n", "xargs -0n 1 git commit -n", "sudo -Eu root git commit -n"], "Bash", SKIPS);
});

test("refuses a git hook skip behind env's lone - (its -i)", { timeout: 30000 }, () => {
  refusesAll(["env - git commit -n"], "Bash", SKIPS);
});

test("refuses a git hook skip behind a wrapper given by path or escaped", { timeout: 30000 }, () => {
  refusesAll(["/usr/bin/env git commit -n", "\env git commit -n", "/usr/bin/timeout 5 git commit -n"], "Bash", SKIPS);
  refusesAll(["\\env git commit -n", "env.exe git commit -n", "C:\\x\\timeout.exe 5 git commit -n"], "PowerShell", SKIPS);
});

test("refuses xargs git with no subcommand written, or with config, since stdin supplies the words", { timeout: 30000 }, () => {
  refusesAll(["echo commit -n | xargs git", "echo core.hooksPath x | xargs git config"], "Bash", XARGS);
});

test("PowerShell: a lone CR ends the statement, so the git call after it is judged", { timeout: 30000 }, () => {
  refusesAll(["echo x\rgit commit -n"], "PowerShell", SKIPS);
});

test("refuses a git hook skip split by a whitespace PowerShell splits on, under both tools", { timeout: 90000 }, () => {
  const commands = ["\u00a0", "\u2003", "\f", "\v", "\u2028", "\u0085"].map((blank) => `git commit${blank}-n`);
  refusesAll(commands, "PowerShell", SKIPS);
  refusesAll(commands, "Bash", SKIPS);
});

test("a wrapped harmless call, wrapper words as data, a here-doc message and xargs echo stay allowed", { timeout: 60000 }, () => {
  allowsAll(["timeout 5 git status", 'git commit -m "use timeout 5"', "echo nohup", "xargs echo",
    "git commit -m \"$(cat <<'EOF'\nfix: the hook\n\nA second line about timeout 5.\nEOF\n)\"",
    "git commit -F - <<'EOF'\nfix: the hook\n\nA second line.\nEOF"], "Bash");
  allowsAll(["git commit -m 'a\u00a0-n'"], "PowerShell");
});

// #391 security review round 4 (F1-F3, L4): each bypass refused through stdin; the guards after them stay allowed
test("refuses a git hook skip whose wrapper option is unclear, even when its value names a program", { timeout: 90000 }, () => {
  refusesAll(["env --u gh git commit -n", "env --un gh git commit -n", "env --u node git push --no-verify",
    "nohup env --u gh git commit -n", "env --u git sh -c 'git commit -n'"], "Bash", SKIPS);
  refusesAll(["echo a | xargs -rI gh git commit -n"], "Bash", XARGS);
  refusesAll(["env --u gh git diff --output=o.txt"], "Bash", OUTPUT);
  refusesAll(["env --u gh trickster setup"], "Bash", SETUP, true);
});

test("Bash keeps a blank PowerShell splits on inside its word, so the value flag before it does not swallow the flag", { timeout: 90000 }, () => {
  const commands = ["\u00a0", "\f", "\v", "\u3000", "\u0085"].map((blank) => `git commit -m ${blank} -n`);
  refusesAll([...commands, "git commit -m \u00a0 --no-verify"], "Bash", SKIPS);
  refusesAll(commands, null, SKIPS);
});

test("Bash keeps a lone CR inside its word, so the value flag before it does not swallow the flag", { timeout: 30000 }, () => {
  refusesAll(["git commit -m x -m \r -n"], "Bash", SKIPS);
  refusesAll(["git commit -m x -m \r -n"], null, SKIPS);
});

test("refuses a shell -c under xargs whose script holds the replace string or git", { timeout: 60000 }, () => {
  refusesAll(["echo 'commit -n' | xargs -I{} sh -c 'git {}'", "echo a | xargs -I{} bash -c 'git {}'",
    "echo -n | xargs sh -c 'git commit \"$@\"' x"], "Bash", XARGS);
});

test("a read-only git log with the replace string after --, and an xargs shell script without git, stay allowed", { timeout: 60000 }, () => {
  allowsAll(["find . -print0 | xargs -0I{} git log -- {}", "env --u X git log -1", "ls | xargs -n1 sh -c 'echo hi'"], "Bash");
});
