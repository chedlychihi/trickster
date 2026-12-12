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


## Touches

`scripts/ship/merge.js` (`ready`, `securityAt`: the refusal), `scripts/ship/approval-carry.js` (`approvedAt`, `staleRefusal`, `behind`, `securityCarried`: the one
shared head check, built on `carryOf`); `test/unit/review-approval-head.test.js`. Not touched: the files of #705, #866, #858.

## Alternatives and non-goals

Re-reviewing after every version bump: wasted, the code is the same.

## Design probe
Uncovered: an old approved fact with no sha counts at no head
General form: one shared head check used by merge and both trains
Wins: closes the hole now; later gates reuse the same check
Cost: one builder, two reviews; a code push after review needs a delta review
Changeability: what may sit on an approved sha is decided in one function

## Rollout

- No config key, no state format change, no `MIGRATIONS` or `REPAIRS` step. The `approvalCarry` switch (#611) off: an approval counts at its own sha only.
- Pin window: a project gets the rule with the next plugin update. Undo: revert the commit.
- Risky route (a merge safety gate): test-writer, then security-reviewer.

## Contract

- New: the refusal `PR #<n>: #<id>'s approval is at <sha7>, not at the PR head <sha7>: run the card-reviewer on <sha7>` (`merge <pr>` and both trains);
  on the strict route the security refusal gains `(its APPROVED is at <sha7>, not at the PR head)`.
- Kept: every other merge and train refusal, the forced fact's meaning, the verdict-at-head release.

## Test plan

The tests of `test/unit/review-approval-head.test.js` (`merge <pr>`, strict route) and `test/unit/review-approval-head-trains.test.js` (both trains; #788).

## Status

Built (branch fix/a-730-approval-sha). The #730 tests pass. Review round 1 fixed: rule 2f (a Done story, an open round-cap question, a later non-APPROVED
verdict on the way) now ends a carried approval fact too (one shared `endedBy` in `approval-carry.js`); `carryOf` takes any number of version commits and clean
base merges in a row (the #611 test "one Version commit only" changed for it: the owner's value 1).

Later:
- A forced `approved` fact has no sha, so it releases `merge <pr>` at any later head (value 3, the owner's accept).
- `carryOf` fetches twice per approved fact it tries.
- `securityCarried` writes no carry fact (the strict route's security carry leaves no record).
