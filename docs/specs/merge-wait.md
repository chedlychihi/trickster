<!-- template: spec -->
# Feature spec: merge waits for the required checks (#739)

Goal: on the GitHub CI route `trickster merge <pr>` stops at once while a required check is still running
(`PR checks not done: ... merge again when they are done`), so the caller guesses a delay and retries (four times
on 06-12). After this, one command merges on green.

## Spec values

1. A required check pending: `merge <pr>` watches the required checks (the existing `waitChecks`,
   `scripts/ship/pr-checks.js`) up to `prGate.ciWaitMinutes`, then merges on green.
2. A required check red, or the limit passed: stops with the line it prints today for that case.
3. `--no-wait` keeps today's stop. No new config key.
4. Everything else the gate needs (approved fact, template, tests-first, Look OK, security review) is judged before
   the wait, so a merge that would be refused does not wait first. The head is judged again after the wait: a head
   that moved is refused.
5. The wait holds no lock another check, ship or merge needs.
6. Local CI route, `merge --train` and the Away rules are unchanged. A not-required check is never waited for.

Reuse: `waitChecks`, `prGate.ciWaitMinutes`.

## Test plan

With the fake `gh`: pending then green merges; pending then red refuses; limit passed refuses; `--no-wait` refuses
at once; a missing approval refuses without waiting; a head that moves during the wait refuses.

## Status

Owner Q&A 07-12. Next: tests first.
