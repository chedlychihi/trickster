<!-- template: spec -->
# Fix spec: one check reads the source version once (story #744)

Goal: one `trickster check` spawns about 100 git calls; 11 `sourceVersion` calls of 5 git calls each come through
`Status.keysOf`, `scripts/lanes/cache.js` and `scripts/lanes/check.js`. After this the version is read once per check.

## Spec values

1. A check reads the source version at its start and passes it to every reader that took its own.
2. It reads it once more at the end, so a source that changed while the check ran is still detected and not certified.
3. Results, cache keys and printed messages are the same as before.

Reuse: the existing `sourceVersion`; no new cache, no new config key.

## Test plan

- A check calls the source version read at most twice (count them).
- A source edited while the check runs is still refused as before.
- Cache keys of an unchanged tree equal the keys before the change.

## Contract

A certified result still names exactly the source it ran on.

## Status

Built (story #744). The held read is in `scripts/lib/source.js`; re-checking a green lane adds `rev-parse HEAD` and one
porcelain listing; a moved HEAD takes a fresh read.
