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

A small find is a risk (loses data, passes a gate) or a fault a user would meet; a medium finding and a `Later:` line too.

| Case | What happens |
|---|---|
| Neither a risk nor met in natural use | not reported, not filed |
| A risk or a fault a user would meet, in files this story changes | fixed in this story, before the approval |
| The same, in other files | one line under Ideas, with the file; a risk is also told to the user |

- Report once, all together. The finds in the story's own files are one last batch, asked with CHANGES: fixed, checked,
  then approved.
- There is one such batch at most. After it only a risk, or a fault the fix itself made, asks for changes again; any
  other find in the story's own files is a low. A Blocking finding always asks for changes, also when met late.
- A low goes with the verdict (`--low`, a risk `--risk`) and never makes it CHANGES. The main conversation answers each
  before the merge: `trickster story low <id>.<n> idea` or `"drop <reason>"`; a risk is never dropped.
