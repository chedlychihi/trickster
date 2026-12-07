<!-- template: spec v3 -->
# Feature spec: merge waits for the required checks (#739)

Goal: the normal GitHub route already waits for required checks (`merge.js`), but the fallback route (a PR that
touches `.github/` or `trickster.config.json`, or whose diff cannot be read) stops at once with `PR checks not
done`, so the caller guesses a delay and retries. After this, one command merges on green on both.

## Spec values

1. A required check pending, on the fallback route too: `merge <pr>` waits (the existing `waitChecks`) up to
   `prGate.ciWaitMinutes`, then merges on green.
2. A required check red, or the limit passed: stops with the line it prints today for that case.
3. `--no-wait` stops at once on either route, with today's line. No new config key.
4. What the gate judges before the wait today stays before it (a merge refused for those does not wait); no new
   approval is asked. A head that moved during the wait is refused, and so is a base that moved
   (the fallback route: `base moved during the wait: run merge again`).
5. Locks stay as on the normal route today (the merge lock is held while it waits).
6. Local CI route, `merge --train` and the Away rules are unchanged. A not-required check is never waited for.

Reuse: `waitChecks`, `prGate.ciWaitMinutes`.

## Touches

`scripts/ship/merge.js`, `ci-merge.js`, `pr-checks.js`, the CLI's merge arguments.

## Alternatives and non-goals

- Wait only with a flag: the owner picked waiting by default.

## Design probe

Uncovered: on the dev channel with `--no-wait`, the wait on the Version commit's own check stays.
General form: one wait for every route that merges one PR.
Wins: no guessed delays or retried merges.
Cost: the merge lock is held longer on the fallback route, as on the normal route.
Changeability: the limit is `prGate.ciWaitMinutes`.

## Rollout

No config or state change.

## Contract

A merge still needs every required check green at the head it merges.

Threat model: a sloppy agent. Bug classes: merging on a check of another head; a wait that hides a refusal.

## Test plan

With the fake `gh`: pending then green merges; pending then red refuses; limit passed refuses; `--no-wait` refuses
at once; a missing approval refuses without waiting; a head that moves during the wait refuses.

## Status

Owner Q&A 07-12. Next: tests first.
Test-writer answers 07-12: the fallback route waits too; locks stay as on the normal route (merge lock held); no new
approval, only what is judged before the wait today.
Tests first: the commit "Tests first: #739 …" (`test/merge/merge-wait.test.js`). Built 07-12.
