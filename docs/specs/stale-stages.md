<!-- template: spec -->
# Stale stages: a merged PR moves its story (#1111)

Goal: a story whose PR is merged reads Done, also when it was merged long ago or from a branch named after another story.

## Root cause
| Cause | Where |
|---|---|
| the story named by the branch ref gets the merge, not the story linked to the PR | `scripts/story/watcher.js` |
| only PRs closed since the last sync are read, so an old miss is never repaired | `watcher.js` |

## Behaviour
| Rule | What |
|---|---|
| R1 | A story outside the Inbox whose `link.pr` and `link.branch` both match the merged PR gets the merged fact, before the branch ref |
| R2 | After a full tick with a fresh view: an open story whose `link.pr` is merged (branch matching) and has no merged fact for it gets one, dated by the merge; skipped when Inbox, held, a theme main or reopened on that PR |
| R3 | Two open stories linking one PR: neither is written |

The view also reads `mergedAt` and `baseRefName` (`scripts/story/view.js`).

## Spec values
1. A merged PR moves the story that links it.
2. An old missed merge is caught up once; a second tick adds nothing.
3. A shared PR, an Inbox, held or reopened story is left as it is.

## Test plan
`test/journeys/two-clones.test.js`: a sub-story on a parent-ref branch gets Done and the ref story does not; an old merge is caught up once; a second tick adds nothing; Inbox, held, reopened and shared-PR stories stay.

## Touches
`scripts/story/watcher.js`, `scripts/story/view.js`, `test/journeys/two-clones.test.js`, `docs/changes/1111-stale-stages.md`

## Non-goals
Pinned base, fork and repo checks (migration spec part 1); held stories staying held after a merge.

## Status
Critic 20-12 (6 findings, all taken: this is its smallest part). Owner: stale stages first, take the recommended answers (20-12).
