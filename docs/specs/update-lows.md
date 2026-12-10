<!-- template: spec v3 -->
# Update lows from the #846 security review (#872)

Goal: close the three lows of the #846 security review: a rollback outside the state folder, an unchecked plugin cache copy,
and a PR that changes the pin without a word at the merge.

## Spec values

1. `trickster update --rollback` refuses a `state.dir` that fails `isInside`, with the same message as an update.
2. An update checks the plugin cache copy against the release tag before it runs it; a differing copy or an unreadable
   tag refuses ("Nothing changed"), failing closed.
3. The merge gate prints a note when a PR changes `pin`, `minVersion` or `channel`; a note only, no gate changes.

## Touches

- `scripts/install/update-parts.js` (`rollbackNow`), `scripts/install/plugin-update.js` (`cacheDiffers`),
  `scripts/ship/ci-merge.js` (`pickNote`; #866 also declares this file and its PR 386 adds a catch in `recordMerge`, a
  different function).
- Tests: `test/install/update-lows.test.js` (new), `test/required-ci-run-merge.test.js`, `test/dev-pin-merge.test.js`,
  helper `test/helpers/dev-pin.js` (fake plugin cache from a tagged package).
- Docs: `docs/changes/872-update-lows.md`, `docs/specs/update-no-chore-pr.md` (Status).

## Alternatives and non-goals

- Resolving links in `isInside` (a link or junction at `state.dir`): same as update today; later.
- Non-goal: `TRICKSTER_SOURCE` honored only from a test option (security review low, later).

## Design probe

Uncovered: a link at `state.dir`; a cache copy differing only in line endings passes (`differences` ignores them).
General form: every file the update runs is compared with the tag first.
Wins: a swapped cache copy or a stray rollback target is refused before anything runs.
Cost: one tag fetch per update.
Changeability: the source is one function (`defaultSource`); the compare is `differences` from `source.js`.

## Rollout

Nothing to configure; the next update uses the check.

## Contract

An update that cannot check the cache copy changes nothing and says why.

## Test plan

1. Rollback outside the state folder is refused. 2. A tampered cache copy and an unreadable tag refuse. 3. The pin
change note prints on a merge.

## Status

Built on fix/a-872-update-lows (tests first af153bbe, fix b370c57c); both reviews approved at 92dc615a.
