<!-- template: spec -->
# Fix: codex collect and the overlap guard block legitimate work (story #888)

## Problem

- `trickster codex collect` refuses a job whose branch only merged the base ("Job HEAD moved since start; review its commits before collection"), so a job that kept up with `origin/<base>` cannot be collected.
- `collect` refuses a red job ("Cannot collect a red job") even when its tree now passes the final tests.
- The overlap guard ("#<n> declares <file>; put #<m> on its branch") counts files a card or spec says the change stays out of, so `card save` and `ship` refuse legitimate work.

## Decision

Owner Q&A 10-12.

1. Collect allows new commits since the job's start only when each is a merge of `origin/<base>` that adds no change of its own.
2. Collect of a red job reruns the final tests on the job's current tree: green collects; red refuses as today.
3. The overlap guard does not count paths a story's card lists under `## Don't touch`, nor a spec `## Touches` line that says the change stays out of the file.

## Spec values

- A clean merge: its tree equals the tree git gives by merging the base into the previous job head (no conflict-resolution edit, no extra file). Any other new commit, or a merge of another branch, keeps the refusal text "Job HEAD moved since start; review its commits before collection".
- The collected branch keeps the merge (the base commit stays an ancestor of the branch head) and the job's work.
- Red job, green rerun: state `collected`; the record's `reason` (the earlier red) stays. Red rerun: refusal "Final tests failed: <lane>", state stays `red`.
- Overlap: the `## Don't touch` paths of a card and a Touches line containing "stays out of" are not declared files. Every other path counts as today; guard tests keep it.

## Touches

- `scripts/codex/collect.js`, `scripts/codex/partial.js` (the same HEAD check)
- `scripts/story/overlap.js`, `scripts/story/specs.js`, `scripts/story/cards.js` (the declared files)
- `test/codex-collect-gaps.test.js` (new, in the codex lane), `test/overlap-refuse.test.js`, `test/ship-undeclared-touches.test.js`

## Test plan

1. Clean merge of the base after the start: collected, merge kept, work kept. `test/codex-collect-gaps.test.js`
2. Two clean merges: collected.
3. Merge with an edit of its own, a plain commit (alone or after a merge), a merge of another branch: refused, record stays done.
4. Red job, tests now green: collected, earlier red kept. Red job, tests red: refused, stays red.
5. Guard (passes today): a card `## Don't touch` path is not declared (`test/overlap-refuse.test.js` row 7); card Files still count.
6. Spec Touches "stays out of" line is not declared; its neighbour line is (row 8); a line without the phrase still is (row 9 guard).
7. Ship: a changed file the other spec stays out of does not stop the ship (`test/ship-undeclared-touches.test.js`).

## Status

tests first: the branch first commit, "Tests first: collect and overlap gaps (#888)"
