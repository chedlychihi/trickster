# Agent traps

Mistakes agents repeat, each with its fix. **Every role reads this first.** The orchestrator adds a line when a
mistake shows in 2 runs (rule `playbook-loop`); a line whose mistake stops for 20 runs says "(no longer seen)". A
project keeps its own traps in an override of this rule (`trickster doctor` lists it); these are the core ones.

## Traps

- `command in text`: use the Write tool for file text that names a command; shell guards read it as a command too.
- `inline script` (syntax): a heredoc or a multi-line `node -e` broke on quotes or escaping: write the script with the
  Write tool as a .js file and run it (hook shell-traps refuses the inline form).
- `sleep` (blocked): a foreground sleep is refused. An agent runs the command itself in the foreground, timeout up to 10
  minutes; a watch command (`gh pr checks <n> --watch`) is run again when the timeout ends it. The main conversation
  starts it in the background and waits for its notice, or polls a condition (until <check>; do sleep 2; done) with a
  monitor.
- `python` (blocked): no python REPL, stdin, heredoc or `-c` (hook no-python): `-m` or a script file; `node -e` for a one-liner.
- `reset-hard` (prompts): `git reset --hard origin/<b>` stops on a permission prompt in auto mode: bring the branch up
  to date with `git merge origin/<b>` (hook shell-traps prints this).
- `scratch-merge` (prompts): a scratch merge (`git merge --no-commit`) to review a branch stops on a permission prompt:
  review on the PR branch itself, in its own worktree (hook shell-traps prints this).
- `cpu-affinity` (prompts): a CPU affinity set by hand (`.ProcessorAffinity = …`, `start /affinity`) stops on a
  permission prompt: use the CPU-cap starter; it is not there yet, so say so in your report (hook shell-traps prints
  this).
- `wrong folder`: run from your own worktree with absolute paths; a missing module or repository means the wrong folder.
- `linked folder` (missing): a worktree without its `devEnv.linkDirs` junctions (e.g. `node_modules`) fails its tests:
  link them (skill `worktree`).
- `gh` (blocked): the PR hook wants the template's headings filled and `MSYS_NO_PATHCONV=1` before gh when a title
  starts with `/` (skill `pr-format`).
- `glued change` (refused): read settings with `trickster show` (it never asks); run a change as its own command.
- `paths` (wrong): comparing paths as strings fails on an 8.3 short temp folder: compare `fs.realpathSync.native`.
- `permission` (blocked): the permission system denied it: use the dedicated tool (Read, Grep, Edit) or a plainer
  command.
- `waiting stop` (noise): an agent that stopped while its own background CI watch ran woke the main conversation
  with no news: wait with `gh pr checks <n> --watch` in the foreground (a 10 min timeout, again if it ends first),
  then report once.
- `left running`: a report said "Processes left: none" while the agent's own background test run still ran: wait for
  or stop every background command you started before you report.
- `kill by pattern`: stopping "your" tests by matching command lines killed other agents' runs on the same machine:
  stop only the pids you started yourself.
- `browser` (popup): an agent's own headless Chrome with a relative `--user-data-dir` opened an error dialog on the
  owner's screen: never start a browser yourself; use `trickster shot <url> <out.png> [--width N] [--height N]`
  (headless, full page unless --height, temp profile removed, stopped by pid). No Chrome or Edge: report "screens not checked".
- `shared machine` (timeouts): a full `npm test` while other agents test gives spawn timeouts that pass alone: run only
  the files you changed; the full suite runs once, in the ship check (where GitHub checks, a hook refuses a whole run here). Name a load-only failure as such; never edit
  the test or re-run it to green.
- `new test file` (missing lane): a new test file goes into its area lane's `files` and `command` in the same commit,
  or no split lane runs it and the merge gate's audit stops it. `git add` it before a check that reads git's files, else
  that check is green while the file is in no lane.
- `spec-only PR` (refused): a spec-only PR for a feature ships under its own docs story on a `docs/` branch: the
  tests-first gate refuses a feature branch with no `Tests first` commit.
- `job log` (refused): read a failed GitHub job's log with `gh run view --job <id> --log-failed`, once the run has
  ended; a hook refuses agents the `gh api` call for it.
- `json by sed`: edit a JSON file by parse and write, never sed: one pattern can hit a second key (a lane's `files`
  beside its `command`).
- `dead pid` (flaky): a test needing a dead pid used an exited child's pid, which Windows reuses under load:
  use a pid no process can hold (a helper that checks it), never an exited child's pid.
- `load fix` (red again): a load-timing fix covers every test spawn of the same hook or probe (grep the tests), not only
  the failing one; a reviewer's "same gap elsewhere" is must-fix in that PR, never later.
- `merge from a branch`: a PR merged with a branch's own `bin/trickster.js` was judged by gate code older than the
  base's: run `trickster merge` with the pinned CLI (`.trickster/pkg/<version>/bin/trickster.js` of the main checkout).
- `slash argument` (mangled): Git Bash turns an argument starting with "/" into a Windows path, also in
  `git show origin/<base>:path`: put `MSYS_NO_PATHCONV=1` before the command, or use PowerShell.
- `CRLF` (no match): a `\n\n` match fails on a CRLF file: normalise first, or use the Edit tool.
- `$var:` (PowerShell): `"$var:"` in a string is a drive reference; write `"${var}:"`.
- `backslash` (`node -e`): in Bash, backslashes inside single quotes reach JS: use forward slashes in paths.
- `npm` (blocked): PowerShell may block npm scripts: `npm.cmd` / `npx.cmd`.
- `junction` (data loss): a recursive delete of a folder junction empties the real folder: unlink it (skill `worktree`).
