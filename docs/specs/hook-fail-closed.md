<!-- template: spec v3 -->
# Guarded commands fail closed when a safety hook did not finish (#824)

Goal: a crashed, timed-out or unreadable safety hook never lets a merge through. Today `hooks/pinned.js` refuses only
`git commit` and `git push` in those cases (`isGitWrite`, used at `refuses()` and the timeout branch); `gh pr merge` and the
`gh api` merge calls pass, and a hook child that exits 1 or crashes passes too (`return ran.status === 2 ? 2 : 0`).
Claude Code itself treats a hook that exits non-zero other than 2, or times out, as a pass; so only the stub can refuse.

## Spec values

1. Guarded command = text match in the PreToolUse command: today's `git ... commit|push`, plus `gh ... pr ... merge`, `gh alias`
   (set or import), and `gh api` text naming `merge`, `mergePullRequest` or `enablePullRequestAutoMerge`. The stub cannot read the
   branch when the gate did not finish, so it over-refuses (any branch, an echo of it too), the existing fail-closed side.
2. A guarded command is refused (exit 2, one `Blocked: ...` line naming the hook and the cause) when: the pinned copy is not
   trusted; the hook timed out (exit 124 or ETIMEDOUT); the child crashed or exited with any code other than 0 or 2, or did
   not start (`ran.error`, a signal, `status === null`); the gate loop crashed in `shell-gates` (kept, now with the wider match);
   the hook input is unreadable JSON (the raw text is matched).
3. Anything not guarded still passes with one stderr line, as today (a block on every tool call would lock the session).
4. Refusal line: `Blocked: <command kind> refused because the <hook> safety hook <timed out | crashed | did not run | could not read the call>, so it was not checked. <fix>`; the fix is the existing fixLine or "try again when the machine is less busy".
5. Timeouts stay ordered: the `bin/trickster.js` child 40 s (80 % of 50) < `pinned.js` 50 s < `hooks/hooks.json` 60 s, so the stub prints its refusal before Claude Code gives up. No change in the numbers; a test pins the order.
6. One predicate: `isGitWrite` keeps its name and exports (`shell-gates.js` uses it) and gets the wider rule; no second copy.
7. No new config key and no migration: the gate has no switch (a safety gate changes only through its own config key, never an extension).
8. The git hooks (`gitHook`, `scripts/git-guard.js`) are unchanged: they already fail closed and stay the backstop.

## Touches

`hooks/pinned.js` (isGitWrite, refuses, main's status handling), `scripts/hooks/shell-gates.js` (unreadable input),
`docs/specs/hook-timeouts.md` (its Status line: the gap closed), `test/hook-fail-closed.test.js` (new). Read only:
`bin/trickster.js` (hook spawn, exit 124), `hooks/hooks.json` (timeouts), `scripts/hooks/git-flags.js` (`ghMerge`, the exact parse the live gate uses).
Open PRs (`gh pr list`, 10-12): #350 and #385-#389 touch none of these files. Stories: #798 (git-flags config words) is another file; no overlap.

## Alternatives and non-goals

- Require the real parser (`git-flags` `ghMerge`) in the stub: rejected, the stub must work when the pinned copy is untrusted or crashed.
- Refuse every tool call on a crash: rejected, it locks the session; only guarded commands matter.
- Read the branch in the stub to refuse only protected branches: rejected, the stub has no config when the gate failed; over-refusal is retried later.
- Not in scope: git-flags parse gaps (#798), the hook timeout numbers, non-shell tools, a retry loop, a config switch.

## Design probe

Uncovered: a merge by a path the text match misses (a script file that runs the merge); the live gate has the same limit.
General form: one text predicate for every guarded write, one rule: gate did not finish, guarded text, refuse.
Wins: a busy machine or a hook bug can no longer open a merge; the refusal names its cause and the fix.
Cost: about 15 lines in `pinned.js`; an echo or grep of a merge command is refused during a crash only.
Changeability: the pattern sits in one regex; a later switch is one config key read in the stub.
Threat model: a sloppy agent, not a malicious one; the crash or timeout is an accident; the live parse and the git hooks stay the gate.

## Rollout

Plugin release only (the stub is the plugin's `hooks/pinned.js`; the pinned copy is not edited). No config key, no migration;
it takes effect after `/reload-plugins`.

## Contract

Input: a PreToolUse payload for Bash or PowerShell with `tool_input.command`.
Output: exit 2 and one `Blocked:` stderr line for a guarded command when the hook did not finish; exit 0 otherwise (a
refusing gate still exits 2 through the child). A git commit or push behaves as before, so no existing refusal changes.

## Test plan

Real child processes against a copy of this repo's stub and a fake pinned package (the `test/hook-timeouts.test.js` pattern: temp folder with spaces and non-ASCII letters, children stopped in cleanup, deadline polls, no sleeps).

1. refuses a PR merge when the hook child exits 1 (lasting)
2. refuses a `gh api` PUT to a pulls merge endpoint when the hook times out (lasting)
3. refuses a graphql `mergePullRequest` call when the pinned copy is untrusted (lasting)
4. refuses a guarded command when the hook input is not JSON but its text holds a PR merge (lasting)
5. refuses `git push` when the child is killed by a signal (lasting; today only exit 124 is covered)
6. passes `git status` and a PR view with one stderr line when the hook crashes (lasting)
7. the refusal line names the hook, the cause and the fix (lasting)
8. timeout order: child limit < `HOOK_MS` < the `hooks.json` timeout of every PreToolUse hook (lasting)
9. a `shell-gates` gate crash on a PR merge refuses (lasting)
10. a real Claude Code session shows the refusal line after a timed-out hook (transitional: the owner checks it once, then it is dropped)

Run: `node --test test/hook-fail-closed.test.js test/hook-timeouts.test.js test/hook-timeouts-attacks.test.js`.

## Status

Spec written 10-12 while the owner is asleep: every choice above is the recommended safe default. Not built; tests not written.
