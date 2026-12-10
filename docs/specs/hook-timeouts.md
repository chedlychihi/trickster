<!-- template: spec -->
# Hook timeouts: a safety hook that times out lets the action through unchecked (#410)

## Spec values

Bug fix. Under load (a merge train and 5 agents), Claude Code printed "A hook didn't answer in time" three times and ran the action unchecked.
- `hooks/hooks.json` runs one combined `shell-gates` hook for Bash|PowerShell PreToolUse (pr-format, no-python, shell-traps and git-flags in one node start, first refusal wins, their messages kept); every safety (PreToolUse) hook has a 60 s timeout; story-state and known-errors stay 10 s (not gates). The git hooks stay the backstop.
- A reviewer's APPROVED verdict with a full sha that matches the story's PR head writes the `approved` fact also after the story reached Waiting merge, even when the local branch moved on; a short sha prints a visible refusal line (the full sha is needed) on the stop hook's stderr.
- Tests: test/hook-timeouts.test.js, test/hook-timeouts-attacks.test.js, test/journeys/hook-timeouts-verdict.test.js, test/journeys/hook-timeouts-late.test.js.

## Attacks (security spec pass, owner decision 01-12: all taken)

- Order and bounds: gates run git-flags first, then no-python, shell-traps, pr-format last; pr-format reads a `--body-file` only when it is a regular file under 1 MB (`readBody(cwd, file)` → text or null); a path starting with `\\` or `//` (UNC and device names: a named pipe never ends, SMB sends the user's NTLM hash) is null before any stat, so a pipe `--body-file` alone exits 0 within 20 s. A hung gate must never let a later `git commit --no-verify` through.
- One process, one try/catch per gate: `runGates(input, gates, { err, out })` (gates `{ name, check(input) → { code, message, context } }`) returns 2 only when a gate refused; a throw writes one stderr line naming the gate and the loop goes on; stdin is read and parsed once; no `child_process`; `process.exitCode`, never `process.exit()`.
- Output: a prompting trap (reset-hard, scratch-merge, cpu-affinity) never ends the loop; stdout is at most one JSON object, only on exit 0, never a `permissionDecision` or `decision`; on exit 2 stderr only.
- Every input field reaches the gates: `agent_id` (a subagent's `trickster setup` is refused), `cwd`, `run_in_background`, an absent `tool_name`.
- hooks/pinned.js spawns the hook with a 50 s timeout (`TRICKSTER_HOOK_TIMEOUT_MS` shortens it in tests); on a timeout a git commit or push is refused (exit 2), any other action passes with one stderr line naming the hook; bin/trickster.js's spawn is bounded too.
- Late verdict: after Waiting merge (stage merge, a non-forced `pr` fact) the report's full sha must equal the PR head read live with `gh pr view <n> --json headRefOid,headRefName,state` (n matches `^[1-9]\d*$`, argument array, 8 s timeout): the PR is open and its branch is the story's branch. Else no approved fact, a finding; gh failing at Waiting merge: an APPROVED writes nothing; a CHANGES/BLOCKED writes its fail-closed fact at the reported full sha and at the local head; one stderr line names gh, exit 0. A short sha prints the full-sha line. Risky route: both verdict facts are written at the PR head. Before Waiting merge the old rule (local head) stays.
- Known limit, not a fix round: a non-risky `approved` fact carries no sha. gh down, a CHANGES naming a wrong sha while the local branch is ahead of the unknown PR head P: the earlier APPROVED at P stands; once GitHub answers, merge passes P unless the branch is pushed first, so the reviewer re-runs when GitHub is back.

## Test plan

Built with the spec: `test/hook-timeouts.test.js` and `test/hook-timeouts-attacks.test.js`; the widened behaviour (#824) is in `test/hook-fail-closed.test.js`.

## Status

Built (01-12, #410): `scripts/hooks/shell-gates.js` runs git-flags, no-python, shell-traps and pr-format (each exports `gate(input)`) in one node start; every PreToolUse hook has 60 s in `hooks/hooks.json`; `hooks/pinned.js` times a hook out at 50 s (`TRICKSTER_HOOK_TIMEOUT_MS`), `bin/trickster.js` kills the child at 80% of that (exit 124); the late verdict reads the PR head live in `scripts/hooks/agent-gates.js`. SIGKILL ends only the node child: the git and gh children of a hook have their own timeouts. A bad config no longer switches pr-format off: the default template path is checked.

Widened (10-12, #824, `docs/specs/hook-fail-closed.md`): a hook that crashed, exited other than 0 or 2 or timed out now refuses every guarded command (the merge calls too, not only commit and push); the child's limit is the stub's 50 s minus the time `inspect()` took (at least 1 s).
