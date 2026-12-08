<!-- template: spec v3 -->
# Feature spec: the head an approval counts at (#730)

Goal: code pushed after a review can no longer merge on that review.

## Spec values

Owner decided. An approval counts only at the exact PR head sha: in `merge <pr>` and both merge trains, on every
review route (the `approved` fact; on the strict route also the security-reviewer's verdict).

1. A head also counts when only these sit on top of the approved sha, one or more in a row: a version-only commit
   (`versionParent`), or a merge of the base: first parent the previous step, second parent a commit of origin/<base>,
   tree equal to git's own clean merge of the two. Anything else (a code commit, a merge with edits, a merge of
   another branch) ends it. A verdict given at the head itself wins over a carried one.
2. `merge <pr>` refuses a story that has a non-forced `approved` fact when none counts at the head. A story with no
   `approved` fact merges as before; verdicts held at the head still release it (value 9).
3. A forced `approved` fact keeps today's meaning: the trains never count it, `merge <pr>` is the owner's accept.
4. The refusal is one line naming the approved sha, the head, and the reviewer to run on the head.

Test plan: the "#730" tests of `test/review-release-merge.test.js` (`merge <pr>`, strict route, both trains).

## Alternatives and non-goals

Re-reviewing after every version bump: wasted, the code is the same.

## Design probe
Uncovered: an old approved fact with no sha counts at no head
General form: one shared head check used by merge and both trains
Wins: closes the hole now; later gates reuse the same check
Cost: one builder, two reviews; a code push after review needs a delta review
Changeability: what may sit on an approved sha is decided in one function

## Status

Tests first committed. Not built.
