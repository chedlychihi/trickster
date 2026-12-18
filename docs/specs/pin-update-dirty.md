<!-- template: spec -->
# Fix spec: the post-merge pin update names the dirty files (story #880)

## Problem
After a merge tags a dev version, `afterMerge` (`scripts/install/latest.js`) skips the main checkout's update
when it has uncommitted tracked changes. The skip line says only "the main checkout has uncommitted changes": it
names no file, and nothing is logged, so the owner cannot tell what blocks the update or how to finish it.

## Decision (owner)
Skip as today (merge and tag stand, exit 0, no pull, no claude call). Additionally, for the dirty case only:
- print the dirty files (tracked changes from `git status --porcelain --untracked-files=no -z`, so real names with
  spaces and non-ASCII letters; at most 10, then `and N more`) and the command to rerun, `trickster update --latest`,
  after the files are committed or stashed;
- save a cause record (`saveCause(causeTrust(main), ...)` of `scripts/lib/causes.js`, best effort, command `merge`)
  whose `reason` names the files and whose log holds the full list.
The existing skip line stays unchanged (`Update skipped: the main checkout has uncommitted changes; run /trickster:update`).
Other skip reasons (other branch, running check, pull failed) are unchanged and write no cause.

## Spec values
1. At most 10 file names in the line, then `and N more`.
2. Rerun command: `trickster update --latest`.
3. Cause record command: `merge`; only the dirty-checkout skip writes one.

## Test plan
1. Dirty main checkout (two tracked files changed, names with a space and a non-ASCII letter): the output names both
   files and `trickster update --latest`; exit code 0.
2. Same case: one cause record under `<git common dir>/trickster/causes` whose `reason` names both files.
3. A clean main checkout writes no cause record.
`test/dev-pin-merge.test.js` BUSY rows keep passing unchanged.

## Reuse
Extends `scripts/install/latest.js:busyReason`/`afterMerge` (the dirty status read exists; return the files from it)
and `scripts/lib/causes.js:saveCause`/`causeTrust` (as `scripts/install/update.js:main` does). Tests: new file
`test/unit/pin-update-dirty.test.js` (new: none exists; no unit test covers `afterMerge`, and
`test/dev-pin-merge.test.js` runs the whole merge, too heavy for a file-name check).

## Status
tests first: the branch's first commit "Tests first: pin update names dirty files (#880)" (6e5e2bb6); built 10-12
(`dirtyFiles`, `namedDirty` in `scripts/install/latest.js`).
