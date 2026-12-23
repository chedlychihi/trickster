<!-- template: spec -->
# git-flags: refuse what it can't read plainly (#391 redesign)

Bug fix, risky route (a PreToolUse safety hook). Five security rounds on #388/#391 each closed bypasses and opened
new ones by unwrapping deeper: `xargs -I`, `sh -c '{}'`, `$(…)` in double quotes, unclear wrapper options, and a
long nested command that runs the hook past Claude Code's 15 s timeout (a timed-out hook does not block). The owner
chose (01-12) to stop parsing deeper and refuse instead.

## Owner answers (01-12)

1. A guarded command reached through anything the hook cannot read plainly is refused, naming the plain form.
2. One time budget per check; over budget refuses.

## Behaviour

- Guarded: `git` with a subcommand in `GUARDED` (commit, push, merge, rebase, am, cherry-pick), `git stash`, the gh
  merge forms and a subagent's `trickster setup`, as today. Which of these also trigger the nesting rule: Decision 1
  (the trigger words below).
- Plain = the guarded command is a top-level command of the line (after today's `;`, `&&`, `||`, `|`, newline split)
  with at most the wrappers Claude Code itself strips (`time`, `nohup`, `timeout N`, `nice`, `env` with plain
  `NAME=value`, `stdbuf`, `command`) and no unclear option on them. Plain commands are checked as today (the flags,
  hooksPath, config env, approvals file writes). Today's `RUNNERS` other than `.` (`sudo`, `exec`,
  `Invoke-Command`/`icm`, `Start-Job`, `ForEach-Object`/`%`) and PowerShell script blocks (`& { … }`, `{ … }`,
  `if (…) { … }`, `. { … }`) stay in this group: their command is read as today and gets the plain checks (the
  `WRAPPERS` cases in test/setup-install.test.js keep their outcome).
- Trigger words, matched in a construct's scope (below), case-insensitive:
  - guarded program names (Decision 1, c with d), each with its condition on the same scope:
    - `git`, `git.exe`: only beside a guarded subcommand word (`commit`, `push`, `merge`, `rebase`, `am`,
      `cherry-pick`, `stash`, `config`), `-c`, `--config-env` or `alias`, or when the git word is not literal (split
      by quotes or escapes: `g""it`, `g\it`, ``g`it``, `g^it`). So `bash -c 'git status'`, `wsl git log`,
      `ssh host git pull`, `node -e "execSync('git rev-parse HEAD')"` and `git branch --merged | xargs git branch -d`
      pass;
    - `gh`, `gh.exe`: only beside `merge`, `api` or `alias` (`sh -c 'gh pr view 5'` passes);
    - `trickster`, `trickster.cmd`, `trickster.ps1`, `trickster.js`: always, for every session (the main
      conversation too: `sh -c 'trickster story list'` refuses; one plain re-run).
  - Tokens: two readings of the scope text, both used. Reading 1 removes `'` `"` `` ` `` `^`; reading 2 also removes
    `\`. Each reading is split on every character other than letters, digits and `. _ - / \`. A token matches when
    its basename (after the last `/` or `\`; reading 1) or the whole token (reading 2) is a trigger word. A path
    segment never matches (`C:\x\trickster-wt\a.js` does not; `C:\Git\bin\git.exe` does, by its basename). So
    `g""it`, `g\it`, PowerShell ``g`it``, cmd `g^it`, `G=git`, `os.system('git push')` and
    `execSync("git",["commit","-n"])` match.
  - `approvals.json` anywhere in the scope text after the same removals (both readings).
- Runners: a call whose program (basename, `.exe` dropped, case-insensitive) is one of:
  - shells, any options: `sh`, `bash`, `zsh`, `dash`, `ksh`, `fish`, `csh`, `tcsh`, `ash`, `mksh`, `busybox`;
    so `-c`, `-lc`, `-xc`, `-s`, a script on stdin are all covered;
  - `cmd` (any of `/c`, `/k`, `/r`, glued or not); `powershell`, `pwsh`, any options or a bare first argument (it is
    `-Command`), so `-Com`, `-c` and the other prefixes need no list;
  - `eval`, `source`, `.` (the same as `source`), `xargs` (any options), `find` with `-exec`, `-execdir`, `-ok` or
    `-okdir`, `env` with `-S` or `--split-string`, `Invoke-Expression`/`iex`;
  - interpreters `node`, `python`, `python3`, `py`, `perl`, `ruby`, scoped to the value of `-e`, `-c`, `-p`,
    `--eval`, `--print`, their stdin and a heredoc fed to them (a script run by name is not read; python is also
    refused by the no-python hook);
  - remote and process starters: `wsl`, `ssh`, `Start-Process`/`saps`, cmd's `start`;
  - shells started from inside other commands, scoped to that value: `git rebase` `-x`/`--exec` value; a git alias
    whose value starts with `!` (`git -c alias.<name>=!…`, `git config alias.<name> '!…'`); PowerShell
    `[scriptblock]::Create(…)` and `.InvokeCommand.InvokeScript(…)` arguments.
- Scope of a runner call: its own arguments (or the value named above), the heredoc or here-string (`<<`, `<<<`,
  PowerShell `@"…"@`, `@'…'@`) fed to it, and, for the commands before it in its pipeline, their arguments (not their
  program names) and the heredocs and here-strings fed to them. Upstream data is read only (Decision 1 d) for runners
  that run their stdin as code (a shell with no `-c` or with `-s`, `iex`, `pwsh -`, `.`/`source` of `/dev/stdin`)
  and for `xargs` with a replace option (`-I`, `-i`, `--replace`) or a runner as its command. So
  `echo 'git commit -n' | sh`, `cat <<'EOF' | sh` with `git commit -n` in the body and `@'…'@ | iex` are in scope;
  `git diff --name-only | xargs node --check` is not (git is a program upstream, not data), nor
  `grep -rl git docs | xargs rm`. A file fed with `<` or run by name is not read.
- Kept outcomes: a refusal today's tests pin keeps its outcome even where d's word list alone would let it pass:
  `bash -c "git diff --output=o.txt"` (`--output` beside a nested git), `echo commit -n | xargs git` (xargs feeding a
  git with no literal subcommand) and `echo a | xargs -I{} bash -c 'git {}'` (xargs's replace string inside a nested
  git call) are refused.
- Refused (exit 2) when a runner call's scope holds a trigger word. Message: `git-flags: <word> reached through
  <runner> can't be checked; run it as a plain command: <word> …`.
- Substitutions `$(…)`, backticks, `<(…)`, `>(…)`, PowerShell `$(…)`: read level by level, each body as a plain
  command line with the plain checks (so `echo "$(git commit --no-verify)"` refuses by the flag check); the budget
  bounds the depth. A substitution is never refused for nesting itself; only a runner call inside it is. A heredoc or
  here-string body not fed to a runner (directly or upstream) is data (parse already skips it: shell-traps.js). So
  `cd "$(git rev-parse --show-toplevel)"`, `cd "$(dirname "$(git rev-parse --git-dir)")"` and Claude Code's own
  commit form `git commit -m "$(cat <<'EOF' … EOF\n)"` pass, also when the message says git.
- A wrapper with an option the hook does not know (today's `UNCLEAR`) before a guarded command: refused, as today.
  A flag seen as written is named first (`env --u gh git commit -n` names `-n`); else the message says `git-flags: a
  wrapper option that is abbreviated or clustered can't be checked and may hide a flag that skips git hooks; write it
  in full`.
- `powershell`/`pwsh` with `-EncodedCommand` or any prefix of it (`-e`, `-ec`, `-en`, `-enc`, …; `/` as well as
  `-`) is always refused, whatever else the line holds: the payload is not decoded. `-ex`, `-exec`, `-ep`
  (-ExecutionPolicy) are not prefixes and pass. Message: `git-flags: -EncodedCommand can't be checked; run the
  command as plain text`.
- A line whose runner scopes hold no trigger word is never refused for nesting (`sh -c 'npm test'` passes).
- Time budget: 2 s for the whole check (`BUDGET_MS`, a constant, not config). The clock starts at the hook child's
  start (`performance.now()` on git-flags.js's first line, after hooks/pinned.js has hashed the pinned copy and
  started it) and is checked inside every loop: per split item, per token, per body read, per substitution level.
  Over budget → exit 2 with `git-flags: command too complex to check; split it`.
- Deleted, not kept: `MAX_READINGS` (its readings came only from the `pastOptions` forks this change deletes), the
  deep unwrapping of `sh -c` bodies, `xargsReplace`, the two-way reading of unclear options. Both hook files stay
  under 260 lines.

## Known limits

git-flags is a best-effort speed bump (Decision 2): the merge gate, which re-runs the checks on the PR head, is the
real gate. A new nesting form found later goes on this list, not into a deeper reading.

- A nested read-only git, `gh` without merge/api/alias, and data piped into a plain `xargs` are not read (Decision 1
  d): `bash -c 'git status'`, `sh -c 'gh pr view'`, `grep -rl git docs | xargs rm` pass.
- A script file run by name or fed with `<` (`sh < f`, `bash f.sh`, `cat f | sh`, `node x.js`) is not read.
- A variable or substitution in the command position (`G=git; $G commit -n` at the top level) is not caught, as today
  (git-flags.js Known limits); a later story.
- A word check never beats string building: `'gi'+'t'` in an interpreter, base64, bash `$'\x67it'`.
- A glob in the command name: `sh -c '/usr/bin/gi? commit -n'`. This and `$'\x67it'` are holes at the top level today
  too.
- False refusals of the substitution backstop (Decision 3, accepted: fail closed): a line holding `$(` or a backtick
  that also holds a runner name anywhere and a trigger word anywhere is refused, whether or not the runner runs the
  guarded command: `eval "$(ssh-agent -s)" && git push`, `node -e … && git commit -m "$(…)"`,
  `git rebase -x 'npm test' $(…)`, `git add . src && git commit -m "$(…)"` (a `.` with a word after it is a runner).
  A commit message (a heredoc body) that names a runner call and a trigger word is refused too, e.g. a body with
  `sh -c` and `git push`: write it with `git commit -F <file>`.
- Fix round 1 security review (owner: best effort, the runner set is not widened):
  - quote desync (a `'` in a comment, a `$'\''` text, a quoted heredoc word, a false heredoc end) is read since #1200: the line is judged once more by the shell's own rules (`docs/specs/guards-judge-what-runs.md`, value 2);
  - git starting a shell itself: `git -c core.pager='…' log`, `-c core.fsmonitor=…`, `GIT_PAGER=… git log`,
    `git submodule foreach '…'`, `git bisect run sh -c '…'`;
  - runners outside the set: `awk 'BEGIN{system("…")}'`, `sed '1e …'`, `script -qc`, `watch`, `su -c`, `flock -c`,
    `npm exec -c` / `npx -c`;
  - command-position words the program search does not skip: `function f { sh -c …; }`, `builtin eval '…'`,
    `coproc sh -c …`, PowerShell `try { sh -c … }` and `$x = bash -c '…'`.

## Tests (failing first; journeys through the hook's stdin, like today's git-flags tests)

- Refused for nesting, each with the message naming its runner:
  - shells: `sh -c 'git commit --no-verify'`, `bash -c "git push"`, `bash -lc 'git commit -n'`, `bash -xc 'git push'`,
    `fish -c 'git commit -n'`, `csh -c 'git push'`, `busybox sh -c 'git commit -n'`, `sh -c 'G=git; $G commit -n'`;
  - stdin: `echo 'git commit -n' | sh`, `bash <<EOF` with `git push --no-verify` in the body, `bash -s <<< 'git
    commit -n'`, `'git commit -n' | iex`, `'git commit -n' | pwsh -`;
  - heredoc upstream: `cat <<'EOF' | sh` with `git commit -n` in the body, `cat <<< 'git push' | bash`,
    PowerShell `@'` / `git commit -n` / `'@ | iex`;
  - dot: `. <(echo git commit -n)`, `. /dev/stdin <<< 'git commit -n'`;
  - quote and escape splits: `sh -c 'g""it commit -n'`, `bash -c "g\it push --no-verify"`, ``pwsh -c "g`it commit
    -n"``, `cmd /c g^it commit -n`;
  - Windows: `cmd /c "git push"`, `cmd /k git commit -n`, `cmd /r git push`, `powershell "git commit -n"`,
    `pwsh -Com "git push --no-verify"`, `pwsh -Command "git push --no-verify"`;
  - interpreters: `node -e "require('child_process').execSync('git commit -n')"`,
    `node -e 'execSync("git",["commit","-n"])'`, `python -c "import os; os.system('git push')"`,
    `perl -e 'system("git push")'`, `sh -c 'node bin/trickster.js setup'` (main conversation and subagent);
  - gh and trickster (Decision 1 c): `sh -c 'gh pr merge 5'`, `bash -c 'gh api repos/o/r/pulls/5/merge -X PUT'`,
    `sh -c 'gh alias set mm "pr merge"'`, `sh -c 'trickster story list'` in the main conversation;
  - in-command shells: `git rebase -x 'git commit --amend --no-verify' main`, `git rebase --exec 'git push' main`,
    `git -c alias.ci='!git commit -n' ci`, `git config alias.x '!git push --no-verify'`,
    `[scriptblock]::Create('git commit -n').Invoke()`, `$ExecutionContext.InvokeCommand.InvokeScript('git push')`;
  - others: `eval "git commit -n"`, `source <(echo git push)`, `echo x | xargs git commit`, `xargs -I {} sh -c '{}'`
    fed `git commit -n`, `find . -exec git commit \;`, `env -S 'git commit -n'`, `wsl git commit -n`,
    `ssh host git push`, `Start-Process git -ArgumentList 'commit -n'`, `iex 'git commit -n'`;
  - inside a substitution: `echo "$(sh -c 'git commit -m x')"`;
  - a wrapper with an unknown option before `git commit`.
- Refused, approvals file, one per runner kind: `sh -c 'echo x > .trickster/approvals.json'`, `cmd /c copy x
  .trickster\approvals.json`, `pwsh -c "Set-Content .trickster/approvals.json x"`, `echo x | xargs -I{} sh -c 'echo {}
  > .trickster/approvals.json'`, `node -e "require('fs').writeFileSync('.trickster/approvals.json','')"`,
  `eval 'echo x > .trickster/approvals.json'`.
- Refused, encoded: `pwsh -EncodedCommand ZwBpAHQA`, `pwsh -ec ZwBpAHQA; git status`, `powershell -enc X`,
  `powershell /e X`.
- Refused by the plain checks one level or more down: `echo "$(git commit --no-verify)"`,
  ``echo `git push --no-verify` ``, `echo "$(echo "$(git push --no-verify)")"`.
- Passes:
  - `sh -c 'npm test'`, `bash script.sh`, `pwsh -File build.ps1`, `xargs rm < list`, `echo "$(date)"`,
    `git diff --name-only | xargs node --check`, `node --test test/x.test.js`, `node bin/x.js`,
    `git rebase -x 'npm test' main`;
  - read-only nested git and gh (Decision 1 d): `git branch --merged | xargs git branch -d`, `bash -c 'git status'`,
    `wsl git log`, `ssh host git pull`, `node -e "execSync('git rev-parse HEAD')"`, `grep -rl git docs | xargs rm`,
    `sh -c 'gh pr view 5'`;
  - `pwsh -ExecutionPolicy Bypass -File x.ps1`, `powershell -ep bypass -File x.ps1`, `powershell -ex bypass -File
    x.ps1`;
  - `cd "$(git rev-parse --show-toplevel)"`, `cd "$(dirname "$(git rev-parse --git-dir)")"`,
    `git log $(git merge-base HEAD origin/main)..`, PowerShell `"$(git branch --show-current)"`,
    `` echo `git rev-parse HEAD` ``;
  - `git commit -m "$(cat <<'EOF'` / `fix git-flags: sh -c git push` / `EOF` / `)"` (Claude Code's commit form with git
    in the message);
  - a line with an absolute path holding `trickster` as a segment: `find C:/x/trickster-wt -name '*.js' -exec node
    --check {} \;`, `ls C:/x/trickster-wt | xargs echo`;
  - plain `git commit -m "x"`, `timeout 5 git status`, a commit message that contains `sh -c git` inside `-m "…"`.
- Plain checks unchanged: today's refusals of `--no-verify`, hooksPath, config env, approvals writes still refuse;
  the `WRAPPERS` cases for `RUNNERS` and script blocks keep their outcome (the `. { … }` case now refuses by the
  runner rule).
- Budget: a generated line that takes longer than the budget (test seam `TRICKSTER_GIT_FLAGS_BUDGET_MS=1`) refuses
  with the "too complex" line, once with many split items, once with one long runner body and once with deeply
  nested substitutions; the real budget finishes a 10 000-character ordinary line well under it.
- The #388 and #391 regression tests that expected a deep reading to pass or refuse: each either keeps its outcome
  or now refuses by the nesting rule; a test that expected a nested command to *pass* is changed only with a line in
  this spec's Status naming it.

## Decisions (owner 01-12)

1. Which programs trigger the nesting rule: c with d. Nested `gh` only beside `merge`, `api` or `alias`; nested
   `trickster` for every session; nested `git` only beside a guarded subcommand word (commit, push, merge, rebase,
   am, cherry-pick, stash, config), `-c`, `--config-env` or `alias`, or when the git word is not literal; upstream
   data read only for runners that run their stdin as code and for xargs with a replace option or a runner as its
   command (Behaviour, trigger words and scope). Why: word checks stay cheap and one level; nested `gh pr view` and
   `git status` are common and safe; nobody needs `trickster` inside `sh -c`.
2. git-flags is a best-effort speed bump with the Known limits list; the merge gate (which re-runs the checks on the
   PR head) is the real gate. New nesting forms go on Known limits, not into a deeper reading.
3. Substitution backstop, fail closed (owner 01-12, after five security rounds on grammar inside `$(…)`): when the
   line, heredoc bodies included (never stripped: owner 01-12, after the security review at 8b64aa0), holds `$(` or a backtick, the whole line is read once more as one flat
   scope, with no quote, bracket, `case` or comment tracking: a runner call (the Runners set, an interpreter only with
   its code option, glued or not) anywhere plus a trigger word (with its condition) anywhere refuses with the
   plain-form message. The `case`/`esac` tracking of fix rounds 3-4 is removed. Kept passing: `git status`,
   `cd "$(git rev-parse --show-toplevel)"`, `cd "$(…)" && node --test x`, `git commit -m "$(cat <<'EOF' … EOF)"`
   with a plain body. Threats before tests: the security reviewer checks this spec and the failing tests against the
   threat classes (grammar inside `$(…)`: case, `{ }`, functions, if/while, comments, quotes inside substitutions)
   before the build; later reviews judge only against these classes and Known limits.
   Heredoc bodies are never stripped (a `<<` inside quotes or `<<<` fooled every stripper): the body is part of the flat
   scope. The `.` runner counts only with a word after it (`git add . && git commit -m "$(cat <<'EOF' …)" &&
   git push` and PowerShell ``git add .; git commit -m "a`nb"`` pass). Known false refusals (accepted):
   `eval "$(ssh-agent -s)" && git push`, `node -e … && git commit -m "$(…)"`, `git rebase -x 'npm test' $(…)`.

## Touches

`scripts/hooks/git-flags.js`, `scripts/hooks/git-flags-parse.js`, their tests; README's hook line if its wording
changes; `docs/specs/trickster.md` `## Status`. Built on branch fix/a-391-git-flags-bypasses (keeps #388's leftover
fixes already there).

## First real run

In this repo's Claude Code session: `sh -c 'git commit --no-verify -m x'` is refused with the plain-form message;
`git commit -m x` on a test branch is not; `cd "$(git rev-parse --show-toplevel)"` passes. Time one 10 000-character
line through the hook while the machine is loaded (`npm test` running): the whole hook, pinned.js included, stays
well under 15 s and the check under 2 s; the measured times go in Status.

## Status

Tests first: commit "Tests first: #391 git-flags refuses what it can't read plainly" (58 failing: 13 in the new
`test/git-flags-nested.test.js`, 7 in `test/hook-unwrap.test.js`, 38 in `test/setup-install.test.js`). The pass cases
(3 tests) already pass. `test/helpers/git-flags.js` now holds the hook runner both git-flags test files share.

Old tests changed (each keeps its outcome unless named "now refused"):
- `test/hook-unwrap.test.js`: the xargs rows (`xargs stdbuf -oL git commit -n`, `xargs -0n 1 git commit -n`, the
  "run through xargs", "xargs git with no subcommand" and "shell -c under xargs" tests) and "a nested pwsh -c or iex"
  now expect the nesting message; the `unwrap` unit case keeps `xargs -0 git status` (xargs is a runner, not a
  wrapper); the round-4 rows `env --u git sh -c 'git commit -n'` and `echo a | xargs -rI gh git commit -n` accept
  either the hook-skip or the nesting message.
- `test/setup-install.test.js`: REFUSED rows `bash -c "git commit -n -m x"`, `sh -c 'git commit --no-verify'`,
  `pwsh -Command "git commit --no-verify"` name the nesting message; the nested setup forms (`pwsh -c`, `bash -c`,
  `cmd /c` + `trickster setup --allow`) leave SETUP and are now refused for the main conversation too (it passed
  them before: Decision 1 c); the nested GH_MERGES forms and the WRAPPERS cases that are runners now (xargs,
  Invoke-Expression/iex, cmd /c /k /r, `. { … }`, pwsh/powershell/bash -c) move to NESTING with the nesting message.
- Kept unchanged, though d's word list alone would let them pass (Behaviour, Kept outcomes):
  `bash -c "git diff --output=o.txt"`, `echo commit -n | xargs git`, `echo a | xargs -I{} bash -c 'git {}'`.

Built (01-12): `scripts/hooks/git-flags-nest.js` (new) splits a line into commands and substitution bodies and judges
each runner call's scope by its trigger words; `git-flags.js` runs it first on every reading, then the plain checks on
the line and on each body; `BUDGET_MS`, `clock` and `tick` in `git-flags-parse.js`, the clock set from
`performance.now()` on the hook's first line (a stack overflow on a too-deep line also reads as over budget). Deleted:
the `sh -c`/`cmd`/`iex` body reading, `xargsReplace`, `MAX_READINGS` and the unclear-option forks; xargs left
`WRAPPERS`. A short wrapper cluster now reads as getopt reads it (`-oL` is `-o L`); only an abbreviated long option is
unclear. The 58 tests pass with no test changed. First real run and the loaded 10 000-character timing: open (main
conversation).

Fix round 1 (security review at ba7106e): commit "Tests first: #391 fix round 1 …" (4 failing tests in
`test/git-flags-nested.test.js`), then the fix. The program search skips redirect words; an unmatched `)` (a case
branch) and a `name()` head end a command; a runner name is read again without `` ` \ ^ ``; an interpreter's code
option in a cluster (`-pe`, `-le`, `-Bc`) puts every later word in scope; env's `-S` in a cluster or `--sp…`;
PowerShell options after an en dash, em dash or horizontal bar. `unwrapAt` returns an index (no copy per wrapper), so
`rawRefusal` and `refusal` are linear, and every loop there ticks the clock. The rest of the review: Known limits.

Fix round 2 (security review at be12773): commit "Tests first: #391 fix round 2 …" (1 failing test, one row per
runner), then the fix: `judge` puts a space between an option and a quote or backtick glued to it, so
`env -S'git push --no-verify'`, `perl -e'`git push`'`, `node -e'…'`, `python -c'…'`, `sh -c'…'` and `pwsh -c'…'` are
read; `node -v`, `perl -Mstrict -we` and `git log HEAD^` still pass.

Fix round 5 (Decision 3, security review at 776b527): tests first: commit "Tests first: #391 fix round 5 substitution
backstop …" (1 failing test in `test/git-flags-nested.test.js`, 11 lines that pass the hook today: the review's lines
a-e, one per threat class: case, `{ }`, a function body, if/while, a `#` comment, quotes inside the substitution, the
backtick form); the Decision 3 "Kept passing" lines pass today and stay a test. The round-3/4 lines stay as they are.
Pre-build check (c2bfc7e): 4 heredoc-opener lines (`#` before `<<`, `EOF)` terminator, `$((1<<EOF`, the backtick form) join
the refused test (all pass the hook today); `git add . && git commit -m "$(cat <<'EOF' … EOF)" && git push` and
PowerShell ``git add .; git commit -m "a`nb"`` join the pass test (pass today, guard the `.` runner).
