<!-- template: spec -->
# Fix spec: loosen the reviewers (story #747)

Review rounds cost more than CI: reviewers block on lows, adversarial constructions and spec wording, and a repeated
bug class restarts every review (#749 took 6 rounds, #703 about 8). Texts only: hooks, the round cap and the
verdict line are unchanged.

## Spec values

The owner's answers of 07-12.

1. **Verdict**: CHANGES only for what the diff adds: a bug a normal use or a sloppy agent hits, a security hole, a
   false claim, or a test that proves nothing. Adversarial constructions and spec wording are lows; only lows is
   APPROVED.
2. **Lows**: ONE punch-list story per track, linked to the merged stories, done together when the track closes.
3. **Repeated bug class**: a `Design fix:` at round 2.
4. **Threat model**: a risky card's spec carries a line naming who the gate defends against and the bug classes to
   test, written at spec review.

## Test plan

- Each verdict reviewer (card, security, isolation) states value 1 and that only lows is APPROVED.
- The card-reviewer states values 2 and 3.
- The spec-reviewer states value 4 and that spec wording is a low.
- Orchestrate's notice step 2 and the team playbook state value 2; the card-reviewer keeps an unmet card bullet, a
  screen-target difference and `route up` blocking.

## Status

07-12: spec written with the fix; the owner's answers are logged on the story.
