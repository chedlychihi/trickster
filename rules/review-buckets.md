# Review buckets: blocking or low

Every review finding is in one of two buckets. This file is the one definition; other files use its two words.

In round 1 search for each finding's class and list every place; never a sample.

Each finding of a hand-off ends with `Cost: <size>, <what it adds>`. One that changes an answer of the user is a
question, never a fix.

## Blocking

A blocking finding (a must-fix) makes the verdict CHANGES and stays in the PR, fixed before the merge.

In what the diff adds:

- a bug a normal use or a sloppy agent hits;
- a security hole;
- a false claim;
- a test that proves nothing, or one that breaks rule `test-quality` (high).

And in the job:

- an unmet card bullet;
- a difference from a screen target;
- the tiny route's `route up`.

## Low

Everything else is a low, medium findings and `Later:` lines included, as are adversarial constructions and spec
wording. A low goes to the punch list and never makes the verdict CHANGES: only lows is APPROVED.
