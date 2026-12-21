// #1028 part A, R1 (docs/specs/punch-list-speed.md): a subagent's command holding `codex review` is refused unless it is
// plain text: the whole command is read, not its first word: `codex` before `review` outside quotes (quotes, ^, backslashes dropped) is refused; a `codex review` only inside quoted text
// passes unless a runner could run it (sh, cmd, xargs, node -e, git -x/config/foreach, gh config, rg --pre ...) or it sits in `$(`, backticks or `<(`.
// Run through the real hook, payload as at test/journeys/codex-reviews.test.js. Fail closed on anything else.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "../..");
const say = (done) => `${done.stdout}${done.stderr}`;
const guard = (command) => spawnSync(process.execPath, [path.join(ROOT, "scripts/hooks/fact-guard.js")], {
  cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 60000,
  input: JSON.stringify({ cwd: ROOT, agent_id: "builder-1", agent_type: "builder", tool_name: "Bash", tool_input: { command } }) });

const REFUSED = [
  "trickster codex review 1", "node bin/trickster.js codex \"re\"'view' 1",
  "bash -c \"codex review\"", "xargs codex review", "env X=1 codex review", "sh -c 'codex review'", "eval codex review", "nohup codex review",
  "$(codex review)", "`codex review`", "grep \"$(codex review)\" x", "grep `codex review` x",
  "cd x && codex review", "codex review", "codex.exe review",
  "/usr/bin/codex review", "C:\\x\\codex.exe review",
  "if x; then codex review; fi", "for a in b; do codex review; done", "( codex review )", "{ codex review; }", "! codex review",
  "call codex review", "start codex review", "time -p codex review", "npx -y codex review",
  // security review of R1: the first word must not decide alone (config, alias, pager, sed e, --pre, process substitution, PowerShell grouping)
  "git -c alias.x='!codex review' x", "git -c core.pager='codex review' log", "gh alias set x '!codex review'",
  "sed -n '1e codex review' f", 'sed -n "/codex review/p" x', "rg --pre 'codex review' x .", "cat <(codex review)", "git log > >(codex review)",
  "git log (codex review)", "cat (codex review)", "rg codex review", "grep codex review f",
  // second security review: the whole command decides, not the first word (a listed word can pipe its text into a runner)
  "echo 'codex review' | sh", "echo codex review | bash", 'echo "codex review" | cmd', 'echo "codex review" | iex', "echo review | xargs codex",
  "echo 'codex review' | powershell", "echo 'codex review' | pwsh", "echo 'codex review' | node", "sh <<'EOF'\ncodex review\nEOF",
  "git rebase -x 'codex review' HEAD~1", "git filter-branch --tree-filter 'codex review' HEAD", "git difftool --no-index -y -x 'codex review' a b",
  "git submodule foreach 'codex review'", "git grep -O'codex review' x", "git ls-remote --upload-pack='codex review' .", "git clone -u 'codex review' . x",
  "git config core.pager 'codex review'", "gh config set pager 'codex review'", "gh extension exec codex review", "find . -exec codex review ;",
  "codex --config x review", "codex -C dir review", "codex -m gpt-5 review", "codex --cd . review", "cmd /c co^dex review", 'cmd /c "codex ^review"',
  "c$'o'dex review", "X=codex; $X review", "set X=codex & %X% review", 'git commit -m "$(codex review)"',
];
const PASSES = [
  'grep "codex review" x', 'git commit -m "codex review fix"', 'gh pr create --body "codex review"', "rg 'codex review' .",
  'cat "codex review"', "echo 'codex review'", "git.exe log --grep='codex review'", "git commit -m 'codex review notes'",
  "git log --grep='codex review'", "grep 'codex review' file",
  'git commit -m "Add codex review gate (#1028)"', 'gh pr create --title "x" --body "Adds codex review rule (#1028)! (see docs)"',
  'trickster verdict CHANGES --sha abc --low "scripts/x.js: codex review missing"', 'trickster story log 5 --kind note "codex review ran"',
  'node --test test/x.test.js -t "codex review"', 'git commit -m "line one\ncodex review is refused in agents"', "echo codex review runs only in main",
  "git commit -m \"$(cat <<'EOF'\nline\ncodex review gate (x)!\nEOF\n)\"", "echo 'codex review' > r.txt",
];

for (const command of REFUSED) {
  test(`refuses: ${command}`, { timeout: 90000 }, () => {
    const done = guard(command);
    assert.equal(done.status, 2, say(done)); assert.match(say(done), /codex review/i);
  });
}
for (const command of PASSES) {
  test(`passes as plain text: ${command}`, { timeout: 90000 }, () => {
    const done = guard(command);
    assert.equal(done.status, 0, say(done));
  });
}
