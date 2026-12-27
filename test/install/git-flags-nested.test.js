// #391 redesign (docs/specs/git-flags-nested.md, Tests): git-flags refuses a guarded command it can't read plainly
// (a shell, cmd, PowerShell, eval, xargs, an interpreter's -e, a remote starter) instead of unwrapping it, naming the
// plain form; substitutions are read level by level with the plain checks; one time budget per check.
const test = require("node:test");
const assert = require("node:assert/strict");
const { run, refusesAll, allowsAll, nested, coded, backstop, kept } = require("../helpers/git-flags");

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
  refusesAll(["node -e \"require('child_process').execSync('git commit -n')\"", "node -e 'execSync(\"git\",[\"commit\",\"-n\"])'"], "Bash", coded("git", "node"));
  refusesAll(["python -c \"import os; os.system('git push')\""], "Bash", coded("git", "python"));
  refusesAll(["perl -e 'system(\"git push\")'"], "Bash", coded("git", "perl"));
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
  const word = kept("approvals\\.json");
  refusesAll(["sh -c 'echo x > .trickster/approvals.json'", "echo x | xargs -I{} sh -c 'echo {} > .trickster/approvals.json'",
    "eval 'echo x > .trickster/approvals.json'"], "Bash", word);
  refusesAll(["node -e \"require('fs').writeFileSync('.trickster/approvals.json','')\""], "Bash", kept("approvals\\.json", "node"));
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
    "echo `git rev-parse HEAD`", "git commit -m \"$(cat <<'EOF'\nfix git-flags: a plain commit body\nEOF\n)\"",
    "find C:/x/trickster-wt -name '*.js' -exec node --check {} \\;", "ls C:/x/trickster-wt | xargs echo",
    'git commit -m "x"', "timeout 5 git status", 'git commit -m "fix: sh -c git push is refused"'], "Bash");
  allowsAll(["pwsh -File build.ps1", "pwsh -ExecutionPolicy Bypass -File x.ps1", "powershell -ep bypass -File x.ps1",
    "powershell -ex bypass -File x.ps1", '"$(git branch --show-current)"'], "PowerShell");
});

test("passes a nested read-only git and a gh call that merges nothing (Decision 1 d)", { timeout: 120000 }, () => {
  allowsAll(["git branch --merged | xargs git branch -d", "bash -c 'git status'", "wsl git log", "ssh host git pull",
    "node -e \"execSync('git rev-parse HEAD')\"", "grep -rl git docs | xargs rm", "sh -c 'gh pr view 5'"], "Bash");
});

// docs/specs/smoother-work.md value 6: the refusal names the way out, never a way around the guard
const said = (line) => { const done = run(line); assert.equal(done.code, 2, `${line}: ${done.stderr}`); return done.stderr.trim(); };
test("refusal-line: the substitution backstop and an interpreter's call each say their way out, whole", { timeout: 60000 }, () => {
  assert.equal(said("git commit -m \"$(cat <<'EOF'\nrun sh -c 'git push --no-verify'\nEOF\n)\""), backstop("git", "sh"));
  for (const line of ["node -e \"require('child_process').execSync('git commit -n')\"", "node -c x.js git commit",
    "node x.js -p git push", "node <<'EOF'\nrequire('x').run('git push')\nEOF"]) {
    assert.match(said(line), new RegExp(`^${coded("git", "node").source}$`), line);
  }
});

test("refusal-line: a protected file names its way out and no script, in all three readings", { timeout: 60000 }, () => {
  for (const line of ["sh -c 'echo x > .trickster/approvals.json'", "node -e \"writeFileSync('.trickster/profile.json','')\"",
    "echo \"$(date)\" sh .trickster/approvals.json"]) {
    const text = said(line);
    assert.match(text, kept("(?:approvals|profile)\\.json"), line);
    assert.doesNotMatch(text, /script|run it|<file>/, line);
  }
});

// the saved rule holds no word of the command, so it speaks of both protected files
test("refusal-line: the saved rule of a protected file names trickster's own files and the way for another one", () => {
  const { gate } = require("../../scripts/hooks/git-flags");
  const done = gate({ tool_name: "Bash", tool_input: { command: "sh -c 'echo x > src/userprofile.json'" } });
  assert.equal(done.rule, "trickster's own approvals.json and profile.json change only through their own command or by the user; another file of that name: the Write or Edit tool; reading: the Read tool");
});

const BUDGET = { TRICKSTER_GIT_FLAGS_BUDGET_MS: "1" };
test("refuses a line the check can't finish within its budget: many items, a long runner body, deep substitutions", { timeout: 60000 }, () => {
  let deep = "date";
  for (let i = 0; i < 40; i += 1) deep = `echo "$(${deep})"`;
  const lines = { "many items": Array(2000).fill("echo a").join("; "), "a long runner body": `sh -c '${"echo a; ".repeat(2000)}'`, "deep substitutions": deep };
  for (const [kind, line] of Object.entries(lines)) {
    const done = run(line, "Bash", false, BUDGET);
    assert.equal(done.code, 2, `${kind}: should refuse over budget (stderr: ${done.stderr})`);
    assert.match(done.stderr, /too complex to check within its time budget; run each git command as its own call/, kind);
  }
});

test("passes a 10 000-character ordinary line within the real budget", { timeout: 30000 }, () => {
  const line = "git log --oneline -n 5 && npm test && ls -la src; ".repeat(200).slice(0, 10000) + "echo done";
  const done = run(line, "Bash");
  assert.equal(done.code, 0, `a 10 000-character line passes (stderr: ${done.stderr})`);
});

// #391 fix round 1 (security review at ba7106e): forms the base refused that the redesign let through
test("refuses a runner behind a redirect, in a case branch or in a function body", { timeout: 90000 }, () => {
  refusesAll([">/dev/null sh -c 'git push --no-verify'", "2>/dev/null sh -c 'git push --no-verify'", "> out.txt sh -c 'git push'",
    "case x in x) sh -c 'git commit -n';; esac", "f() { sh -c 'git commit -n'; }; f"], "Bash", nested("git", "sh"));
  refusesAll([">out.txt bash -c 'git commit -n'"], "Bash", nested("git", "bash"));
});

test("refuses a runner whose name is written with an escape", { timeout: 60000 }, () => {
  refusesAll(["ie`x 'git commit -n'"], "PowerShell", nested("git", "iex"));
  refusesAll(["pw`sh -c 'git push --no-verify'"], "PowerShell", nested("git", "pwsh"));
  refusesAll(["ev\\al 'git commit -n'"], "Bash", nested("git", "eval"));
});

test("refuses an interpreter's or env's code option in a cluster or abbreviated, and -EncodedCommand after a dash variant", { timeout: 120000 }, () => {
  refusesAll(["node -pe \"require('child_process').execSync('git push --no-verify')\""], "Bash", coded("git", "node"));
  refusesAll(["perl -le 'system(\"git push --no-verify\")'"], "Bash", coded("git", "perl"));
  refusesAll(["python3 -Bc \"import os; os.system('git commit -n')\""], "Bash", coded("git", "python3"));
  refusesAll(["env -iS 'git commit -n'", "env --spl='git push --no-verify'"], "Bash", nested("git", "env"));
  refusesAll(["–", "—", "―"].map((dash) => `pwsh ${dash}ec ZwBpAHQA`), "PowerShell", /-EncodedCommand can't be checked/);
});

test("answers a megabyte line of alternating wrappers within its budget instead of running on", { timeout: 60000 }, () => {
  const line = "sudo nohup ".repeat(120000) + "git commit -n -m x";
  const done = run(line, "Bash", false, BUDGET); // 1 ms, below the line's read time on any machine: the budget fires
  assert.equal(done.code, 2, `refused, not timed out (stderr: ${done.stderr.slice(0, 200)})`);
  assert.match(done.stderr, /git-flags: command too complex to check within its time budget; run each git command as its own call/, "the budget fired");
  assert.doesNotMatch(done.stderr, /-n skips git hooks/, "the budget message only");
});

// #391 fix round 2 (security review at be12773): a guarded command glued to the runner's option by a quote or backtick
test("refuses a guarded command glued to a runner's option by a quote or a backtick", { timeout: 120000 }, () => {
  refusesAll(["env -S'git push --no-verify'", "env -iS'git commit -n'"], "Bash", nested("git", "env"));
  refusesAll(["perl -e'`git push --no-verify`'"], "Bash", coded("git", "perl"));
  refusesAll(["ruby -e'`git push --no-verify`'"], "Bash", coded("git", "ruby"));
  refusesAll(["node -e'require(\"child_process\").execSync(\"git commit -n\")'"], "Bash", coded("git", "node"));
  refusesAll(["python -c'import os; os.system(\"git push\")'"], "Bash", coded("git", "python"));
  refusesAll(["sh -c'git commit -n'"], "Bash", nested("git", "sh"));
  refusesAll(["pwsh -c'git push --no-verify'"], "PowerShell", nested("git", "pwsh"));
});

test("passes an option glued to nothing guarded: node -v, perl -Mstrict -we, git log HEAD^", { timeout: 60000 }, () => {
  allowsAll(["node -v", "perl -Mstrict -we 'print 1'", "git log HEAD^"], "Bash");
  allowsAll(["git log HEAD^"], "PowerShell");
});

// #391 fix round 3 (card review at 39430f4): a case pattern's ) inside $(…) ends the pattern, not the substitution
test("refuses a runner after a case pattern inside a command substitution", { timeout: 120000 }, () => {
  refusesAll([
    "$(case x in x) sh -c 'git push --no-verify';; esac)",
    "x=$(case a in a) bash -c 'git commit -n -m y';; esac)",
    "echo $( (true) ; case y in y) sh -c 'git commit -n';; esac)",
    "echo \"$(case x in x) sh -c 'git push --no-verify';; esac)\"",
    // fix round 4 (security review at 67ff9bf): case anywhere in the substitution, esac only as a whole word
    "echo $(if false; then :; else case x in x) sh -c 'git push --no-verify';; esac; fi)",
    "$(if ! case x in x) sh -c 'git push --no-verify';; esac; then :; fi)",
    "echo $(while ! case x in x) sh -c 'git push --no-verify';; esac; do break; done)",
    "echo $(time case x in x) sh -c 'git push --no-verify';; esac)",
    "echo $({ case x in x) sh -c 'git push --no-verify';; esac; })",
    "echo $(f() { case x in x) sh -c 'git push --no-verify';; esac; }; f)",
    "echo $(case x in y) esacx;; x) sh -c 'git push --no-verify';; esac)",
  ], "Bash", nested("git", "(?:sh|bash)"));
});

// #391 fix round 5 (spec Decision 3, security review at 776b527): a line holding $( or a backtick is read once more
// as one flat scope, so no grammar inside a substitution can hide a runner call later on the line
const PUSH = "sh -c 'git push --no-verify'";
test("refuses a runner on a line with a substitution, whatever grammar the substitution holds", { timeout: 180000 }, () => {
  refusesAll([
    `echo "$(echo case x)" ; ${PUSH}`, // case
    `echo "$(echo case x)" ; ${PUSH} ; echo "; esac )"`,
    `git log --grep "$(echo use case )" ; eval 'git push --no-verify'`,
    `echo "$(true # )\n${PUSH})"`, // a # comment
    `echo "$(echo hi # ; case x\n)" ; ${PUSH}`,
    `echo "$({ echo case x; })" ; ${PUSH}`, // { }
    `echo "$(f() { echo case x; }; f)" ; ${PUSH}`, // a function body
    `echo "$(if true; then echo case x; fi)" ; eval 'git push --no-verify'`, // if / while
    `echo "$(while false; do echo case x; done)" ; ${PUSH}`,
    `echo "$(echo "it's" case x)" ; ${PUSH}`, // quotes inside the substitution
    `echo "\`echo \\"$(echo case x)\\"\`" ; ${PUSH}`, // the backtick form
    // a heredoc opener inside the substitution must not strip the runner line after it
    `echo "$(true # <<EOF\n)"\n${PUSH}\nEOF`,
    `x=$(cat <<EOF\nhi\nEOF)\n${PUSH}`,
    `echo $((1<<EOF\n))\n${PUSH}\nEOF`,
    `echo \`true # <<EOF\n\`\n${PUSH}\nEOF`,
    // security review at 8b64aa0: a << in quotes or a <<< is no heredoc opener, so no body is stripped
    `echo '<<EOF' "$(true # )\n${PUSH})"\nEOF=1`,
    `echo "<<EOF $(true # )\n${PUSH})"\nEOF=1`,
    `cat <<<EOF "$(true # )\n${PUSH})"\nEOF=1`,
    // a commit message naming a runner call and a trigger word is refused (use git commit -F <file>)
    `git commit -m "$(cat <<'EOF'\nrun ${PUSH}\nEOF\n)"`,
  ], "Bash", nested("git", "(?:sh|eval)"));
});

test("passes a line with a substitution and no runner call (Decision 3, kept passing)", { timeout: 60000 }, () => {
  allowsAll(["git status", 'cd "$(git rev-parse --show-toplevel)"', 'cd "$(git rev-parse --show-toplevel)" && node --test x',
    "git commit -m \"$(cat <<'EOF'\nfix: the case x in x) branch; esac, a $(y) and a # note\nEOF\n)\"",
    "git add . && git commit -m \"$(cat <<'EOF'\nmsg\nEOF\n)\" && git push"], "Bash");
  allowsAll(["git add .; git commit -m \"a`nb\""], "PowerShell");
});
