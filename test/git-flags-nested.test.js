// #391 redesign (docs/specs/git-flags-nested.md, Tests): git-flags refuses a guarded command it can't read plainly
// (a shell, cmd, PowerShell, eval, xargs, an interpreter's -e, a remote starter) instead of unwrapping it, naming the
// plain form; substitutions are read level by level with the plain checks; one time budget per check.
const test = require("node:test");
const assert = require("node:assert/strict");
const { run, refusesAll, allowsAll, nested } = require("./helpers/git-flags");

test("refuses a guarded git command run through a shell's -c, whatever its options", { timeout: 120000 }, () => {
  refusesAll(["sh -c 'git commit --no-verify'"], "Bash", nested("git", "sh"));
  refusesAll(['bash -c "git push"', "bash -lc 'git commit -n'", "bash -xc 'git push'"], "Bash", nested("git", "bash"));
  refusesAll(["fish -c 'git commit -n'"], "Bash", nested("git", "fish"));
  refusesAll(["csh -c 'git push'"], "Bash", nested("git", "csh"));
  refusesAll(["busybox sh -c 'git commit -n'"], "Bash", nested("git", "(?:busybox|sh)"));
  refusesAll(["sh -c 'G=git; $G commit -n'"], "Bash", nested("git", "sh"));
});

test("refuses a guarded git command fed as code on a runner's stdin or by a heredoc upstream", { timeout: 120000 }, () => {
  refusesAll(["echo 'git commit -n' | sh", "cat <<'EOF' | sh\ngit commit -n\nEOF"], "Bash", nested("git", "sh"));
  refusesAll(["bash <<EOF\ngit push --no-verify\nEOF", "bash -s <<< 'git commit -n'", "cat <<< 'git push' | bash"], "Bash", nested("git", "bash"));
  refusesAll(["'git commit -n' | iex", "@'\ngit commit -n\n'@ | iex"], "PowerShell", nested("git", "iex"));
  refusesAll(["'git commit -n' | pwsh -"], "PowerShell", nested("git", "pwsh"));
  refusesAll([". <(echo git commit -n)", ". /dev/stdin <<< 'git commit -n'"], "Bash", nested("git", "(?:\\.|source)"));
});

test("refuses a git word split by quotes or escapes inside a runner", { timeout: 90000 }, () => {
  refusesAll(["sh -c 'g\"\"it commit -n'", 'bash -c "g\\it push --no-verify"'], "Bash", nested("git"));
  refusesAll(['pwsh -c "g`it commit -n"', "cmd /c g^it commit -n"], "PowerShell", nested("git"));
});

test("refuses a guarded git command run through cmd or PowerShell, any option prefix", { timeout: 120000 }, () => {
  refusesAll(['cmd /c "git push"', "cmd /k git commit -n", "cmd /r git push"], "PowerShell", nested("git", "cmd"));
  refusesAll(['powershell "git commit -n"'], "PowerShell", nested("git", "powershell"));
  refusesAll(['pwsh -Com "git push --no-verify"', 'pwsh -Command "git push --no-verify"'], "PowerShell", nested("git", "pwsh"));
});

test("refuses a guarded command in an interpreter's -e or -c value, also trickster in the main conversation", { timeout: 120000 }, () => {
  refusesAll(["node -e \"require('child_process').execSync('git commit -n')\"", "node -e 'execSync(\"git\",[\"commit\",\"-n\"])'"], "Bash", nested("git", "node"));
  refusesAll(["python -c \"import os; os.system('git push')\""], "Bash", nested("git", "python"));
  refusesAll(["perl -e 'system(\"git push\")'"], "Bash", nested("git", "perl"));
  refusesAll(["sh -c 'node bin/trickster.js setup'"], "Bash", nested("trickster\\S*", "sh"));
  refusesAll(["sh -c 'node bin/trickster.js setup'"], "Bash", nested("trickster\\S*", "sh"), true);
});

test("refuses a shell started from inside git or PowerShell: rebase --exec, a ! alias, a script block", { timeout: 120000 }, () => {
  refusesAll(["git rebase -x 'git commit --amend --no-verify' main", "git rebase --exec 'git push' main",
    "git -c alias.ci='!git commit -n' ci", "git config alias.x '!git push --no-verify'"], "Bash", nested("git"));
  refusesAll(["[scriptblock]::Create('git commit -n').Invoke()", "$ExecutionContext.InvokeCommand.InvokeScript('git push')"], "PowerShell", nested("git"));
});

test("refuses a guarded git command through eval, source, xargs, find -exec, env -S and remote starters", { timeout: 180000 }, () => {
  refusesAll(['eval "git commit -n"'], "Bash", nested("git", "eval"));
  refusesAll(["source <(echo git push)"], "Bash", nested("git", "source"));
  refusesAll(["echo x | xargs git commit", "echo 'git commit -n' | xargs -I {} sh -c '{}'"], "Bash", nested("git", "(?:xargs|sh)"));
  refusesAll(["find . -exec git commit \\;"], "Bash", nested("git", "find"));
  refusesAll(["env -S 'git commit -n'"], "Bash", nested("git", "env"));
  refusesAll(["wsl git commit -n"], "Bash", nested("git", "wsl"));
  refusesAll(["ssh host git push"], "Bash", nested("git", "ssh"));
  refusesAll(["Start-Process git -ArgumentList 'commit -n'"], "PowerShell", nested("git", "Start-Process"));
  refusesAll(["iex 'git commit -n'"], "PowerShell", nested("git", "iex"));
  refusesAll(["echo \"$(sh -c 'git commit -m x')\""], "Bash", nested("git", "sh"));
});

test("refuses nested gh beside merge, api or alias, and nested trickster for every session", { timeout: 120000 }, () => {
  refusesAll(["sh -c 'gh pr merge 5'", "sh -c 'gh alias set mm \"pr merge\"'"], "Bash", nested("gh", "sh"));
  refusesAll(["bash -c 'gh api repos/o/r/pulls/5/merge -X PUT'"], "Bash", nested("gh", "bash"));
  refusesAll(["sh -c 'trickster story list'"], "Bash", nested("trickster", "sh"));
});

test("refuses a wrapper with an option the hook does not know before a guarded command", { timeout: 30000 }, () => {
  refusesAll(["env --u X git commit -m x"], "Bash", /wrapper option/i);
});

test("refuses an approvals-file write reached through each runner kind", { timeout: 120000 }, () => {
  const word = nested("approvals\\.json");
  refusesAll(["sh -c 'echo x > .trickster/approvals.json'", "echo x | xargs -I{} sh -c 'echo {} > .trickster/approvals.json'",
    "node -e \"require('fs').writeFileSync('.trickster/approvals.json','')\"", "eval 'echo x > .trickster/approvals.json'"], "Bash", word);
  refusesAll(["cmd /c copy x .trickster\\approvals.json", 'pwsh -c "Set-Content .trickster/approvals.json x"'], "PowerShell", word);
});

test("refuses pwsh -EncodedCommand in any prefix, whatever else the line holds", { timeout: 90000 }, () => {
  refusesAll(["pwsh -EncodedCommand ZwBpAHQA", "pwsh -ec ZwBpAHQA; git status", "powershell -enc X", "powershell /e X"],
    "PowerShell", /-EncodedCommand can't be checked/);
});

test("refuses a hook skip one substitution level down or more, by the plain checks", { timeout: 60000 }, () => {
  refusesAll(['echo "$(git commit --no-verify)"', "echo `git push --no-verify`", 'echo "$(echo "$(git push --no-verify)")"'], "Bash", /--no-verify skips git hooks/);
});

test("passes runners, interpreters and substitutions that hold no guarded command", { timeout: 180000 }, () => {
  allowsAll(["sh -c 'npm test'", "bash script.sh", "xargs rm < list", 'echo "$(date)"', "git diff --name-only | xargs node --check",
    "node --test test/x.test.js", "node bin/x.js", "git rebase -x 'npm test' main",
    'cd "$(git rev-parse --show-toplevel)"', 'cd "$(dirname "$(git rev-parse --git-dir)")"', "git log $(git merge-base HEAD origin/main)..",
    "echo `git rev-parse HEAD`", "git commit -m \"$(cat <<'EOF'\nfix git-flags: sh -c git push\nEOF\n)\"",
    "find C:/x/trickster-wt -name '*.js' -exec node --check {} \\;", "ls C:/x/trickster-wt | xargs echo",
    'git commit -m "x"', "timeout 5 git status", 'git commit -m "fix: sh -c git push is refused"'], "Bash");
  allowsAll(["pwsh -File build.ps1", "pwsh -ExecutionPolicy Bypass -File x.ps1", "powershell -ep bypass -File x.ps1",
    "powershell -ex bypass -File x.ps1", '"$(git branch --show-current)"'], "PowerShell");
});

test("passes a nested read-only git and a gh call that merges nothing (Decision 1 d)", { timeout: 120000 }, () => {
  allowsAll(["git branch --merged | xargs git branch -d", "bash -c 'git status'", "wsl git log", "ssh host git pull",
    "node -e \"execSync('git rev-parse HEAD')\"", "grep -rl git docs | xargs rm", "sh -c 'gh pr view 5'"], "Bash");
});

const BUDGET = { TRICKSTER_GIT_FLAGS_BUDGET_MS: "1" };
test("refuses a line the check can't finish within its budget: many items, a long runner body, deep substitutions", { timeout: 60000 }, () => {
  let deep = "date";
  for (let i = 0; i < 40; i += 1) deep = `echo "$(${deep})"`;
  const lines = { "many items": Array(2000).fill("echo a").join("; "), "a long runner body": `sh -c '${"echo a; ".repeat(2000)}'`, "deep substitutions": deep };
  for (const [kind, line] of Object.entries(lines)) {
    const done = run(line, "Bash", false, BUDGET);
    assert.equal(done.code, 2, `${kind}: should refuse over budget (stderr: ${done.stderr})`);
    assert.match(done.stderr, /command too complex to check; split it/, kind);
  }
});

test("passes a 10 000-character ordinary line within the real budget", { timeout: 30000 }, () => {
  const line = "git log --oneline -n 5 && npm test && ls -la src; ".repeat(200).slice(0, 10000) + "echo done";
  const done = run(line, "Bash");
  assert.equal(done.code, 0, `a 10 000-character line passes (stderr: ${done.stderr})`);
});
