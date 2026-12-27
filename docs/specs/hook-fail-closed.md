<!-- template: spec v3 -->
# Guarded commands fail closed when a safety hook did not finish (#824)

Goal: a crashed, timed-out or unreadable safety hook never lets a merge through. Today `hooks/pinned.js` refuses only
`git commit` and `git push` in those cases (`isGitWrite`, used at `refuses()` and the timeout branch); `gh pr merge` and the
`gh api` merge calls pass, and a hook child that exits 1 or crashes passes too (`return ran.status === 2 ? 2 : 0`).
Claude Code itself passes a hook that exits non-zero other than 2, or times out; so only the stub can refuse.

## Spec values

1. Guarded command = text match on the PreToolUse command after joining backslash and backtick line continuations:
   today's `git ... commit|push`; `gh` with `pr` adjacent to `merge` (`-R <repo>` / `--repo` skipped, as `ghMerge` does in
   `scripts/hooks/git-flags.js`); `gh alias` set or import naming merge; `gh api` only for a merge endpoint (`/pulls/<n>/merge`,
   POST `/merges`), `mergePullRequest` or `enablePullRequestAutoMerge`. A GET on `pulls/<n>/merge`, `gh pr create --title "fix merge"`
   and `gh pr list --search merge` are not guarded. The stub cannot read the branch when the gate failed, so any branch is refused
   (an echo of the text too), the existing fail-closed side.
2. A guarded command is refused (exit 2, one `Blocked:` line naming hook, cause and fix) in each row (since #1204 the cause
   holds the error's first line, secrets redacted):

   | Case | Refused |
   |---|---|
   | pinned copy untrusted | yes (as today for git) |
   | child timed out (exit 124 or ETIMEDOUT) | yes |
   | child exit other than 0 or 2, signal, `status` null, `ran.error` | yes |
   | stub threw in `main()` (the catch exits 0 today) or at load (exit 1, e.g. unreadable plugin.json) | yes: the catch matches the raw stdin text, hook name from argv |
   | gate loop crashed in `shell-gates` | yes (kept, wider match) |
   | input is unreadable JSON | yes, only for the PreToolUse shell hooks `shell-gates` and `fact-guard` (by name), raw text matched; never a UserPromptSubmit, SessionStart or PostToolUse payload |
   | child exit 0 or 2 | unchanged |

3. Anything not guarded passes with one stderr line, as today (refusing every call would lock the session). Since #1204 a
   subagent's shell calls and writes are refused too after a safety hook crashed or was lost (`docs/specs/crashed-guard.md`).
4. Refusal text by cause. Untrusted copy: the existing fixLine (`/trickster:update`). Crash, timeout, did not run, unreadable:
   `... so it was not checked. Run the command in your own terminal (outside Claude Code), where this hook does not run; try again when the machine is less busy`. `trickster update` and `trickster doctor` are not guarded, so they work while the hook crashes.
5. Timeout budget counts from the stub's start: `inspect()` runs before the child, so the child gets `HOOK_MS` minus the time `inspect()` took (at least 1 s), and `inspect()`'s `git rev-parse` gets a 10 s timeout. The order child (80 % of the stub's limit) < stub (50 s) < `hooks/hooks.json` (60 s) holds end to end; the numbers stay.
6. One predicate: `isGitWrite` keeps its name and exports (`shell-gates.js` uses it) and gets the wider rule; no second copy.
7. No new config key, no bypass and no migration (a safety gate changes only through its own config key, never an extension).
8. The git hooks (`gitHook`, `scripts/git-guard.js`) are unchanged: they already fail closed and stay the backstop.

## Touches

`hooks/pinned.js` (isGitWrite, refuses, main's status handling, the catch, inspect's git timeout, the spawn timeout),
`scripts/hooks/shell-gates.js` (unreadable input), `test/hook-fail-closed.test.js` (new),
`trickster.config.json` (the new test joins both lane lists that hold `test/hook-timeouts.test.js`, same commit).
Old tests to change: `test/hook-timeouts.test.js` "unreadable input ... pass" (asserts exit 0 on `not json` for shell-gates);
`test/hook-timeouts-attacks.test.js` B1 (a timeout lets any other command pass: still true, the merge case is added);
`test/phase1-hooks.test.js` (a post-tool hook never blocks: must stay green). Read only: `bin/trickster.js`, `hooks/hooks.json`, `git-flags.js`.
In flight: #825 [Speed] (every hook call hashes the whole pinned package; edits `hooks/pinned.js` `inspect`/`hashDir`/the spawn): merge order matters, the later branch rebases; this spec touches `inspect` only for its git timeout. Open PRs #350, #385-#389 touch none of these files; #798 is another file.

## Alternatives and non-goals

- Require the real parser (`ghMerge`) in the stub: rejected, the stub must work when the pinned copy is untrusted or crashed.
- Refuse every tool call on a crash: rejected, it locks the session.
- Read the branch in the stub: rejected, the stub has no config when the gate failed.
- Not in scope: git-flags parse gaps (#798), faster `inspect` (#825), non-shell tools, a retry loop, a config switch.

## Design probe

Uncovered: a merge run from a script file is missed by the text match; not included, the live gate has the same limit.
General form: one text predicate for every guarded write; rule: gate did not finish and guarded text, then refuse.
Wins: a busy machine or a hook bug can no longer open a merge; the refusal names its cause and the way out.
Cost: about 25 lines in `pinned.js`; a guarded-looking echo is refused during a crash only.
Changeability: the pattern sits in one regex; a later switch is one config key read in the stub.
Threat model: a sloppy agent, not a malicious one; the crash or timeout is an accident; the live parse and git hooks stay the gate.

## Rollout

Plugin release only (the stub is the plugin's `hooks/pinned.js`; the pinned copy is not edited); no key, no migration; it works
after `/reload-plugins`. Recovery while a hook crashes for good: the owner's own terminal runs the commit, push or merge (plugin
hooks do not run there; the git hooks still do), `trickster update` and `trickster doctor` work in the session; the refusal says so.

## Contract

Input: a PreToolUse payload for Bash or PowerShell with `tool_input.command`.
Output: exit 2 and one `Blocked:` stderr line for a guarded command when the hook did not finish; exit 0 otherwise (a
refusing gate still exits 2 through the child). Git commit and push behave as before.

## Test plan

Real child processes on a copy of the stub and a fake pinned package (the `test/hook-timeouts-attacks.test.js` pattern: temp folder with spaces and non-ASCII letters, children stopped in cleanup, deadline polls). The fake package's `bin/trickster.js` is a small node script that exits 1, exits 124, kills itself (`process.kill(process.pid)`: a signal on Linux, status 1 on Windows, so assert refusal, not the status) or hangs; `ran.error` is simulated by a fake that cannot start (a `bin` that is a folder) where the platform gives an error, else by a unit call of the status handler.

1. refuses a PR merge when the hook child exits 1 (lasting)
2. refuses a `gh api` PUT to a pulls merge endpoint when the hook times out (lasting)
3. refuses a graphql `mergePullRequest` call when the pinned copy is untrusted (lasting)
4. refuses a PR merge when the child exits 124 and when it kills itself (lasting)
5. refuses a merge when the stub throws in `main()` and at load (lasting)
6. refuses a merge in unreadable input for `shell-gates` and `fact-guard`; a UserPromptSubmit or PostToolUse payload naming a merge passes (lasting)
7. refuses a continued `gh pr \` newline `merge 5`, `cd x; gh pr merge 5`, `gh -R o/r pr merge 5` and `& gh.exe pr merge 5` during a crash (lasting)
8. passes `gh pr create --title "fix merge"`, `gh pr list --search merge` and a GET on `pulls/5/merge` with one stderr line during a crash (lasting)
9. passes `git status` with one stderr line, and exit 0 and 2 of the child stay unchanged (lasting)
10. the refusal names hook, cause and the own-terminal way out; `trickster update` and `trickster doctor` pass while the hook crashes (lasting)
11. budget: with a slow `inspect()` the child's limit shrinks and the refusal still prints before 60 s; the child limit is read by running bin with `TRICKSTER_HOOK_TIMEOUT_MS=1000` (800 ms), not duplicated from `hooks.json` checks (lasting)
12. a `shell-gates` gate crash on a PR merge refuses (lasting)
13. a real Claude Code session shows the refusal line after a timed-out hook (transitional: the owner checks it once, then dropped)

Run: `node --test test/hook-fail-closed.test.js test/hook-timeouts.test.js test/hook-timeouts-attacks.test.js test/phase1-hooks.test.js`.

## Status

Built (10-12, #824): `hooks/pinned.js` (`isGitWrite` widened, the exit table in `main()` and its catch, a load error held, the budget from the stub's start, `git rev-parse` bounded at 10 s, the child's stderr held so a crash is one line) and `scripts/hooks/shell-gates.js` (unreadable input, gate crash). Test plan 13 (a real session shows the refusal line) is the owner's one live look, not done.
Review rounds 1 and 2: every text the stub prints that carries a child's or an error's words (the child's last stderr line, `state.problem` for stderr, `Blocked:` and the SessionStart context, the git hook's refusals, a crash message, a bad hook name, a shell-gates gate crash) is printable ASCII through one `ascii()` helper (replace first, cut second), the child's line quoted `(child said: "...")`; a plugin.json that is not an object is a load error.
Later (they pass only during a failure; the live `ghMerge` parse stays the gate): quoted-form evasions of the text match, unreadable stdin, the Windows tree kill of a hook's grandchildren, and a real `ran.error` case (the stub spawns `process.execPath` with no seam, so a test cannot make the spawn itself fail; the folder case proves exit 1 only).
