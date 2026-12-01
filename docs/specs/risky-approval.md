# Risky approval: a risky story ships and merges only with the security approval (#392)

Bug fix. Night 01-12: #388 (risky route, the git-flags hook) was auto-shipped right after the card-reviewer's
APPROVED and merged by the next train (PR #183), while the security-reviewer had CHANGES with high bypasses. The
work-router spec (`work-router.md`, step 5) already says the `approved` fact and auto-ship wait for every reviewer of
the route on the same SHA; that part was never built: `scripts/hooks/agents-status.js` records `approved` on a
card-reviewer's APPROVED alone. The same night, auto-ship ran `trickster ship` in the #377 worktree while a builder
worked there, and ship's sync left a half-done merge.

## Owner answers (01-12)

1. Auto-ship on a risky story: only after the card-reviewer and the security-reviewer both report APPROVED on the same
   head SHA, in either order.
2. The merge train and `merge <pr>`: a risky story's PR needs the security-reviewer's latest verdict APPROVED at the PR
   head; a missing verdict blocks it as CHANGES does.
3. Auto-ship in a busy worktree: skip it and log one line on the story; the next APPROVED or a manual ship takes it.

## Behaviour

- A story is risky when `route.path === "risky"`. Normal and tiny routes keep today's behaviour (card-reviewer alone).
- `approved` fact on a risky story: written once, when the card-reviewer and the security-reviewer have both reported
  APPROVED with the same `sha=` in their verdict lines. A CHANGES or BLOCKED from either on that SHA writes no fact.
  Auto-ship starts only when that fact is written.
- Where verdicts are read (fix round 1): the hook writes each reviewer's verdict as a `verdict` fact { role, verdict,
  sha } with the branch's full head sha, only when the branch resolves and the reviewer's sha equals its full head (a short sha gets its log entry and a finding,
  no verdict fact; fix round 3); it is a core kind, so `story fact` refuses it by hand (only the main
  conversation's `--force`). The approved rule and the merge gate read only these facts and compare the full sha; a
  story-log report anyone can type counts for nothing. A verdict counts only for the story's exact ref (another clone's
  story with the same number never), and the approved fact only when the report's write succeeded.
- Train and `merge <pr>`: a risky PR whose story has no security-reviewer APPROVED report on the PR head SHA is not
  ready: `PR #<n> not ready: risky route needs the security-reviewer's APPROVED at <short sha>`.
- Busy worktree: auto-ship does not start when another agent on the same story is still in the active-agents list
  (`job` starts with `#<id> `), or the hand-off worktree has a merge in progress (`MERGE_HEAD`) or uncommitted
  changes. Log line: `auto-ship: <branch> skipped: an agent is still working there; ship it after (trickster ship
  --story <id>)` (or `the worktree has uncommitted changes or a merge in progress`, also for a stopped rebase, cherry-pick or revert;
  or `the worktree is not on that branch` when its current branch is not the hand-off's).

## Tests (failing first)

- Hook (fed fake reports): risky story, card APPROVED sha=A → no `approved`, no auto-ship; security APPROVED sha=A →
  `approved` once, auto-ship once. Security first then card → the same. Security CHANGES sha=A then card APPROVED
  sha=A → no `approved`. Card APPROVED sha=A, security APPROVED sha=B → none. Normal route: card alone → `approved`.
- Train / merge gate (fake `gh`): risky PR without a security APPROVED at its head → not ready with the line above;
  with it → ready. Normal-route PR unaffected.
- Auto-ship: an active builder on the story → skip line, no spawn; a `MERGE_HEAD` or a dirty tree → skip line.

## Status

Built (#392): the hook's approved rule, `ready`'s risky line and auto-ship's busy-worktree skip; fix round 1 (security
review): hook-only `verdict` facts on the full sha, more busy states; fix round 2: a verdict only on a resolved head, exact refs, no approval from a refused write; fix round 3: the full head sha only; the 19 tests pass.
Tests first: `test/journeys/risky-approval.test.js` (8 failing, 3 guards pass), the commit "Tests first: #392 risky route
ships and merges only with the security approval".

## Touches

`scripts/hooks/agents-status.js`, `scripts/story/facts.js` (if the approved rule lives there), `scripts/ship/auto-ship.js`,
the train's / merge gate's readiness check, their tests; `docs/specs/trickster.md` `## Status`, `README.md` if a
user-visible line changes. Files stay under 260 lines.

## First real run

The next risky story in this repo (#391's redesign): its card review alone leaves it unshipped; the security
APPROVED ships it.
