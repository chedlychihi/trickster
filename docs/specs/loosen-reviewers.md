<!-- template: spec -->
# Fix spec: loosen the reviewers (story #747)

Review rounds cost more than CI: reviewers block on lows, adversarial constructions and spec wording, and a repeated
bug class restarts every review (#749 took 6 rounds, #703 about 8). Texts only: hooks, the round cap and the
verdict line are unchanged.

## Spec values

The owner's answers of 07-12.

1. **Verdict**: two buckets, blocking and low, defined once in rule `review-buckets` (`rules/review-buckets.md`).
   Only a blocking finding is CHANGES; only lows is APPROVED.
2. **Lows**: ONE punch-list story per track, linked to the merged stories, done together when the track closes.
3. **Repeated bug class**: a `Design fix:` at round 2.
4. **Threat model**: a risky card's spec carries a line naming who the gate defends against and the bug classes to
   test, written at spec review.

## Test plan

- The rule holds both buckets; each verdict reviewer (card, security, isolation) reads it and says only lows is APPROVED.
- The card-reviewer states values 2 and 3.
- The spec-reviewer states value 4 and that spec wording is a low.
- Orchestrate's notice step 2 and the team playbook use the rule's words and state value 2.
- No file that uses the buckets keeps its own list or the older bucket words.

## Status

07-12: spec written with the fix; the owner's answers are logged on the story.
