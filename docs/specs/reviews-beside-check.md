<!-- template: spec -->
# Feature spec: reviews run beside the check, one rule on both routes (story #715, holds #719)

Feature: reviews beside the check
Goal: a reviewer no longer waits for the check; its APPROVED counts once the check for that sha is green.
Problem: the start gate of #420 Part 1 refuses a card-reviewer or security-reviewer until the head has a green
  `trickster check --light`: about 30 idle minutes per PR, and a review finding costs a second full check. On the
  GitHub route (`prGate.ci: "github"`) ship runs no lane, so no local green ever exists: the reviewers were refused
  on PR #249, the first PR after the switch, until a full local check ran.
Who: the orchestrator and its reviewers, on every built story; the owner sees shorter stories.
Flow:
  1. The build ends → the check starts (local: `trickster check --light`; GitHub: ship pushes, the run starts) and
     the reviewers start at once on the built sha.
  2. A reviewer ends APPROVED before the green → its verdict fact is written, the log says the approval is held.
  3. The check goes green at that sha → the `approved` fact is written (value 5); a red check writes none.
  4. A red check or a CHANGES → one fix round with both lists; the new head gets one check and one review.
Who can do what: reviewers give verdicts as today; only the hook, the check and the merge write `approved`.
Created / changed: no new file or fact kind; `approved` facts always carry `sha`.
Ends / cleanup: a held approval is only a verdict fact: nothing to sweep; a new head makes it stale.
Settings: none. The route is the base's `prGate.ci`, the required run the base's `prGate.requiredChecks`.
Notifications: one story log line per held approval and one per release; no finding, no problem entry.
Reuse: `greensOf`, `triggered`, `headOf`, `atStart` (`scripts/hooks/review-gate.js`); `judge`
  (`scripts/hooks/agent-gates.js`); `verdictAt` (`scripts/story/facts.js`); `readChecks`, `refusal`
  (`scripts/ship/pr-checks.js`); `finalChecks`, `requiredFor` (`scripts/ship/ci-merge.js`); `kindOf`
  (`scripts/lib/config-ci.js`); `baseGate`, `requireRepo` (`scripts/ship/context.js`); `autoShip`. New: `greenAt`
  and `settle` (none exists: searched `holdsApproval`, `approved`, `verdictAt`, `released`).
Not included: a poller or a new command that releases approvals; a review requirement on `merge <pr>` for the
  normal route (today it asks none; unchanged); a change to the round count; the GitHub merge train.
Open questions: see `## Open questions`.

## Spec values

1. Start: a card-reviewer or security-reviewer starts on a built story with no green asked. `atStart` reads no
   check state at all. Its other refusals stay: a brief naming the base, a protected branch or HEAD, however
   spelled; a brief branch other than the built fact's. The full head still lands on the `agent-started` fact.
2. Counting rule, both routes: an APPROVED counts only when the check for its full 40-character sha is green.
   `greenAt(ctx, id, sha)` answers `green`, `none` (with a reason) or `unread` (with the error); only `green` counts.
3. Local route: `green` is that sha as a key of `checks.json`'s greens, through today's `greensOf` (a full
   certificate; partial lane evidence, a prefix sha, a dirty or one-lane check are no green, as today).
4. GitHub route: `green` is the merge's own last decision at that sha. The story's PR (its non-forced `pr` fact) is
   open with head equal to the sha before and after the read, and `refusal(readChecks(...), requiredFor(gate,
   result, false), { anyRed: true, github: repo, repo, list })` is null, `gate` from `baseGate` (the base's config,
   never the branch's). `finalChecks` and `greenAt` call one shared function that prints nothing; no second reader.
   No PR, another head, a pending, missing or red run: `none`. gh fails or `baseGate` throws: `unread`.
5. `settle(ctx, id, sha, by)` is the only writer of a non-forced `approved` fact. It writes one, with `sha`, when
   all hold: the story is not Done; no round-cap question is open; normal or tiny route: the card-reviewer's latest
   no-lens verdict at the sha is APPROVED (`verdictAt`); risky route: the card-reviewer's and the security-
   reviewer's both are; the story was never built, or `greenAt` is `green`; no non-forced `approved` fact with that
   sha exists. The check and the write run under the story store's lock.
6. `settle` runs at three moments that already hold the evidence, never on a timer:
   a. a reviewer's stop (`judge`, after the verdict fact), `by: "hook"`, then `autoShip` as today;
   b. the end of a green, certified `trickster check` (where `checks.json` is saved; ship's own light check goes
      through the same code), for the linked story at the checked sha, `by: "check"`, then `autoShip`;
   c. `trickster merge <pr>`, after its last gate passed and before the merge, at the PR head, `by: "merge"`, with
      the merge's own green (no `greenAt` call, no `autoShip`). A failed write is one stderr line, never a refusal.
7. Held, not lost: an APPROVED that does not settle keeps its verdict fact and its report entry. `judge` adds no
   finding for it; the story log gets `<role>: APPROVED at <sha9> held: <reason>; it counts when the check is green
   at that sha`. A release at 6b or 6c logs `approved at <sha9>: released by the check|the merge`.
8. One fix round: a red check and a CHANGES on one head are one round. The orchestrator waits until the check and
   every started reviewer ended, then sends the same builder one brief with the failing lines and the findings;
   the new head gets one check and one review. The round count stays the CHANGES verdicts of today.
9. GitHub route order: build, ship (it syncs the base and opens the PR), then the reviewers beside the run. A
   reviewer started before the ship is allowed; a head moved by the sync makes its verdict stale (value 2).
10. Unchanged: the merge needs its check green and, on the risky route, the security-reviewer's APPROVED, both at
    the PR head; a later CHANGES at the head cancels an earlier APPROVED there; forced `approved` facts never count
    for the train; a story never built is judged as today; ux, isolation and project reviewers are not gated.

## Touches

**Files and callers**:
- `scripts/hooks/review-gate.js`: `atStart` loses the green read and `failed`; `holdsApproval` becomes `greenAt`;
  new `settle`. Callers: `scripts/hooks/agents-status.js` (`start`), `scripts/hooks/agent-gates.js` (`judge`).
- `scripts/hooks/agent-gates.js`: `judge` drops `held` as a finding and its inline `approved`, calls `settle`.
- `scripts/hooks/agents-status.js`: the `gate?.failed` line goes; comment.
- `scripts/ship/ci-merge.js`: `finalChecks` split into the silent decision and its report. Caller: `merge.js`.
- `scripts/lanes/check.js`: `settle` after `Status.save`, beside `recordBuilt`. Callers: the CLI, `ship.js`.
- `scripts/ship/merge.js`: `settle` before `mergePr`.
- `scripts/story/facts.js` (`WRITERS.approved` text), `scripts/story/check-invariants.js` (`AGENT_FACTS`: an
  `approved` by the check or the merge has no agent): the builder reads both before the first line.
- Text: `skills/orchestrate/notice.md` (lines 16, 38: values 8, 9), `agents/builder.md`, `agents/card-reviewer.md`,
  `agents/security-reviewer.md`, `agents/qa-runner.md`, `rules/workflow.md`, `docs/specs/faster-stories.md` (pointer),
  a `docs/changes/` fragment.
**Old tests**: `test/journeys/review-gate.test.js` (every "start ... refused" for a missing green, the two guard
  rows, the unreadable `checks.json` rows); `test/faster-stories-rules.test.js` ("the review gate's refusal text
  says to run trickster check --light ..."); `test/helpers/review-gate.js`; `test/ci-route-merge.test.js`,
  `test/required-ci-run-merge.test.js` (`finalChecks` output must not change).
**Lanes**: `story`, `ship`, `docs`; a new test file is added to its lane's command in `trickster.config.json`.
**Build items**: 6 (start, `greenAt` local, `greenAt` GitHub, `settle` and `judge`, check and merge calls, texts).
**In flight**: PR #249 (#675) edits `skills/orchestrate/notice.md`, `agents/builder.md` and
  `agents/card-reviewer.md`; it lands first, this branch merges the base before its text edits.

## Alternatives and non-goals

- Release only in `trickster merge` (reads verdict and green): smallest, but the local train and `autoShip` need
  the fact before any merge runs. Kept as moment 6c, the one release the GitHub route has without a poller.
- A watcher polling GitHub to release: a new long-running reader and a second place that decides green. Rejected.
- A new `held` fact kind: the verdict fact already is the held approval; `settle` recomputes from facts. Rejected.
- Why this cannot approve a red sha: one writer, which needs `green` at the exact full sha at write time, and every
  unknown (`unread`, no PR, a moved head) is "not green". The merge still runs its own gate after.
- Non-goal: undoing an `approved` fact when a later check at that sha goes red (the merge gate refuses, as today).

## Rollout

- No config key, no state format change, no `MIGRATIONS` or `REPAIRS` step. Old `approved` facts without `sha` stay
  valid; `settle` may add one fact with the sha beside one of them.
- Pin window: hooks run from the pinned copy, so a project gets the new rule with `trickster update`; until then
  its reviewers keep today's start refusal. Undo: revert the commit; held verdict facts stay harmless.
- Risky route (a hook and a safety gate): test-writer, then security-reviewer and isolation-reviewer.

## Contract

- Removed: the start refusal `#<id> head <sha9> on <branch> has no green \`trickster check --light\`: run ...`;
  the stop finding `no green light check at <sha9>: run ...`; the start's `hook-failed` fact for `checks.json`.
- New: the two story log lines of value 7; `approved` facts by `check` and `merge`, `data.sha` on every one.
- Kept: the verdict line format, the brief-branch refusals, every `PR check ...` and `PR checks ...` line, the
  `finalChecks` errors, `prGate.ci`, `prGate.requiredChecks`, `checks.json`'s shape.

## Test plan

Journey start (`test/journeys/review-gate.test.js`, through the hook's stdin, as today):
  1. Built story, no `checks.json`, card-reviewer start → allowed; `agent-started` carries the full head.
  2. Same for security-reviewer, with and without `Lens:` → allowed.
  3. Refused: brief branch is the base, a protected branch or HEAD (each alias) → today's text, nothing started.
  4. Refused: brief branch other than the built fact's → today's text naming both.
  5. `checks.json` unreadable (bad JSON, a folder) → start allowed, no `hook-failed` fact, the file stays in place.
Journey local route (`test/journeys/review-release.test.js`):
  6. APPROVED at the head, green already saved → verdict fact and `approved` (`by` hook, `sha`), no held line.
  7. APPROVED, no green → verdict fact, held log line, no `approved`, no finding, no round counted.
  8. Then a real green `trickster check --light` at that head → one `approved` (`by` check, `sha`), release line.
  9. Then a red check at that head instead → no `approved`; a later green at a new head releases nothing.
  10. Sha mismatch: green at a prefix, at the parent, at another branch's head → held.
  11. Green, then a red at the same head, then APPROVED → held.
  12. `checks.json` unreadable at the stop → held with the error, no `approved`; the file stays in place.
  13. APPROVED held, then CHANGES at the same head by the same role, then the green → no `approved`.
  14. Risky: card APPROVED held, security APPROVED, green → one `approved`; security missing or CHANGES → none.
  15. Race: the check's end and a reviewer's stop settle at once → exactly one `approved` for the sha.
  16. An open round-cap question, or a Done story → the green releases nothing.
  17. Forged green rows in `runs.jsonl` with no `checks.json` entry → held.
  18. Never built (only `tests-written`) → APPROVED approves at the stop as today, no check asked.
Journey GitHub route (`test/journeys/review-release-github.test.js`, a fake `gh`, base config `ci: "github"`):
  19. APPROVED with the required run green at the PR head → `approved` at the stop; no `checks.json` is read.
  20. Run pending, missing, red or cancelled; another check red → held, the reason names the check.
  21. PR head differs from the verdict's sha; no PR yet; the head moves between the two reads → held.
  22. `gh pr checks` fails or times out → verdict fact kept, held "PR checks not read", no `approved`.
  23. A green local `checks.json` entry at the sha on this route → still held (the route's check decides).
  24. The branch's config says `ci: "local"` or drops the required name, the base's does not → the base decides.
  25. A green entry of the required name that is no `trickster-ci` pull_request run of the repository → held.
Journey merge (`test/ci-route-review.test.js`, `test/ship-merge-fixes.test.js`):
  26. Held approval, `trickster merge <pr>` passes its gates → `approved` (`by` merge) before the merge.
  27. The merge's gate refuses (red or pending run, moved head) → no `approved`, the refusal unchanged.
  28. Train: a forced `approved` only → `not ready`; a released one → ready.
  29. `finalChecks` prints and refuses exactly as before the split.
Rules (unit tests): `greenAt` per route and answer; `settle`'s conditions one by one, idempotent on a second call.
Text (`test/faster-stories-rules.test.js`): notice.md names values 8 and 9 and no "before any reviewer" check.
Test files: `test/journeys/review-gate.test.js`, `test/journeys/review-release.test.js`,
`test/journeys/review-release-github.test.js`, `test/ci-route-review.test.js`, `test/ship-merge-fixes.test.js`,
`test/faster-stories-rules.test.js`

## Failure modes

- Unreadable `checks.json`, gh down, `baseGate` not fetched, a hook timeout during the read: `unread`, held, no
  `approved`; the next moment of value 6 tries again.
- gh down while the PR head itself is unread after Waiting merge: today's #410 rule stays (an APPROVED writes no
  verdict fact; the reviewer reports again).
- The check ends green but no story is linked to the branch: nothing released there; the stop or the merge does.
- `autoShip` at the check's end finds an agent still in the worktree: its skip line lands in the log; ship by hand.
- A crash between the verdict fact and `settle`: the verdict fact stands; any later moment settles it.

## Known limits

- On the GitHub route a held approval is released only by the merge: until then the story shows no `approved`.
- A PR that falls back to the local merge gate (it edits `.github/` or the config) is still judged here by its CI
  run; the merge runs the local gate after, as today.
- An `approved` fact is not withdrawn by a later red at the same sha; the merge gate refuses instead.
- Value 8 is a text rule: no hook stops an orchestrator that sends two briefs. Sloppy, not hostile.
- The stop hook makes up to three gh calls (8 s each) on the GitHub route; a slow gh means held, never approved.

## Open questions

1. A Light-mode story has no built fact until its first green check: a reviewer ending before it approves with no
   check asked (value 10, "never built"). Close it by treating a story with a branch ahead of the base as built?
2. Should `trickster story check` also run `settle`, so the GitHub route shows `approved` before the merge?

## Design probe

- Not covered: a project whose required check is neither route's (a third CI); several PRs for one story.
- General form: approved(sha) = verdicts(sha) and green(sha), each read from its one owner, written at the
  moments either side changes.
- Quick win: value 1 alone removes the idle wait; values 4 to 6 make the GitHub route work without a local check.

## Status

Spec written 06-12 from the owner's decisions (story log of #715 and #719). Nothing built. Next: spec review, then
the failing tests (rows 1 to 29) as the branch's first commit.
